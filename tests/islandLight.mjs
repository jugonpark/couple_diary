import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

process.env.DIARY_TEST = '1'
const server = await preview({ preview: { host: '127.0.0.1', port: 4399 } })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  await mkdir('.artifacts/mobile', { recursive: true })
  const errors = []
  for (const [hour, period] of [
    [12, 'day'],
    [18, 'dusk'],
    [21, 'night'],
  ]) {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      timezoneId: 'Asia/Seoul',
    })
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => {
      if (/Shader Error|WebGL context lost/.test(m.text())) errors.push(m.text())
    })
    await p.clock.setFixedTime(new Date('2026-05-12T' + hour + ':00:00+09:00'))
    await p.goto(server.resolvedUrls.local[0])
    await p.getByRole('button', { name: '여행 떠나기', exact: true }).click()
    for (const [stage, name] of ['공원', '한강', '바닷가'].entries()) {
      await p.locator('.space-top').getByRole('button', { name, exact: true }).click()
      await p.waitForSelector('main.stage' + stage + '[data-period="' + period + '"]')
      await p.waitForSelector('[data-renderer=paper]', { state: 'attached' })
      await p.waitForTimeout(2200)
      await p.screenshot({ path: '.artifacts/mobile/d7-' + stage + '-' + period + '.png' })
      console.log(name, period)
    }
    if (!(await p.locator('[data-pilot="1"]').count())) {
      for (const name of ['메뉴', '직접 이동']) await p.getByRole('button', { name, exact: true }).click()
    }
    await p.keyboard.down('ArrowLeft')
    try {
      await p.waitForSelector('.characters button[data-pilot="1"][data-motion="walk"]', { state: 'attached' })
      await p.waitForTimeout(620)
    } finally {
      await p.keyboard.up('ArrowLeft')
    }
    await p.screenshot({ path: '.artifacts/mobile/d7-tracks-' + period + '.png' })
    if (period === 'night') {
      await p.emulateMedia({ reducedMotion: 'reduce' })
      await p.waitForTimeout(700)
      await p.screenshot({ path: '.artifacts/mobile/d7-reduced.png' })
    }
    await p.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  server.httpServer.close()
}
