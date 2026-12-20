import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { newHome } from '../src/home/home.ts'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
process.env.DIARY_TEST = '1'
const server = await preview({ preview: { host: '127.0.0.1', port: 4393 } })
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const errors = []
await mkdir('.artifacts/mobile', { recursive: true })
try {
  for (const [tag, hour, activity, width] of [
    ['day', 12, 'windowSeat', 390],
    ['night', 22, 'bed', 390],
    ['meal', 17, 'table', 1080],
  ]) {
    const p = await b.newPage({ viewport: { width, height: 844 }, hasTouch: width === 390 })
    p.on('pageerror', (e) => errors.push(e.message))
    await p.clock.setFixedTime(new Date(2026, 4, 16, hour))
    if (tag !== 'day')
      await p.addInitScript(
        (h) => localStorage.setItem('our-trip-notes', JSON.stringify({ entries: [], house: h })),
        { ...newHome(), activities: [activity, activity], meal: 'gambas' },
      )
    await p.goto(server.resolvedUrls.local[0])
    await p.waitForSelector('.house-tabs button[data-motion]', { state: 'attached', timeout: 16000 })
    const shot = async (id) => {
      await p.waitForTimeout(2400)
      await p.screenshot({ path: '.artifacts/mobile/cottage-' + (process.env.LOOK || '') + id + '.png' })
    }
    await shot(tag)
    if (tag === 'meal') {
      const clear = await p.evaluate(() => {
        const tabs = document.querySelector('.house-tabs').getBoundingClientRect()
        const panel = document.querySelector('.house-panel').getBoundingClientRect()
        return tabs.right <= panel.left && tabs.top > innerHeight * 0.6
      })
      assert.ok(clear, 'meal panel and character cards must clear the kitchen')
    }
    if (tag === 'day') {
      await p
        .locator('.yard-launch:visible, [aria-label="집 앞으로 외출"]:visible')
        .first()
        .click({ timeout: 6000 })
      await p.locator('[data-space=yard]').waitFor({ timeout: 9000 })
      await shot('yard')
    }
    await p.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await b.close()
  server.httpServer.close()
}
