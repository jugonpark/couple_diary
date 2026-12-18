import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4298, strictPort: true } })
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
  p.setDefaultTimeout(27000)
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(server.resolvedUrls.local[0] + '#travel')
  await p.waitForSelector('[data-renderer=paper]')
  return p
}
const click = (p, name) => p.getByRole('button', { name, exact: true }).click()

let a, b
function point(p, u, v) {
  const { width: w, height: h } = p.viewportSize()
  const compact = w <= 960
  const k = Math.min(w / 11.8, (h - (compact ? 315 : 170)) / 8.95)
  return [
    Math.round(w / 2 + u * k),
    Math.round(h / 2 - (compact ? 24 : 14) + (0.55 * Math.sqrt(2 / 3) + v / Math.sqrt(3)) * k),
  ]
}
const ground = (p, u, v) => p.mouse.click(...point(p, u, v))
const shot = async (p, name) => {
  await p.waitForTimeout(550)
  await p.screenshot({ path: '.artifacts/garden-' + name + '.png' })
}
const tree = async (p) => {
  await click(p, '기념일 나무')
  await p.getByLabel('나무 이름').fill('우리의 봄날')
  await shot(p, 'tree-plant')
  await click(p, '기념일 나무 심기')
  await p.getByRole('button', { name: /마음 주기/ }).click()
  await p.getByText('오늘 돌봄 완료').waitFor()
}
try {
  a = await open(1360, 850)
  await a.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('our-trip-v1')) ?? {
      stage: 0,
      todos: [],
      photos: [],
      queue: [],
      wardrobe: { owned: false, wearing: [false, false] },
      end: null,
      remaining: 1500000,
    }
    localStorage.setItem('our-trip-v1', JSON.stringify({ ...data, stars: 100 }))
  })
  await a.evaluate(() =>
    localStorage.setItem(
      'our-trip-notes',
      JSON.stringify({
        entries: [],
        beds: ['red-rose', 'lavender', 'pink-rose', 'daisy', null, 'sunflower'].map((flowerId, i) =>
          flowerId ? { flowerId, id: 'test' + i, planter: 0, bloomAt: 1 } : null,
        ),
      }),
    ),
  )
  await a.reload()
  for (const name of ['여행 안내', '낮', '닫기', '다이어리', '둘만의 정원']) await click(a, name)
  await shot(a, 'auto')
  await click(a, '꽃 발견')
  await click(a, '흰 장미 발견')
  await a.getByText('발견 완료').waitFor()
  await shot(a, 'cross')
  await click(a, '닫기')
  await tree(a)
  await a.getByRole('button', { name: /캐릭터로 전환/ }).click()
  await a.getByRole('button', { name: /마음 주기/ }).click()
  await a.getByText('함께 돌본 횟수 · 1번').waitFor()
  await shot(a, 'anniversary')
  await click(a, '닫기')
  await click(a, '정원 상점')
  await shot(a, 'store')
  assert.equal(
    await a.locator('.store-grid img').evaluateAll((images) => new Set(images.map((i) => i.src)).size),
    12,
  )
  await click(a, '아기 오리')
  await click(a, '30개로 구매')
  await click(a, '정원에 놓기')
  await ground(a, 0, -1.52)
  assert.ok(await a.getByRole('button', { name: '배치하기' }).isDisabled())
  await ground(a, -2.98, 0.24)
  await click(a, '회전')
  await shot(a, 'preview')
  await click(a, '배치하기')
  await a.getByText('보관함 · 1/28').waitFor()
  await a.mouse.move(...point(a, -2.98, 0.24))
  await a.mouse.down()
  await a.mouse.move(...point(a, -2.12, 0), { steps: 8 })
  await a.mouse.up()
  await click(a, '배치하기')
  for (const [item, u, v] of [
    ['새집', -1.57, 3.4],
    ['토끼 인형', -0.56, 4.38],
    ['버섯 가족', 0.56, 4.38],
    ['별 등불', 1.58, 3.4],
    ['아기 오리', 2.67, 0],
  ]) {
    await click(a, item)
    await ground(a, u, v)
    await click(a, '배치하기')
  }
  await shot(a, 'decor')
  await click(a, '정원 상점')
  await click(a, '조약돌 분수')
  assert.ok(await a.getByRole('button', { name: '90개로 구매' }).isDisabled())
  await click(a, '상점 닫기')
  await click(a, '완료')
  await a.locator('[data-bed="4"]').click()
  await click(a, '씨앗 심기')
  await a.locator('[data-flower-id="starlight-rose"]').click()
  await click(a, '이 꽃으로 심기')
  await a.waitForSelector('[data-bed="4"][data-phase=seed]')
  await a.reload()
  const saved = await a.evaluate(() => JSON.parse(localStorage.getItem('our-trip-notes')))
  assert.equal(saved.entries.length, 3)
  assert.deepEqual(
    saved.life.layout.map((p) => p.item),
    ['duck', 'house', 'rabbit', 'mushroom', 'lamp', 'duck'],
  )
  assert.equal(saved.life.layout[0].turn, 1)
  assert.ok(Math.abs(saved.life.layout[0].u + 2.12) < 0.05)
  assert.equal(await a.evaluate(() => JSON.parse(localStorage.getItem('our-trip-v1')).stars), 70)
  assert.deepEqual(saved.life.tree.counts, [1, 1])
  assert.equal(saved.beds[4].flowerId, 'starlight-rose')
  for (const name of ['다이어리', '둘만의 정원']) await click(a, name)
  for (const [season, file] of [
    ['봄', 'spring'],
    ['여름', 'summer'],
    ['가을', 'autumn'],
    ['겨울', 'winter'],
  ]) {
    await a.getByLabel('정원 계절').selectOption(season)
    await shot(a, file)
  }
  console.log('personal garden life passed')
  await click(a, '정원 나가기')
  await click(a, '닫기')
  b = await open(360, 740)
  for (const p of [a, b]) {
    await click(p, '다이어리')
    await click(p, '둘이 쓰기')
  }
  await click(a, '둘만의 방 만들기')
  await b.getByLabel('초대 코드').fill(await a.locator('.invite code').innerText())
  await click(b, '참여')
  await b.getByText('지금 둘 다 접속 중이에요.', { exact: true }).waitFor()
  for (const p of [a, b]) {
    await click(p, '우리 달력')
    await click(p, '둘만의 정원')
  }
  await tree(a)
  await b.waitForSelector('[data-level="1"]')
  await click(b, '기념일 나무')
  await b.getByRole('button', { name: /마음 주기/ }).click()
  await a.getByText('함께 돌본 횟수 · 1번').waitFor()
  for (const p of [a, b]) await click(p, '닫기')
  await click(a, '정원 상점')
  await click(a, '하트 우체통')
  await click(a, '40개로 구매')
  await a.getByText(/하트 우체통 구매 완료/).waitFor()
  await click(a, '상점 닫기')
  await click(a, '꾸미기')
  await click(b, '정원 상점')
  await b.locator('[data-good=mailbox]').getByText('보유 중').waitFor()
  await shot(b, 'phone-store')
  await click(b, '아기 오리')
  await click(b, '정원에 놓기')
  await b.touchscreen.tap(...point(b, 0.62, 4.12))
  await click(b, '배치하기')
  await a.getByText('보관함 · 1/28').waitFor()
  await shot(b, 'phone-decor')
  await ground(a, 0.62, 4.12)
  await click(a, '보관')
  await b.getByText('보관함 · 0/28').waitFor()
  await click(b, '완료')
  await click(b, '꽃 발견')
  await shot(b, 'phone-cross')
  assert.equal(await b.getByText('발견 완료').count(), 0)
  assert.deepEqual(errors, [])
  console.log('shared tree and decor passed')
} catch (e) {
  console.log(errors)
  if (a) await shot(a, 'life-error-a')
  if (b) await shot(b, 'life-error-b')
  throw e
} finally {
  await browser.close()
  server.httpServer.close()
}
