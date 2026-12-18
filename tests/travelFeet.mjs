import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
process.env.DIARY_TEST = '1'
const server = await preview({ preview: { host: '127.0.0.1', port: 4408 } })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  await mkdir('.artifacts/mobile', { recursive: true })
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
    await p.screenshot({ path: '.artifacts/mobile/d8-' + name + '.png' })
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
  const move = async (key, view) => {
    await p.keyboard.down(key)
    try {
      const frame = view === 'side' ? 'bear-walk' : view === 'front' ? 'bear-front-walk' : 'bear-back-walk'
      await p.waitForSelector(`[data-pilot="1"][data-motion="walk"][data-frame*="${frame}"]`, { state: 'attached' })
      await p.waitForTimeout(320)
      await snap(view === 'side' ? key : view)
    } finally {
      await p.keyboard.up(key)
    }
  }
  await move('ArrowLeft', 'side')
  await move('ArrowRight', 'side')
  await move('ArrowDown', 'front')
  await move('ArrowUp', 'back')
  await p.waitForTimeout(620)
  await snap('stop')
  await p.keyboard.down('ArrowRight')
  try {
    await p.locator('[data-near="hold"]').waitFor({ state: 'attached' })
  } finally {
    await p.keyboard.up('ArrowRight')
  }
  await p.keyboard.press('e')
  await p.waitForSelector('[data-frame$="stroll-side"]', { state: 'attached' })
  await p.waitForTimeout(1800)
  await p.keyboard.down('ArrowDown')
  try {
    await p.waitForFunction(
      () => document.querySelectorAll('[data-frame$="stroll-front"][data-position]').length === 2,
    )
    const start = await p
      .locator('[data-position]')
      .evaluateAll((a) => a.map((b) => Number(b.dataset.position.split(',')[1])))
    await p.waitForFunction(
      (before) =>
        before.length === 2 &&
        [...document.querySelectorAll('[data-position]')].filter(
          (b, i) => Number(b.dataset.position.split(',')[1]) > before[i] + 0.25,
        ).length === 2,
      start,
    )
    await snap('together')
  } finally {
    await p.keyboard.up('ArrowDown')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  server.httpServer.close()
}
