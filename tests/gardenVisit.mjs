import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4299, strictPort: true } })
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
const approach = (p, name) => click(p, name + ' 다가가기')
const tea = '둘만의 찻상',
  mail = '하트 우체통',
  photo = '조약돌 분수'
const place = async (p) => {
  await click(p, '꾸미기')
  for (const [name, x, y] of [
    [tea, 0, 0],
    [photo, 0, 3.06],
    [mail, -3.12, 0],
  ]) {
    await click(p, name)
    await ground(p, x, y)
    await click(p, '배치하기')
  }
  await click(p, '완료')
}
const post = async (p, text, received) => {
  await approach(p, mail)
  await click(p, '편지함 열기')
  if (received) {
    await p.getByText(received, { exact: true }).waitFor()
    await click(p, '답장 쓰기')
  }
  await p.getByLabel('편지 내용').fill(text)
  await shot(p, 'letter')
  await click(p, '편지 보내기')
  await p.getByText(/편지를 보냈어요/).waitFor()
}
try {
  a = await open(1360, 850)
  await a.evaluate(() =>
    localStorage.setItem(
      'our-trip-v1',
      JSON.stringify({
        ...JSON.parse(localStorage.getItem('our-trip-v1')),
        stage: 0,
        queue: [],
        todos: [],
        photos: [],
        end: null,
        remaining: 1500000,
        stars: 0,
        gardenItems: ['fountain', 'mailbox', 'table'],
      }),
    ),
  )
  await a.reload()
  for (const name of ['여행 안내', '낮', '닫기', '다이어리', '둘만의 정원']) await click(a, name)
  await place(a)
  await approach(a, tea)
  await click(a, '차 마시기')
  await a.waitForSelector('[data-motion=table]')
  await shot(a, 'tea')
  await approach(a, photo)
  await click(a, '기념사진 찍기')
  await a.waitForSelector('.garden-print img')
  await shot(a, 'portrait')
  await click(a, '기념사진 닫기')
  await post(a, '따뜻한 봄날에 함께해 줘서 고마워.')
  await a.reload()
  const saved = await a.evaluate(() => JSON.parse(localStorage.getItem('our-trip-notes')).entries)
  assert.equal(saved.length, 3)
  assert.match(saved[1].image, /^data:image\/webp/)
  console.log('personal passed')
  b = await open(375, 780)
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
  await place(a)
  await post(a, '차 한 잔 할래?')
  await post(b, '좋아!', '차 한 잔 할래?')
  for (const [name, action] of [
    [tea, '차 마시기'],
    [photo, '기념사진 찍기'],
  ]) {
    await approach(a, name)
    await click(a, '짝꿍 초대')
    await click(b, '함께 가기')
    await click(b, action)
    await a.waitForSelector('[data-visiting=true]')
    if (name === photo) await b.waitForSelector('.garden-print img')
    console.log(action, 'passed')
  }
  await click(a, '정원 나가기')
  await a.locator('.entries img').first().waitFor()
  await a
    .locator('.entries')
    .getByText(/따뜻한 차/)
    .waitFor()
  await a.locator('.entries').getByText(/좋아!/).waitFor()
  await shot(a, 'visit-diary')
  assert.deepEqual(errors, [])
  console.log('shared passed')
} catch (e) {
  console.log(errors)
  if (a) await shot(a, 'visit-error')
  if (b) await shot(b, 'visit-error-b')
  throw e
} finally {
  await browser.close()
  server.httpServer.close()
}
