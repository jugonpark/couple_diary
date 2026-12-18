import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
await mkdir('.artifacts', { recursive: true })
process.env.DIARY_TEST = '1'
const server = await preview({ preview: { host: '127.0.0.1', port: 4297, strictPort: true } })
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
    const mobile = await button('전체 메뉴', p).isVisible()
    await click(mobile ? '전체 메뉴' : '교감하기', p)
    await click('별빛 잡화점', p)
  }
  const shot = async (name, p = a) => {
    await p.screenshot({ path: '.artifacts/shop-' + name + '.png' })
    console.log(name)
  }
  const stars = async (p = a) => p.evaluate(() => JSON.parse(localStorage.getItem('our-trip-v1')).stars)

  for (const k of ['다이어리', '둘이 쓰기', '토끼', '둘만의 방 만들기']) await click(k)
  const code = await a.locator('.invite code').innerText()
  const p = await fresh(390, 844, 0)
  await p.getByRole('button', { name: /^(내 )?다이어리$/ }).click()
  for (const k of ['둘이 쓰기', '고양이']) await click(k, p)
  await p.getByLabel('초대 코드').fill(code)
  await click('참여', p)
  for (const page of [a, p]) {
    await page.getByText('지금 둘 다 접속 중이에요.', { exact: true }).waitFor()
    await click('닫기', page)
  }
  await p.goto('about:blank')
  await open()
  await click('선물하기')
  await click('민트')
  await click('라일락')
  await a.locator('.wrap-form textarea').fill('우리 다음 산책도 함께해!')
  await shot('wrap')
  await click('별 조각 50개로 선물 보내기')
  await a.getByText('선물함에 배달했어요!').waitFor()
  assert.equal(await stars(), 40)
  await p.goto(server.resolvedUrls.local[0] + '#travel')
  await p.locator('.parcel-count').waitFor()
  await open(p)
  await p.locator('.shop-heading button').filter({ hasText: '선물함' }).click()
  await shot('sealed', p)
  assert.equal(await p.getByText('우리 다음 산책도 함께해!').count(), 0)
  await click('선물 열기', p)
  await p.getByText('우리 다음 산책도 함께해!').waitFor()
  await p.waitForTimeout(800)
  await shot('unwrapped', p)
  await click('옷장에서 입어 보기', p)
  await click('착용하기', p)
  await p.getByRole('button', { name: '벗기', exact: true }).waitFor()
  await p.reload()
  await p.waitForSelector('[data-hat=beret]')
  await a.getByText('개봉 완료').waitFor()
  await a.reload()
  await a.waitForSelector('[data-hat=beret]')
  assert.equal(await stars(), 40)
  assert.equal(await stars(p), 0)
  assert.deepEqual(errors, [])
  console.log('offline delivery, open, wear, restore OK')
} finally {
  await b.close()
  await server.close()
}
