import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4319, strictPort: true } })
const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
})
const click = (p, name) => p.getByRole('dialog').getByRole('button', { name, exact: true }).click()
const shot = (p, name) => p.screenshot({ path: '.artifacts/life-' + name + '.png' })
const errors = []
async function open(width, height) {
  const p = await browser.newPage({ viewport: { width, height } })
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(14000)
  await p.goto(server.resolvedUrls.local[0])
  await p.waitForSelector('.house-tabs [data-motion]')
  await p.waitForTimeout(1100)
  return p
}
try {
  const a = await open(1360, 850)
  await shot(a, 'home')
  await a.locator('.store-link').click()
  await a.waitForFunction(() => document.querySelectorAll('.furniture-grid img').length === 8)
  await shot(a, 'shop')
  await click(a, '생활로')
  await click(a, '요리하기')
  await a
    .locator('.home-food img')
    .first()
    .evaluate((im) => im.decode())
  await shot(a, 'food')
  await click(a, '생활로')
  await a.locator('.house-stage canvas').click({
    position: await a
      .locator('.house-stage canvas')
      .evaluate((c) => ({ x: c.clientWidth * 0.43, y: c.clientHeight * 0.704 })),
  })
  await a.getByText(/여기서 잠깐/).waitFor()
  await click(a, '외출')
  await shot(a, 'map')
  await a.locator('.life-map button').last().click()
  await a.locator('h1', { hasText: '바닷가 캠핑' }).waitFor()
  await a.waitForTimeout(1400)
  await shot(a, 'beach')
  await a.getByRole('button', { name: '메뉴', exact: true }).click()
  await a.getByRole('button', { name: '산책 수첩', exact: true }).click()
  const site = a.locator('.trail-guide button[data-ready]').first()
  await site.click()
  await a.getByRole('button', { name: '소라 줍기', exact: true }).click()
  await site.getByText('수집').waitFor()
  await site.click()
  await a.getByText(/진주빛 소라 · 획득/).waitFor()
  await shot(a, 'trail')
  await a.reload()
  await a.waitForSelector('.house-tabs [data-motion]')
  await a.waitForTimeout(800)
  await shot(a, 'souvenir')
  await a.locator('.store-link').getByText('10', { exact: true }).waitFor()
  await click(a, '함께하기')
  await click(a, '둘만의 방 만들기')
  const code = await a.locator('.invite code').innerText()
  await click(a, '닫기')
  const b = await open(840, 800)
  await shot(b, 'mobile')
  for (const [width, height] of [
    [840, 680],
    [1024, 720],
  ]) {
    await b.setViewportSize({ width, height })
    await b.waitForTimeout(400)
    await shot(b, 'home-' + width)
    const covered = await b
      .locator('.house-view button,.life-bar button,.life-preview button')
      .evaluateAll((buttons) =>
        buttons
          .filter((button) => {
            if (!button.checkVisibility()) return false
            const r = button.getBoundingClientRect()
            return !button.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
          })
          .map((button) => button.textContent),
      )
    assert.deepEqual(covered, [])
  }
  await b.setViewportSize({ width: 840, height: 800 })
  await click(b, '함께하기')
  await b.getByLabel('초대 코드').fill(code)
  await click(b, '참여')
  await b.getByText('우리의 캐릭터').waitFor()
  await click(b, '닫기')
  for (const p of [a, b]) await p.getByText('둘이 함께 있어요').waitFor()
  await a.keyboard.press('ArrowRight')
  await b
    .locator('.house-tabs button')
    .first()
    .getByText(/쉬는 중/)
    .waitFor()
  await click(a, '대화')
  await a.getByLabel('메시지').fill('저녁 같이 먹을까?')
  await click(a, '보내기')
  await b.locator('.room-bubble:visible').waitFor()
  await shot(b, 'bubble')
  await click(b, '대화')
  await b.getByLabel('메시지').waitFor()
  await b.getByRole('log').getByText('저녁 같이 먹을까?', { exact: true }).waitFor()
  await b.getByLabel('메시지').fill('좋아! 감바스 먹자')
  await click(b, '보내기')
  await a.getByRole('log').getByText('좋아! 감바스 먹자', { exact: true }).waitFor()
  await shot(b, 'talk')
  assert.deepEqual(errors, [])
  console.log('home, movement, beach collecting and bidirectional messages passed')
} finally {
  await browser.close()
  await server.close()
}
