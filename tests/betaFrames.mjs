import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4384, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const url = server.resolvedUrls.local[0]
  const click = (name) => p.getByRole('button', { name, exact: true }).click({ timeout: 18000 })
  const meter = p.getByRole('button', { name: /60초 측정|60초 다시 측정/ })
  async function measure(scene) {
    await meter.click()
    await p.getByText('측정 중 · 중단', { exact: true }).waitFor()
    for (let i = 0; i < 3; i++) {
      await p.waitForTimeout(1000)
      await p.touchscreen.tap(180 + i * 10, 365)
    }
    await meter.waitFor({ timeout: 90000 })
    const result = await meter.innerText()
    assert.match(result, /P95/)
    assert.match(result, /입력 [1-9]/)
    console.log(scene, result)
    await p.screenshot({ path: '.artifacts/beta-' + scene + '.png' })
  }
  await p.goto(url + '?measure=1')
  await p.getByRole('button', { name: '집 앞으로 외출', exact: true }).waitFor()
  await click('60초 측정')
  await click('측정 중 · 중단')
  await measure('home')
  await click('여행 떠나기')
  await click('공원')
  await p.waitForSelector('main.stage0')
  await measure('travel')
  await click('전체 메뉴')
  await click('정원')
  await p.waitForSelector('.garden-hud')
  await measure('garden')
  assert.deepEqual(errors, [])
} catch (e) {
  await browser
    .contexts()[0]
    .pages()[0]
    .screenshot({ path: '.artifacts/beta-frame-error.png' })
    .catch(() => {})
  throw e
} finally {
  await browser.close()
  await server.close()
}
