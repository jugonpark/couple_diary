import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4301, strictPort: true } })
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

try {
  const a = await open(1280, 840)
  await a.evaluate(() =>
    localStorage.setItem(
      'our-trip-notes',
      JSON.stringify(
        ['캠핑장에서 모닥불을 봤어', '바닷가에서 소고기 꼬치를 먹었어'].map((text, i) => ({
          id: 'note' + i,
          day: '2026.01.01',
          author: 0,
          kind: '일기',
          time: '',
          text,
        })),
      ),
    ),
  )
  await a.reload()
  await click(a, '교감하기')
  await click(a, '마음 성장일지')
  await a.waitForSelector('.growth-book')
  assert.match(await a.locator('.growth-score').innerText(), /마음 4/)
  await a.screenshot({ path: '.artifacts/growth.png' })
  await a.setViewportSize({ width: 390, height: 844 })
  await a.locator('.growth-tabs button').last().click()
  assert.match(await a.locator('.growth-score').innerText(), /마음 2/)
  await a.waitForTimeout(350)
  await a.screenshot({ path: '.artifacts/growth-small.png' })
  assert.equal(await a.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth), true)
  await a.locator('.growth-source').click()
  await a.waitForSelector('[data-memory=true]')
  await click(a, '닫기')
  await click(a, '전체 메뉴')
  await click(a, '마음 성장일지')
  await click(a, '낮잠 자기')
  await a.waitForSelector('[data-action=sleep]')
  assert.deepEqual(errors, [])
  console.log('growth, profiles, mobile, memory, sleep passed')
} finally {
  await browser.close()
  await server.close()
}
