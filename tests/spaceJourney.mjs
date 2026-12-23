import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
process.env.DIARY_TEST = '1'
const server = await preview({ preview: { host: '127.0.0.1', port: 4519, strictPort: true } })
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } })
  p.setDefaultTimeout(16000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.clock.setFixedTime(new Date(2026, 11, 20, 12))
  await p.goto(server.resolvedUrls.local[0])
  const key = (name) => p.getByRole('button', { name, exact: true })
  const snap = async (name) => {
    await p.waitForTimeout(1200)
    await p.screenshot({ path: '.artifacts/space-' + name + '.png' })
    console.log(name)
  }
  await key('집 꾸미기').click()
  await p.getByRole('button', { name: /방 3개로 넓히기/ }).click()
  await p.locator('.room-doors-bar').waitFor()
  await snap('home')
  await p.mouse.click(55, 420)
  await p.locator('.room-doors-bar [aria-pressed=true]').filter({ hasText: '침실' }).waitFor()
  await snap('bedroom')
  for (const name of ['거실', '주방', '거실']) {
    const btn = p.locator('.room-doors-bar').getByText(name, { exact: true })
    await btn.click()
    await p.locator('.room-doors-bar [aria-pressed=true]').filter({ hasText: name }).waitFor()
    if (name === '주방') await snap('kitchen')
  }
  await key('집 앞으로 외출').click()
  await key('마당 꾸미기').waitFor()
  await p.waitForTimeout(2100)
  await snap('yard')
  await key('여행 떠나기').click()
  await key('한강').waitFor()
  await snap('map')
  await p.keyboard.press('Escape')
  await key('내 집으로').click()
  await key('집 꾸미기').waitFor()
  await key('여행 떠나기').click()
  await key('바닷가').click()
  await p.waitForSelector('main.stage2')
  for (const [stage, name] of [
    [2, '바닷가'],
    [1, '한강'],
    [0, '공원'],
  ]) {
    if (stage !== 2) await key(name).click()
    await p.waitForSelector('main.stage' + stage)
    await snap('trip' + stage)
  }
  await p.setViewportSize({ width: 1280, height: 800 })
  await snap('desktop')
  await p.setViewportSize({ width: 390, height: 844 })
  await p.clock.setFixedTime(new Date(2026, 4, 16, 12))
  await p.goto(server.resolvedUrls.local[0] + '#travel')
  await p.reload()
  await key('공원').click()
  await p.waitForSelector('main.stage0')
  await snap('spring')
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
