import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
process.env.DIARY_TEST = '1'
const s = await preview({ preview: { port: 4398, host: '127.0.0.1' } })
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: 390, height: 844 } })
p.setDefaultTimeout(8500)
const click = (name) => p.getByRole('button', { name, exact: true }).click()
const snap = (name) => p.screenshot({ path: '.artifacts/mobile/museum-' + name + '.png' })
try {
  await p.goto(s.resolvedUrls.local[0])
  await click('내 다이어리')
  await click('둘만의 정원')
  await p.waitForTimeout(1400)
  await snap('garden')
  await click('자연 박물관')
  await click('남방노랑나비 찾기')
  await click('남방노랑나비 관찰')
  await click('남방노랑나비 전시')
  await p.waitForTimeout(500)
  await snap('book')
  await p.reload()
  const h = await p.evaluate(() => JSON.parse(localStorage.getItem('our-trip-notes')))
  assert.deepEqual(h.life.museum.display, [0])
  assert.match(h.entries[0].text, /남방노랑나비/)
  console.log('garden walk, observation, exhibit and diary saved')
} catch (e) {
  console.log((await p.locator('body').innerText()).slice(-400))
  await snap('error')
  throw e
} finally {
  await b.close()
  s.httpServer.close()
}
