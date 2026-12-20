import { chromium } from 'playwright-core'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { newHome } from '../src/home/home.ts'

process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4339, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const animals = ['rabbit', 'cat', 'bear', 'raccoon']
const errors = []
try {
  for (const first of animals)
    for (const second of animals) {
      const pair = [first, second]
      const page = await browser.newPage({ viewport: { width: 1220, height: 800 } })
      page.setDefaultTimeout(18000)
      page.on('pageerror', (err) => errors.push(err.message))
      await page.addInitScript(
        ({ pair, house }) => {
          localStorage.setItem('our-trip-cast-v1', JSON.stringify(pair))
          localStorage.setItem('our-trip-notes', JSON.stringify({ entries: [], house }))
        },
        { pair, house: { ...newHome(), activities: ['windowSeat', 'windowSeat'], meal: 'gambas' } },
      )
      await page.goto(server.resolvedUrls.local[0])
      const tabs = page.locator('.house-tabs button')
      for (const [action, width] of [
        ['sofa', 1.02],
        ['pillow', 1.25],
        ['meal', 2.11],
      ]) {
        if (action !== 'sofa')
          for (const i of [0, 1]) {
            await tabs.nth(i).click()
            const more = page.locator('[data-shelf=closed] .shelf-toggle')
            if (await more.isVisible()) await more.click()
            await page
              .getByRole('dialog')
              .getByRole('button', { name: action === 'pillow' ? '잠자기' : '식탁으로', exact: true })
              .click()
          }
        await page.waitForFunction(
          ({ action, pair }) =>
            pair.every((id, i) => {
              const src = document.querySelectorAll('.house-tabs button')[i]?.dataset.frame ?? ''
              if (action === 'pillow' && ['bear', 'raccoon'].includes(id)) return src.endsWith('/bedtime.png')
              return src.includes(id + '-' + action) || (action === 'meal' && src.includes(id + '-bite'))
            }),
          { pair, action },
        )
        if (action === 'meal')
          for (const i of [0, 1])
            await page.waitForFunction(
              (i) => document.querySelectorAll('.house-tabs button')[i].dataset.frame.endsWith('-bite'),
              i,
            )
        await page.waitForTimeout(550)
        const [a, b] = await tabs.evaluateAll((nodes) =>
          nodes.map((n) => ({ height: n.dataset.artHeight, loc: n.dataset.location.split(',').map(Number) })),
        )
        if (action !== 'pillow') assert.equal(a.height, b.height)
        assert.ok(
          Math.abs(b.loc[0] - a.loc[0] - width) < 0.03 && a.loc[1] === b.loc[1],
          JSON.stringify({ pair, action, a, b }),
        )
        if (
          (first === 'rabbit' && second === 'cat') ||
          (first === 'cat' && second === 'rabbit') ||
          (first === 'bear' && second === 'rabbit') ||
          (first === 'cat' && second === 'cat')
        )
          await page.screenshot({
            path: '.artifacts/' + pair.join('-') + '-' + action + '.png',
            clip: { x: action === 'pillow' ? 388 : 210, y: 270, width: 400, height: 300 },
          })
      }
      console.log(first, second, 'sofa, pillows and meals passed')
      await page.close()
    }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
