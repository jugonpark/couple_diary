import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
process.env.DIARY_TEST = '1'
const server = await preview({ preview: { host: '127.0.0.1', port: 4411 } })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  await mkdir('.artifacts/mobile', { recursive: true })
  for (const id of ['rabbit', 'cat', 'bear', 'raccoon']) {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.setDefaultTimeout(13000)
    const click = (name) => p.getByRole('button', { name, exact: true }).click()
    const snap = async (name) => {
      console.log(
        name,
        await p
          .locator('.characters button')
          .evaluateAll((a) => a.map((b) => [b.dataset.frame, b.dataset.position])),
      )
      await p.screenshot({ path: '.artifacts/mobile/felt-' + id + '-' + name + '.png' })
    }
    await p.clock.install({ time: new Date(2026, 4, 12, 12) })
    await p.addInitScript(
      (cast) => localStorage.setItem('our-trip-cast-v1', JSON.stringify(cast)),
      [id, id === 'bear' ? 'raccoon' : 'bear'],
    )
    await p.goto(server.resolvedUrls.local[0])
    await click('여행 떠나기')
    await click('한강')
    await p.waitForSelector('main.stage1')
    await p.waitForTimeout(1600)
    if (!(await p.locator('[data-pilot="1"]').count())) {
      await click('메뉴')
      await click('직접 이동')
    }
    await snap('idle')
    await p.keyboard.down('ArrowLeft')
    try {
      for (const step of [0, 1]) {
        await p.waitForSelector(
          `[data-pilot="1"][data-motion="walk"][data-frame$="${id}-walk${step}.webp"]`,
          { state: 'attached' },
        )
      }
      await snap('side')
    } finally {
      await p.keyboard.up('ArrowLeft')
    }
    if (id === 'cat') {
      await p.keyboard.down('ArrowDown')
      try {
        for (const step of [0, 1]) {
          await p.waitForSelector(
            `[data-pilot="1"][data-motion="walk"][data-frame$="cat-front-run${step}"]`,
            { state: 'attached' },
          )
        }
        await snap('walk-front')
      } finally {
        await p.keyboard.up('ArrowDown')
      }
    }
    // Verify the two running frames actually render rather than silently falling back to walking.
    for (const [key, view] of [
      ['ArrowDown', 'front'],
      ['ArrowUp', 'back'],
    ]) {
      await p.keyboard.down('Shift')
      await p.keyboard.down(key)
      try {
        for (const step of [0, 1]) {
          await p.waitForSelector(
            `[data-pilot="1"][data-motion="run"][data-frame$="${id}-${view}-run${step}"]`,
            { state: 'attached' },
          )
        }
        await snap('run-' + view)
      } finally {
        await p.keyboard.up(key)
        await p.keyboard.up('Shift')
      }
    }
    assert.deepEqual(errors, [])
    await p.close()
  }
} finally {
  await browser.close()
  server.httpServer.close()
}
