import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
process.env.DIARY_TEST = '1'
const server = await preview({ preview: { host: '127.0.0.1', port: 4419 } })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  await mkdir('.artifacts/mobile', { recursive: true })
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  })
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
    await p.screenshot({ path: '.artifacts/mobile/island-' + name + '.png' })
  }
  await p.clock.install({ time: new Date(2026, 4, 12, 12) })
  await p.goto(server.resolvedUrls.local[0])
  await click('여행 떠나기')
  await click('한강')
  await p.waitForSelector('main.stage1')
  await p.waitForTimeout(1600)
  if (!(await p.locator('[data-pilot="1"]').count())) {
    await click('메뉴')
    await click('직접 이동')
  }
  if (process.env.WIDTH) await p.setViewportSize({ width: Number(process.env.WIDTH), height: 900 })
  const travel = async (key, axis, sign, threshold, name) => {
    await p.keyboard.down('Shift')
    await p.keyboard.down(key)
    try {
      await p.waitForFunction(
        ([axis, sign, threshold]) => {
          const btn = document.querySelector('[data-pilot="1"]')
          return Number(btn?.dataset.position?.split(',')[axis]) * sign > threshold
        },
        [axis, sign, threshold],
        { timeout: 45000 },
      )
    } finally {
      await p.keyboard.up(key)
      await p.keyboard.up('Shift')
      await p.waitForTimeout(800)
      await snap(name + '-' + p.viewportSize().width)
    }
    await p.locator('[data-pilot="1"]').first().waitFor({ state: 'visible' })
  }
  await travel('ArrowUp', 1, -1, 4, 'rear')
  await travel('ArrowRight', 0, 1, 6, 'east')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  server.httpServer.close()
}
