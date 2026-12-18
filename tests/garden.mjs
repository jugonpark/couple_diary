import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4297, strictPort: true } })
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
})
const errors = []
const open = async (width, height) => {
  const p = await browser.newPage({ viewport: { width, height }, hasTouch: true })
  p.setDefaultTimeout(10500)
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(server.resolvedUrls.local[0] + '#travel')
  await p.waitForSelector('[data-renderer=paper]')
  return p
}
const click = (p, name) => p.getByRole('button', { name, exact: true }).click()

const snap = (p, id) => p.screenshot({ path: '.artifacts/garden-' + id + '.png' })
const go = async (p, i) => {
  await p.locator('[data-bed="' + i + '"]').click()
  await p.waitForSelector('[data-near-bed="' + i + '"]')
}
const sow = async (p, i, id) => {
  await go(p, i)
  await click(p, '씨앗 심기')
  await p.locator('[data-flower-id="' + id + '"]').click()
  await click(p, '이 꽃으로 심기')
  await p.waitForSelector('[data-bed="' + i + '"][data-phase=seed]')
  console.log('planted', id)
}
let a
try {
  a = await open(1360, 850)
  for (const name of ['여행 안내', '낮', '닫기', '다이어리', '둘만의 정원']) await click(a, name)
  await a.waitForSelector('[data-bed="0"]')
  await a.waitForTimeout(650)
  await snap(a, 'entry')
  await sow(a, 0, 'lavender')
  await sow(a, 2, 'sunflower')
  await sow(a, 4, 'red-rose')
  await a.keyboard.press('2')
  await go(a, 0)
  await click(a, '물 주기')
  await a.waitForSelector('[data-motion=water]')
  await a.waitForTimeout(450)
  await snap(a, 'water')
  for (const i of [2, 4]) {
    await go(a, i)
    await click(a, '물 주기')
    await a.waitForSelector('[data-bed="' + i + '"][data-phase=growing]')
  }
  await a.waitForSelector('[data-bed="4"][data-phase=bloom]', { timeout: 20000 })
  await snap(a, 'flowers')
  await click(a, '꽃 수확하기')
  await a.waitForSelector('[data-motion=harvest]')
  await a.waitForTimeout(620)
  await snap(a, 'harvest')
  await click(a, '정원 나가기')
  await click(a, '닫기')
  await a.reload()
  const data = await a.evaluate(() => JSON.parse(localStorage.getItem('our-trip-notes')))
  assert.equal(data.basket.flowers, 3)
  assert.equal(data.beds[0].flowerId, 'lavender')
  assert.equal(data.beds[2].flowerId, 'sunflower')
  assert.equal(data.beds[4], null)
  await a.setViewportSize({ width: 375, height: 740 })
  await click(a, '다이어리')
  await click(a, '둘만의 정원')
  await go(a, 2)
  await snap(a, 'mobile')
  const actor = a.locator('.characters button').first()
  const before = await actor.getAttribute('data-position')
  // The right-hand approach to bed 2 can already be at the island boundary.
  await a.keyboard.press('ArrowDown')
  await a.waitForFunction(previous => document.querySelector('.characters button').dataset.position !== previous, before)
  assert.notEqual(await actor.getAttribute('data-position'), before)
  await click(a, '정원 나가기')
  await click(a, '닫기')
  await a.keyboard.press('1')
  await click(a, '교감하기')
  await click(a, '꽃바구니 열기')
  await a.locator('#gift-note').fill('꽃이 피면 다시 올게')
  await click(a, '둘만의 정원')
  await go(a, 0)
  await a.keyboard.press('e')
  await a.waitForSelector('[data-bed="0"][data-phase=empty]')
  await click(a, '정원 나가기')
  assert.equal(await a.locator('#gift-note').inputValue(), '꽃이 피면 다시 올게')
  await a.locator('.flower-choice').getByText('라벤더').waitFor()
  assert.deepEqual(errors, [])
  console.log('garden passed')
} catch (e) {
  console.log(errors)
  if (a) await snap(a, 'error')
  throw e
} finally {
  await browser.close()
  server.httpServer.close()
}
