import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4302, strictPort: true } })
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
  const a = await open(390, 844)
  await a.evaluate(() => {
    const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(Date.now())
    localStorage.setItem('our-trip-cast-v1', JSON.stringify(['cat', 'raccoon']))
    localStorage.setItem(
      'our-trip-notes',
      JSON.stringify({ entries: [], life: { tree: { name: '오늘', date, counts: [0, 0], last: ['', ''] } } }),
    )
  })
  await a.addInitScript(() => {
    window.seen = new Set()
    new MutationObserver((records) => {
      for (const { target: b } of records)
        window.seen.add([b.dataset.autonomy, b.dataset.motion, b.dataset.mood].join(':'))
    }).observe(document, {
      attributes: true,
      subtree: true,
      attributeFilter: ['data-motion', 'data-autonomy'],
    })
  })
  await a.reload()
  await a.waitForSelector('[data-renderer=paper]')
  await a.waitForTimeout(3900)
  await a.waitForFunction(
    () => window.seen.has('favorite:run:fond') && window.seen.has('favorite:heart:fond'),
  )
  await a.screenshot({ path: '.artifacts/notice.png' })
  await a.locator('.gift-notice button').first().click()
  await click(a, '리본 풀기')
  await a.waitForSelector('.keepsake button:has-text("기념일 기록 보기")')
  await a.waitForTimeout(620)
  await a.screenshot({ path: '.artifacts/anniversary.png' })
  await click(a, '기념일 기록 보기')
  await a.waitForSelector('[data-memory=true]')
  await click(a, '닫기')
  await a.reload()
  await a.waitForSelector('[data-mood=fond]')
  assert.equal(await a.locator('.gift-notice').count(), 0)
  await click(a, '전체 메뉴')
  await click(a, '마음 성장일지')
  await click(a, '자율 행동')
  assert.ok(await a.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth))
  await a.screenshot({ path: '.artifacts/mood.png' })
  await click(a, '닫기')
  await a.reload()
  await a.waitForSelector('[data-renderer=paper]')
  await a.waitForTimeout(1400)
  assert.equal(await a.locator('[data-autonomy=favorite]').count(), 0)
  await click(a, '전체 메뉴')
  await click(a, '마음 성장일지')
  assert.equal(await a.getByLabel('자율 행동').getAttribute('aria-pressed'), 'false')
  assert.deepEqual(errors, [])
  console.log('favorite run, mood, gift, diary and toggle passed')
} finally {
  await browser.close()
  await server.close()
}
