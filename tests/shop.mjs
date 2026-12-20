import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
await mkdir('.artifacts', { recursive: true })
process.env.DIARY_TEST = '1'
const server = await preview({ preview: { host: '127.0.0.1', port: 4294, strictPort: true } })
const b = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--enable-unsafe-swiftshader',
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
  ],
})
try {
  const errors = []
  const fresh = async (width, height, stars) => {
    const p = await b.newPage({ viewport: { width, height } })
    p.setDefaultTimeout(15000)
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
    })
    await p.goto(server.resolvedUrls.local[0] + '#travel')
    await p.waitForSelector('[data-renderer=paper]')
    await p.evaluate((stars) => {
      const key = 'our-trip-v1'
      const state = JSON.parse(localStorage.getItem(key))
      localStorage.setItem(key, JSON.stringify({ ...state, stars }))
      localStorage.setItem('our-trip-cast-v1', JSON.stringify(['rabbit', 'cat']))
    }, stars)
    await p.reload()
    await p.waitForSelector('[data-species=cat]')
    return p
  }
  const a = await fresh(1280, 800, 90)
  const button = (name, p = a) => p.getByRole('button', { name, exact: true })
  const click = (name, p = a) => button(name, p).click()
  const open = async (p = a) => {
    await click((await button('전체 메뉴',p).isVisible())?'전체 메뉴':'교감하기', p)
    await click('별빛 잡화점', p)
  }
  const shot = async (name, p = a) => {
    await p.screenshot({ path: '.artifacts/shop-' + name + '.png' })
    console.log(name)
  }
  const stars = async (p = a) => p.evaluate(() => JSON.parse(localStorage.getItem('our-trip-v1')).stars)
  const hat = (p = a) => p.waitForSelector('.characters button[data-hat=beret]')
  const buy = '별 조각 50개로 구매'
  await open()
  await shot('preview')
  await click('좌우 반전')
  await click('미리보기 확대')
  assert.equal(await button('좌우 반전').getAttribute('aria-pressed'), 'true')
  assert.equal(await button('미리보기 확대').getAttribute('aria-pressed'), 'true')
  await click('햇살 밀짚모자')
  await a.waitForSelector('.doll-preview .try-item[src="/characters/straw.svg"]')
  await click('딸기별 베레모')
  await a.waitForSelector('.doll-preview .try-item[src="/characters/beret.svg"]')
  assert.equal(await stars(), 90)
  await button(buy).evaluate((el) => {
    el.click()
    el.click()
  })
  await click('착용하기')
  await click('닫기')
  await hat()
  assert.equal(await stars(), 40)
  await a.reload()
  await hat()
  assert.equal(await stars(), 40)
  await shot('personal')
  for (const k of ['다이어리', '둘이 쓰기', '토끼', '둘만의 방 만들기']) await click(k)
  const code = await a.locator('.invite code').innerText()
  const p = await fresh(390, 844, 0)
  await open(p)
  assert.ok(await button(buy, p).isDisabled())
  await shot('mobile', p)
  await click('닫기', p)
  await p.evaluate(() => {
    const key = 'our-trip-v1'
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), stars: 60 }))
  })
  await p.reload()
  for (const k of ['내 다이어리', '둘이 쓰기', '고양이']) await click(k, p)
  await p.getByLabel('초대 코드').fill(code)
  await click('참여', p)
  for (const page of [a, p]) await click('함께 산책하기', page)
  await hat(p)
  await open(p)
  await click(buy, p)
  await click('착용하기', p)
  await click('닫기', p)
  const both = (q) => q.waitForFunction(() => document.querySelectorAll('[data-hat=beret]').length === 2)
  await both(a)
  assert.equal(await stars(p), 10)
  await shot('pair')
  await click('둘이 한 컷')
  await a.getByText('우리 달력에 사진을 남겼어요!').waitFor()
  await p.reload()
  await both(p)
  assert.equal(await stars(p), 10)
  await click((await button('내 다이어리',p).isVisible())?'내 다이어리':'다이어리', p)
  await click('우리 달력', p)
  await p.waitForSelector('.entries img')
  await p.locator('.entries img').first().scrollIntoViewIfNeeded()
  await p.waitForTimeout(300)
  await shot('photo', p)
  await click('닫기', p)
  await open(p)
  await click('벗기기', p)
  await a.waitForSelector('.characters button:last-child[data-hat=""]')
  assert.equal(await stars(), 40)
  assert.equal(await stars(p), 10)
  assert.deepEqual(errors, [])
  console.log('Passed')
} finally {
  await b.close()
  server.httpServer.close()
}
