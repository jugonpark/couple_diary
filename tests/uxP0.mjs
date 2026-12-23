import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { mkdir, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4394, strictPort: true } })
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader', '--disable-renderer-backgrounding'],
})
const url = server.resolvedUrls.local[0]
const errors = []
const button = (page, name) => page.getByRole('button', { name, exact: true })
const click = (page, name) => button(page, name).click()
async function shot(p, name) {
  await p.waitForTimeout(300)
  await p.screenshot({ path: '.artifacts/ux-' + name + '.png' })
  assert.ok(
    await p.evaluate(() =>
      [document.documentElement, ...document.querySelectorAll('dialog[open]')].every(
        (el) => el.scrollWidth <= el.clientWidth + 1,
      ),
    ),
    name + ' overflow',
  )
}
async function open(width, height) {
  const p = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(18000)
  await p.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (value) => (window.clip = value) },
    }),
  )
  await p.goto(url)
  await button(p, '둘만의 방 만들기 · 초대받기').waitFor()
  return p
}
try {
  const a = await open(390, 844)
  await shot(a, 'welcome')
  await click(a, '둘만의 방 만들기 · 초대받기')
  await button(a, '둘만의 방 만들기').waitFor()
  await shot(a, 'choose')
  await click(a, '토끼')
  await click(a, '둘만의 방 만들기')
  await click(a, '초대 문장 복사')
  await a.getByText(/초대 문장을 복사했어요/).waitFor()
  const invitation = await a.evaluate(() => window.clip)
  const b = await open(320, 640)
  await button(b, '시작 안내 닫기').filter({ hasText: '닫기' }).waitFor()
  await shot(b, 'welcome-small')
  await click(b, '둘만의 방 만들기 · 초대받기')
  const input = b.getByLabel('초대 코드', { exact: true })
  await input.fill('123')
  assert.ok(await button(b, '참여').isDisabled())
  assert.ok(await button(b, '둘만의 방 만들기').isDisabled())
  await input.evaluate((el, text) => {
    const data = new DataTransfer()
    data.setData('text/plain', text)
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
  }, invitation)
  assert.equal((await input.inputValue()).length, 18)
  await input.press('Enter')
  await click(b, '우리 달력에 기록하기')
  await click(b, '고마운 마음으로 시작하기')
  const text = b.getByLabel('기록 내용')
  assert.equal(await text.inputValue(), '오늘 너에게 고마웠던 건 ')
  await text.fill('함께 걸어 준 시간')
  await click(b, '함께 기록하기')
  await click(a, '우리 달력에 기록하기')
  await a.locator('.entries').getByText('함께 걸어 준 시간').waitFor()
  await shot(b, 'diary')
  await b.close()
  await a.close()
  console.log('invite, keyboard, sharing and 320px passed')
  const c = await open(390, 844)
  await click(c, '시작 안내 닫기')
  await c.reload()
  await button(c, '바닥을 눌러 걸어 볼까요?').waitFor()
  await c.setViewportSize({ width: 1280, height: 850 })
  await c.goto(url + '#travel')
  await c.reload()
  await c.waitForSelector('[data-renderer=paper]')
  const image =
    'data:image/png;base64,' +
    (await c.screenshot({ clip: { x: 320, y: 180, width: 640, height: 400 } })).toString('base64')
  await c.evaluate((image) => {
    const key = 'our-trip-v1',
      g = JSON.parse(localStorage.getItem(key))
    g.photos = [
      {
        id: 1,
        image,
        stage: 0,
        day: '2026.01.01',
        tasks: ['private-task'],
        reason: '여행지 도착',
        sessions: 0,
        seconds: 0,
      },
    ]
    localStorage.setItem(key, JSON.stringify(g))
  }, image)
  await c.reload()
  await c.getByRole('button', { name: /^(내 )?다이어리$/ }).click()
  await click(c, '사진첩')
  await click(c, '추억 카드 만들기')
  const download = c.getByRole('link', { name: '카드 저장' })
  await download.waitFor()
  await shot(c, 'card')
  assert.ok(!(await c.getByLabel('촬영 날짜 넣기').isChecked()))
  assert.ok(!(await c.locator('.photo-card').innerText()).includes('private-task'))
  const preview = () => c.locator('.photo-card canvas').evaluate((el) => el.toDataURL())
  const first = await preview()
  const [file] = await Promise.all([c.waitForEvent('download'), download.click()])
  assert.equal((await readFile(await file.path())).toString('base64'), first.split(',')[1])
  await c.getByLabel('촬영 날짜 넣기').check()
  await download.waitFor()
  assert.notEqual(await preview(), first)
  await c.setViewportSize({ width: 390, height: 844 })
  await shot(c, 'card-mobile')
  await click(c, '사진첩으로')
  await button(c, '추억 카드 만들기').waitFor()
  assert.equal(await c.evaluate(() => JSON.parse(localStorage.getItem('our-trip-v1')).photos[0].image), image)
  assert.deepEqual(errors, [])
  console.log('dismiss, preview, optional date, exported PNG and original passed')
} finally {
  await browser.close()
  await server.close()
}
