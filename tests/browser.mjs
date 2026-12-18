import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'
import { mkdir, readFile } from 'node:fs/promises'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4267 } })
const b = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } })
  const errors = []
  const loads = []
  page.on('request', (req) => loads.push(new URL(req.url()).pathname))
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text())
  })
  await page.goto(server.resolvedUrls.local[0] + '?tools#travel')
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('our-trip-v1')))
  async function snap(name) {
    await page.screenshot({ path: '.artifacts/' + name + '.png' })
    console.log(name)
  }
  async function photos(n) {
    await page.waitForFunction(
      (n) => JSON.parse(localStorage.getItem('our-trip-v1')).photos.length === n,
      n,
      { timeout: 50000 },
    )
    assert.ok((await state()).photos[0].image.length > 5000)
  }
  await page.waitForSelector('h1')
  await page.waitForFunction(
    () => document.querySelectorAll('.characters button[data-renderer="paper"]').length === 2,
  )
  await page.evaluate(() => document.fonts.ready)
  const bear = page.getByRole('button', { name: '곰 G-100에게 말 걸기' })
  const raccoon = page.getByRole('button', { name: '라쿤 RAC001에게 말 걸기' })
  async function tap(actor) {
    const box = await actor.boundingBox()
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await page.waitForTimeout(330)
    assert.ok((await actor.textContent()).length > 0)
  }
  async function setTime(label, period) {
    await click('여행 안내')
    await click(label)
    await click('닫기')
    await page.waitForSelector('main[data-period=' + period + ']')
    await page.waitForTimeout(400)
  }
  await setTime('낮', 'day')
  await tap(bear)
  await snap('day')
  await setTime('노을', 'dusk')
  await tap(raccoon)
  await snap('dusk')
  await setTime('밤', 'night')
  await click('메뉴')
  for (let i = 0; i < 6; i++) await click('확대')
  await click('메뉴 닫기')
  await page.waitForTimeout(800)
  await tap(bear)
  await snap('close')
  await click('메뉴')
  await click('기본 배율')
  await click('메뉴 닫기')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(1000)
  await tap(raccoon)
  await snap('touch')
  await click('간식 주기')
  await page.waitForSelector('[data-species=raccoon][data-motion=clap]')
  assert.equal((await state()).friends['1-raccoon'].total, 1)
  for (const name of ['간식 주기', '쓰다듬기', '인사하기']) {
    await tap(raccoon)
    await click(name)
  }
  assert.equal((await state()).friends['1-raccoon'].total, 3)
  await tap(raccoon)
  await snap('friendship')
  await click('돌보기 닫기')
  await click('다이어리')
  await page.getByLabel('기록 내용').fill('오늘은 둘이 공원에서 간식을 먹었어요.')
  await click('내 달력에 저장')
  await page.reload()
  await page.waitForSelector('[data-renderer=paper]')
  assert.equal((await state()).friends['1-raccoon'].total, 4)
  assert.equal((await state()).friends['0-bear'].total, 1)
  await page.setViewportSize({ width: 1280, height: 800 })
  assert.equal((await state()).stars, 0)
  await click('오늘의 루틴')
  await click('할 일 추가')
  await page.getByRole('textbox').fill('공원 데이트')
  await click('추가')
  await page.getByText('공원 데이트', { exact: true }).click()
  assert.equal((await state()).stars, 10)
  await page.waitForTimeout(1200)
  await snap('celebrate')
  await click('메뉴')
  await click('테스트 도구')
  await click('10초 타이머 모드')
  await click('오늘의 루틴')
  await click('시작')
  await page.waitForTimeout(2800)
  await page.waitForSelector('.characters button[data-motion="read"]')
  await snap('study')
  await click('루틴 접기')
  await tap(bear)
  assert.match(await bear.textContent(), /한 쪽/)
  await snap('read')
  await click('오늘의 루틴')
  await click('일시정지')
  const remaining = (await state()).remaining
  assert.ok(remaining > 0 && remaining < 10000)
  await page.reload()
  await page.waitForSelector('h1')
  await setTime('밤', 'night')
  assert.equal((await state()).remaining, remaining)
  await click('오늘의 루틴')
  await click('시작')
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('our-trip-v1')).stars === 40)
  assert.equal((await state()).gauge, 40)
  await page.getByText('물 한 잔 마시기', { exact: true }).click()
  await photos(1)
  await click('메뉴')
  await click('테스트 도구')
  const test = async () => {
    if (!(await page.locator('#trip-menu').isVisible())) await click('메뉴')
    if (!(await page.locator('.tests-panel').isVisible())) await click('테스트 도구')
    await click('+25% 게이지 테스트')
  }
  await test()
  await test()
  await photos(2)
  assert.equal((await state()).gauge, 5)
  await snap('river')
  for (let i = 0; i < 4; i++) await test()
  await photos(3)
  await snap('beach')
  await page.reload()
  await page.waitForSelector('h1')
  await click('메뉴')
  await click('사진첩')
  await page.waitForFunction(() => {
    const photos = [...document.querySelectorAll('dialog .gallery img')]
    return photos.length === 3 && photos.every((img) => img.naturalWidth === 640)
  })
  await snap('album')
  page.once('dialog', (dialog) => dialog.dismiss())
  await page.getByRole('button', { name: '사진 삭제' }).first().click()
  assert.equal((await state()).photos.length, 3)
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: '사진 삭제' }).first().click()
  assert.equal((await state()).photos.length, 2)
  await page.keyboard.press('Escape')
  await click('오늘의 루틴')
  await click('시작')
  await click('초기화')
  assert.equal((await state()).remaining, 10000)
  assert.equal((await state()).end, null)
  assert.equal((await state()).stars, 50)
  for (let i = 0; i < 4; i++) await test()
  await photos(3)
  assert.equal((await state()).stage, 0)
  await snap('return')
  for (const id of ['bear', 'raccoon']) assert.ok(loads.includes('/characters/' + id + '.png'))
  assert.ok(!loads.some((url) => url.endsWith('.glb')))
  // A single static PNG must support movement and interactions without animation clips.
  const png = await readFile('public/characters/bear.png')
  await page.route('**/characters/bear.png', (route) =>
    route.fulfill({ contentType: 'image/png', body: png }),
  )
  await page.reload()
  await page.waitForSelector('.characters button:first-child[data-renderer="paper"]')
  await tap(bear)
  await snap('static')
  await page.unroute('**/characters/bear.png')
  assert.deepEqual(errors, [])
  // A missing file must not prevent the other actor from loading or break click/album handlers.
  await page.route('**/characters/bear.png', (route) => route.fulfill({ status: 404, body: 'missing' }))
  await page.reload()
  await page.waitForSelector('.characters button:first-child[data-renderer="canvas"]')
  await page.waitForSelector('.characters button:last-child[data-renderer="paper"]')
  await tap(bear)
  await snap('mixed')
  await page.route('**/characters/raccoon.png', (route) =>
    route.fulfill({ status: 200, body: 'invalid png' }),
  )
  await page.reload()
  await page.waitForFunction(
    () => document.querySelectorAll('.characters button[data-renderer="canvas"]').length === 2,
  )
  await tap(raccoon)
  await snap('fallback')
  assert.deepEqual(
    errors.filter((message) => !message.includes('404')),
    [],
  )
  console.log('Passed')
} finally {
  await b.close()
  server.httpServer.close()
}
