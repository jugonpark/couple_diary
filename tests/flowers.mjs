import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4294, strictPort: true } })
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
const near = (p, action) => p.locator('[data-near=' + action + ']').click()
const snap = (p, name) => p.screenshot({ path: '.artifacts/flowers-' + name + '.png' })
const seat = async (p) => {
  await near(p, 'bench')
  await near(p, 'sit')
  await p.waitForSelector('[data-near=stand]')
}
const collect = async (p) => {
  await near(p, 'garden')
  for (let i = 0; i < 3; i++) {
    await near(p, 'pick')
    await p.waitForSelector('[data-motion=pick]')
    console.log('pick', i + 1)
    await p.waitForSelector('[data-motion=pick]', { state: 'detached' })
  }
}
const approachBed = async (p, i = 0) => {
  await p.locator('[data-bed="' + i + '"]').click()
  await p.waitForSelector('[data-near-bed="' + i + '"]')
}
const choose = async (p, category, id, plant = false) => {
  if (plant) await approachBed(p)
  await click(p, plant ? '씨앗 심기' : '꽃 고르기')
  const cards = p.locator('[data-flower-id]')
  const all = await cards.count()
  assert.ok(all >= 19)
  const found = []
  for (const [name, count] of [
    ['사랑·고백', 7],
    ['감사·존경', 4],
    ['축하·응원', 4],
    ['우정·위로', 4],
  ]) {
    await click(p, name)
    assert.ok((await cards.count()) >= count)
    found.push(...(await cards.evaluateAll((nodes) => nodes.map((n) => n.dataset.flowerId))))
  }
  assert.equal(found.length, all)
  assert.equal(new Set(found).size, all)
  await click(p, '전체')
  assert.equal(await cards.count(), all)
  await click(p, category)
  await p.locator('[data-flower-id="' + id + '"]').click()
  assert.ok(await p.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth))
  await p.locator('.flower-catalog').screenshot({ path: '.artifacts/flowers-catalog-' + id + '.png' })
  await click(p, plant ? '이 꽃으로 심기' : '이 꽃으로 선택')
}
const gift = async (p, note, personal = false) => {
  await p.waitForSelector('[data-near=portrait], [data-near=hold]')
  await click(p, '교감하기')
  await click(p, '꽃바구니 열기')
  await click(p, '꽃다발 만들기')
  await p.getByText('리본으로 예쁘게 묶었어요!').waitFor()
  await p.locator('#gift-note').fill(note)
  if (personal) await choose(p, '우정·위로', 'lavender')
  else await p.locator('.flower-choice').getByText('해바라기').waitFor()
  assert.equal(await p.locator('#gift-note').inputValue(), note)
  await snap(p, (await p.locator('.together').count()) ? 'pair-craft' : 'solo-craft')
  await click(p, '꽃다발 선물하기')
}
const photo = async (p, shared) => {
  await near(p, 'portrait')
  await p.locator('.portrait img').evaluate((img) => img.decode())
  await p.getByLabel('사진에 남길 한마디').fill('오늘 벤치에서 함께')
  await p
    .locator('.portrait')
    .screenshot({ path: '.artifacts/flowers-' + (shared ? 'pair' : 'solo') + '.png' })
  await click(p, shared ? '우리 달력에 저장' : '내 달력에 저장')
  await p.waitForSelector('.portrait', { state: 'detached' })
  console.log('portrait saved', shared)
}
const check = async (p, note, meaning, shared = false) => {
  await click(p, '다이어리')
  if (shared) await click(p, '우리 달력')
  await p.locator('.entries img').first().waitFor()
  await p.locator('.entries').getByText('오늘 벤치에서 함께').first().waitFor()
  const gift = p.locator('.entries').getByText(note, { exact: false }).first()
  await gift.waitFor()
  assert.ok((await gift.innerText()).includes(meaning))
  await click(p, '닫기')
}
let a, b
try {
  a = await open(1360, 850)
  for (const name of ['여행 안내', '낮', '닫기']) await click(a, name)
  await a.keyboard.press('1')
  await collect(a)
  await near(a, 'approach')
  await gift(a, '네가 좋아하는 꽃', true)
  await a.waitForSelector('[data-motion=bouquet]')
  await a.waitForTimeout(2150)
  await snap(a, 'gift')
  await seat(a)
  await a.keyboard.press('2')
  await seat(a)
  await photo(a, false)
  await a.reload()
  const data = await a.evaluate(() => JSON.parse(localStorage.getItem('our-trip-notes')))
  assert.deepEqual(data.basket, { flowers: 0, bouquets: 0, received: 1 })
  assert.equal(data.entries.length, 2)
  assert.match(data.entries[1].text, /라벤더 · 침묵, 정절, 평온\n편안한 휴식과 안정이 필요한 날/)
  assert.match(data.entries[0].image, /^data:image\/webp/)
  await check(a, '네가 좋아하는 꽃', '라벤더 · 침묵, 정절, 평온')
  console.log('personal diary restored')
  b = await open(320, 740)
  await b.getByRole('button', { name: /^(내 )?다이어리$/ }).click()
  await click(b, '둘만의 정원')
  await choose(b, '축하·응원', 'freesia', true)
  await b.waitForSelector('[data-phase=seed]')
  await b.reload()
  await b.getByRole('button', { name: /^(내 )?다이어리$/ }).click()
  await click(b, '둘만의 정원')
  await b.keyboard.press('2')
  await approachBed(b)
  await click(b, '물 주기')
  await b.waitForSelector('[data-phase=bloom]')
  await click(b, '꽃 수확하기')
  await click(b, '정원 나가기')
  await b
    .locator('.entries')
    .getByText(/프리지아 · 당신의 시작을 응원합니다/)
    .waitFor()
  assert.equal(await b.evaluate(() => JSON.parse(localStorage.getItem('our-trip-notes')).basket.flowers), 3)
  await click(b, '닫기')
  console.log('personal garden restored and harvested')
  for (const p of [a, b]) {
    await p.getByRole('button', { name: /^(내 )?다이어리$/ }).click()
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
  await choose(a, '감사·존경', 'sunflower', true)
  await b.waitForSelector('[data-bed="0"][data-phase=seed]')
  await approachBed(b)
  await b
    .locator('.garden-tools')
    .getByText(/해바라기/)
    .waitFor()
  const partnerPoint = await b.locator('.characters button').nth(1).getAttribute('data-position')
  await a.waitForFunction(
    (point) => document.querySelectorAll('.characters button')[1].dataset.position === point,
    partnerPoint,
  )
  await click(b, '물 주기')
  await a.waitForSelector('[data-motion=water]')
  await a.waitForSelector('[data-phase=growing]')
  await snap(b, 'watering')
  await a.waitForSelector('[data-phase=bloom]')
  await snap(a, 'bloom')
  await click(a, '꽃 수확하기')
  for (const p of [a, b]) {
    await p.waitForSelector('[data-bed="0"][data-phase=empty]')
    await click(p, '정원 나가기')
    await p
      .locator('.entries')
      .getByText(/함께 키운 꽃/)
      .waitFor()
    await p.getByRole('button', { name: /으로 함께 산책하기/ }).click()
  }
  await a.waitForSelector('[data-near=approach]')
  await seat(a)
  await seat(b)
  const note = '너와 함께여서 좋아. 오늘도 우리 천천히 같이 걸어가자. '.repeat(4).slice(0, 120).trim()
  await b.waitForSelector('[data-near=portrait]')
  await snap(b, 'seats')
  await gift(a, note)
  await b.getByText(note).waitFor()
  await b.locator('.gift-message').getByText('일편단심, 숭배, 기다림').waitFor()
  await b.locator('.invitation').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
  await snap(b, 'proposal')
  await click(b, '수락하기')
  await Promise.all([a, b].map((p) => p.waitForSelector('[data-motion=bouquet]')))
  await photo(b, true)
  await check(a, note, '해바라기 · 일편단심, 숭배, 기다림', true)
  assert.deepEqual(errors, [])
  console.log('shared diary confirmed')
} catch (e) {
  console.log(errors)
  if (a) await snap(a, 'error-a')
  if (b) await snap(b, 'error-b')
  throw e
} finally {
  await browser.close()
  server.httpServer.close()
}
