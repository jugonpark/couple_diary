import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

process.env.DIARY_TEST = '1'
const server = await preview({ preview: { host: '127.0.0.1', port: 4397 } })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  await mkdir('.artifacts/mobile', { recursive: true })
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.text().includes('Shader Error')) errors.push(m.text())
  })
  await p.clock.setFixedTime(new Date(2026, 4, 16, 12))
  await p.goto(server.resolvedUrls.local[0])
  const click = (name) => p.getByRole('button', { name, exact: true }).click({ timeout: 16000 })
  await click('여행 떠나기')
  for (const [stage, name] of ['공원', '한강', '바닷가'].entries()) {
    await click(name)
    await p.waitForSelector('main.stage' + stage)
    await p.waitForTimeout(1700)
    await p.screenshot({ path: '.artifacts/mobile/d4-' + stage + '.png' })
    await p.setViewportSize({ width: 1440, height: 900 })
    await p.waitForTimeout(900)
    await p.screenshot({ path: '.artifacts/mobile/d4-desktop-' + stage + '.png' })
    console.log(name, '390x844 + 1440x900')
    if (stage !== 2) await p.setViewportSize({ width: 390, height: 844 })
  }
  if (!(await p.locator('[data-pilot="1"]').count())) {
    await click('메뉴')
    await click('직접 이동')
  }
  const actor = p.locator('.characters button[data-pilot="1"]')
  await actor.waitFor({ state: 'attached', timeout: 8000 })
  const screenX = async () => actor.evaluate((el) => el.getBoundingClientRect().left)
  const before = await screenX()
  await p.keyboard.down('ArrowLeft')
  try {
    await p.waitForFunction(
      (start) => {
        const player = document.querySelector('.characters button[data-pilot="1"]')
        return player?.dataset.motion === 'walk' && player.getBoundingClientRect().left < start - 8
      },
      before,
      { timeout: 9000 },
    )
  } finally {
    await p.keyboard.up('ArrowLeft')
  }
  console.log('walk', before, await screenX())
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  server.httpServer.close()
}
