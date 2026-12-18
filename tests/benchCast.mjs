import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4347, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const cast = ['rabbit', 'cat', 'raccoon', 'bear']
try {
  for (const left of cast)
    for (const right of cast) {
      const page = await browser.newPage({ viewport: { width: 960, height: 720 } })
      page.setDefaultTimeout(12000)
      await page.addInitScript(
        (ids) => localStorage.setItem('our-trip-cast-v1', JSON.stringify(ids)),
        [left, right],
      )
      await page.goto(server.resolvedUrls.local[0] + '#travel')
      await page.waitForSelector('[data-renderer=paper]')
      const near = (action) => page.locator('[data-near=' + action + ']').click()
      const rect = (i) =>
        page
          .locator('.characters button')
          .nth(i)
          .evaluate((el) => {
            const r = el.getBoundingClientRect()
            return { x: r.left + r.width / 2, y: r.bottom, h: r.height }
          })
      let solo
      for (const [i, id] of [left, right].entries()) {
        await page.keyboard.press(String(i + 1))
        await near('bench')
        await near('sit')
        await page.waitForFunction(
          ([i, id]) =>
            document.querySelectorAll('.characters button')[i].dataset.frame?.includes(id + '-sofa'),
          [i, id],
        )
        await page.waitForTimeout(420)
        if (!i) solo = await rect(0)
      }
      await page.waitForSelector('[data-near=portrait]')
      const a = await rect(0),
        b = await rect(1)
      assert.ok(Math.abs(a.x - solo.x) < 1 && Math.abs(a.y - solo.y) < 1)
      assert.ok(Math.abs(a.y - b.y) < 1 && Math.abs(a.h - b.h) < 3)
      assert.ok(b.x - a.x > a.h * 0.8 && b.x - a.x < a.h)
      await near('portrait')
      const photo = page.locator('.portrait img')
      await photo.evaluate((img) => img.decode())
      await photo.screenshot({ path: '.artifacts/bench-' + left + '-' + right + '.png' })
      console.log(left, right, 'passed')
      await page.close()
    }
} finally {
  await browser.close()
  await server.close()
}
