import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4300, strictPort: true } })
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
  const a = await open(1366, 850)
  await a.evaluate(() =>
    localStorage.setItem(
      'our-trip-notes',
      JSON.stringify([
        { day: '2026.01.01', text: '오늘 너무 힘들었어', id: 'old1', author: 0, time: '', kind: '일기' },
      ]),
    ),
  )
  await a.reload()
  await a.waitForSelector('.story-source')
  await a.screenshot({ path: '.artifacts/companion.png' })
  await a.setViewportSize({ width: 390, height: 844 })
  await a.waitForTimeout(450)
  await a.screenshot({ path: '.artifacts/companion-small.png' })
  await click(a, '이야기 펼치기')
  await a.locator('.story-source').click()
  await a.waitForSelector('[data-memory=true] .little-reply')
  assert.match(await a.locator('[data-memory=true]').innerText(), /내가 옆에 있을게/)
  await click(a, '닫기')
  await click(a, '교감하기')
  await click(a, '먼저 말 걸기')
  await click(a, '캐릭터 이야기')
  await a.waitForSelector('.story-actions')
  await a.reload()
  await a.waitForSelector('[data-renderer=paper]')
  await click(a, '교감하기')
  assert.equal(await a.getByLabel('먼저 말 걸기').getAttribute('aria-pressed'), 'false')
  await click(a, '캐릭터 이야기')
  await a.locator('.story-actions button').last().click()
  await a.waitForSelector('[data-motion=hug]')
  console.log('memory, mute and hug passed')
  await a.setViewportSize({ width: 1366, height: 850 })
  const b = await open(1260, 820)
  for (const p of [a, b]) {
    await click(p, '다이어리')
    await click(p, '둘이 쓰기')
  }
  await click(a, '둘만의 방 만들기')
  await b.getByLabel('초대 코드').fill(await a.locator('.invite code').innerText())
  await click(b, '참여')
  for (const p of [a, b]) {
    await p.getByText('지금 둘 다 접속 중이에요.', { exact: true }).waitFor()
    await click(p, '함께 산책하기')
  }
  await a.waitForSelector('[data-autonomy=welcome][data-motion=wave]')
  console.log('partner welcome passed')
  await click(a, '교감하기')
  await click(a, '캐릭터 이야기')
  assert.equal(await a.locator('.story-source').count(), 0)
  await click(a, '짝꿍에게 제안')
  await click(b, '수락하기')
  await Promise.all([a, b].map((p) => p.waitForSelector('[data-action=walk]')))
  await a.waitForSelector('[data-action=walk]', { state: 'detached' })
  for (const p of [a, b]) {
    await click(p, '교감하기')
    await click(p, '마음 성장일지')
    await p.locator('.growth-tabs button').first().click()
    assert.equal(await p.locator('.growth-source').count(), 0)
  }
  assert.equal(await a.locator('.growth-score').innerText(), await b.locator('.growth-score').innerText())
  await click(b, '닫기')
  await a.locator('.growth-invite button').click()
  await click(b, '수락하기')
  await Promise.all([a, b].map((p) => p.waitForSelector('[data-action=talk]')))
  assert.deepEqual(errors, [])
  console.log('shared invitation passed')
} finally {
  await browser.close()
  await server.close()
}
