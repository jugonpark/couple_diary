import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { catalog, labels, slots } from '../src/shop/wardrobe.ts'
await mkdir('.artifacts', { recursive: true })
process.env.DIARY_TEST = '1'
const server = await preview({ preview: { host: '127.0.0.1', port: 4295, strictPort: true } })
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--enable-unsafe-swiftshader',
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
  ],
})
const errors = []
try {
  const fresh = async (width, height, stars) => {
    const p = await browser.newPage({ viewport: { width, height } })
    p.setDefaultTimeout(17000)
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url())
    })
    await p.goto(server.resolvedUrls.local[0] + '#travel')
    await p.waitForSelector('[data-renderer=paper]')
    await p.evaluate((stars) => {
      const key = 'our-trip-v1'
      const state = JSON.parse(localStorage.getItem(key))
      localStorage.setItem(key, JSON.stringify({ ...state, stars }))
    }, stars)
    await p.reload()
    await p.waitForSelector('[data-renderer=paper]')
    return p
  }
  const a = await fresh(1360, 850, 3000)
  const click = (name, p = a) => p.getByRole('button', { name, exact: true }).click()
  const open = async (p = a) => {
    if ((p.viewportSize()?.width ?? 1000) < 700) {
      await p.locator('.more-key, button[aria-label="전체 메뉴"]').first().click()
      await click('별빛 잡화점', p)
      return
    }
    await click('교감하기', p)
    await click('별빛 잡화점', p)
  }
  const close = (p = a) => click('닫기', p)
  const shot = async (name, p = a) => {
    await p.screenshot({ path: '.artifacts/wardrobe-' + name + '.png' })
    console.log(name)
  }
  const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('our-trip-v1')))
  const gear = (p, n, id) =>
    p.waitForFunction(
      ([n, id]) => document.querySelectorAll('.characters button')[n]?.dataset.gear?.split(' ').includes(id),
      [n, id],
    )
  const buy = async (item, p = a) => {
    await click(item.name, p)
    await click('별 조각 ' + item.price + '개로 구매', p)
    await click('착용하기', p)
  }
  for (const name of ['여행 안내', '낮', '닫기']) await click(name)
  await a.locator('.counter').click()
  await a.getByRole('button', { name: /내 옷장/ }).click()
  await click('첫 소품 고르기')
  let left = 3000
  for (const slot of slots) {
    await click(labels[slot])
    for (const item of catalog.filter((p) => p.slot === slot)) {
      await buy(item)
      left -= item.price
      assert.equal((await state(a)).stars, left)
    }
  }
  await a.getByRole('button', { name: /내 옷장/ }).click()
  assert.equal(await a.locator('.shop-grid button').count(), 20)
  for (const name of ['햇살 밀짚모자', '동그란 안경', '봄빛 튤립']) {
    await click(name)
    await click('착용하기')
  }
  await shot('owned')
  await click('오른쪽 · 라쿤')
  for (const name of ['들꽃 화관', '하트 안경', '소풍 체크 스카프', '편지 가방', '따뜻한 커피']) {
    await click(name)
    await click('착용하기')
  }
  await close()
  await gear(a, 1, 'coffee')
  await shot('classic')
  await a.reload()
  await gear(a, 0, 'tulip')
  await gear(a, 1, 'coffee')
  await click('오늘의 루틴')
  await click('시작')
  await a.waitForSelector('[data-motion=read]')
  assert.equal(await a.locator('[data-gear~=tulip],[data-gear~=coffee]').count(), 0)
  await shot('reading')
  await click('일시정지')
  await click('루틴 접기')
  await gear(a, 0, 'tulip')
  await click('교감하기')
  await click('손잡기')
  await a.waitForSelector('[data-motion=hold]')
  await a.waitForSelector('[data-resting=tulip]')
  await a.waitForSelector('[data-resting=coffee]')
  assert.equal(await a.locator('[data-gear~=tulip],[data-gear~=coffee]').count(), 0)
  await shot('hold')
  await click('손 놓기')
  await gear(a, 0, 'tulip')
  await click('교감하기')
  await click('캐릭터 바꾸기')
  await a.locator('fieldset').nth(0).getByRole('button', { name: '토끼' }).click()
  await a.locator('fieldset').nth(1).getByRole('button', { name: '고양이' }).click()
  await click('이 모습으로 여행하기')
  await a.waitForSelector('[data-species=rabbit][data-gear~=tulip]')
  await a.waitForTimeout(450)
  await shot('new')
  for (const name of ['다이어리', '둘이 쓰기', '토끼', '둘만의 방 만들기']) await click(name)
  const code = await a.locator('.invite code').innerText()
  const b = await fresh(390, 844, 350)
  for (const name of ['내 다이어리', '둘이 쓰기', '고양이']) await click(name, b)
  await b.getByLabel('초대 코드').fill(code)
  await click('참여', b)
  for (const p of [a, b]) await click('함께 산책하기', p)
  await gear(b, 0, 'tulip')
  await open(b)
  await click('얼굴', b)
  await click('노을 선글라스', b)
  await shot('mobile', b)
  assert.equal(await a.locator('[data-gear~=shades]').count(), 0)
  await buy(
    catalog.find((p) => p.id === 'shades'),
    b,
  )
  await click('손', b)
  await buy(
    catalog.find((p) => p.id === 'balloon'),
    b,
  )
  await close(b)
  await gear(a, 1, 'balloon')
  await shot('shared')
  await click('둘이 한 컷')
  await a.getByText('우리 달력에 사진을 남겼어요!').waitFor()
  await b.reload()
  await gear(b, 1, 'balloon')
  assert.equal((await state(b)).stars, 170)
  await click('다이어리', b).catch(async () => {
    await click('내 다이어리', b)
  })
  await click('우리 달력', b)
  await b.locator('.entries img').first().scrollIntoViewIfNeeded()
  await shot('photo', b)
  assert.deepEqual(errors, [])
  console.log('Passed')
} finally {
  await browser.close()
  server.httpServer.close()
}
