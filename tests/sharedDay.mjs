import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
await mkdir('.artifacts', { recursive: true })
process.env.DIARY_TEST = '1'
const server = await preview({ preview: { host: '127.0.0.1', port: 4298, strictPort: true } })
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
  const fresh = async (width, height) => {
    const p = await b.newPage({ viewport: { width, height } })
    p.setDefaultTimeout(15000)
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
    })
    await p.goto(server.resolvedUrls.local[0] + '#travel')
    await p.waitForSelector('[data-renderer=paper]')
    return p
  }
  const a = await fresh(1280, 800)
  const button = (name, p = a) => p.getByRole('button', { name, exact: true })
  const click = (name, p = a) => button(name, p).click()
  const open = async (page) => {
    await page.getByRole('button', { name: /^(전체 )?메뉴$/ }).click()
    await click('함께한 하루', page)
    await page.locator('.day-letter').waitFor()
  }
  const openDiary = (page) => page.getByRole('button', { name: /^(내 )?다이어리$/ }).click()
  await openDiary(a)
  for (const k of ['둘이 쓰기', '토끼', '둘만의 방 만들기']) await click(k)
  const code = await a.locator('.invite code').innerText()
  const p = await fresh(390, 844)
  await openDiary(p)
  for (const k of ['둘이 쓰기', '고양이']) await click(k, p)
  await p.getByLabel('초대 코드').fill(code)
  await click('참여', p)
  for (const page of [a, p]) {
    await page.getByText('지금 둘 다 접속 중이에요.', { exact: true }).waitFor()
    await click('닫기', page)
  }

  const submit = async (page, answer) => {
    await page.getByLabel('내 답변').fill(answer)
    await click('답변 보내기', page)
    await page.locator('.day-answers').getByText(answer, { exact: true }).waitFor()
  }
  const x = '네가 아침에 건넨 커피',
    y = '강가에서 함께 보던 저녁 하늘'
  await p.goto('about:blank')
  await open(a)
  await submit(a, x)
  await a.screenshot({ path: '.artifacts/day-locked.png' })
  await a.goto('about:blank')
  await p.goto(server.resolvedUrls.local[0] + '#travel')
  await p.waitForSelector('[data-renderer=paper]')
  await open(p)
  await p.getByText(/답변이 도착했어요/).waitFor()
  assert.ok(!(await p.locator('body').innerText()).includes(x))
  await p.screenshot({ path: '.artifacts/day-mobile.png' })
  const layout = await p
    .locator('.day-letter form')
    .evaluate((form) =>
      Array.from(form.children, (e) => e.getBoundingClientRect()).every(
        (r, i, all) => !i || r.top >= all[i - 1].bottom,
      ),
    )
  assert.ok(layout, 'answer controls must not overlap')
  await submit(p, y)
  await p.locator('.day-answers').getByText(x, { exact: true }).waitFor()
  await click('우리 달력에서 보기', p)
  await p.locator('[data-memory=true]').getByText(new RegExp(x)).waitFor()
  await click('닫기', p)
  await a.goto(server.resolvedUrls.local[0] + '#travel')
  await a.waitForSelector('[data-renderer=paper]')
  for (const page of [a, p]) {
    await open(page)
    await page.locator('.day-answers').getByText(y, { exact: true }).waitFor()
    assert.equal(await page.locator('.day-tasks [data-done=true]').count(), 1)
    if (page === a) await a.screenshot({ path: '.artifacts/day-reveal.png' })
    await page.locator('.day-tasks button').last().click()
    await page.waitForSelector('.characters .mine')
  }
  await p.waitForTimeout(1400)
  await click('둘이 한 컷', a)
  await a.getByText('우리 달력에 사진을 남겼어요!').waitFor()
  await open(p)
  await p.waitForFunction(() => document.querySelectorAll('.day-tasks [data-done=true]').length === 2)
  for (const width of [390, 320]) {
    await p.setViewportSize({ width, height: 720 })
    assert.ok(await p.locator('.shared-day').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  }
  await p.locator('.day-tasks button').nth(1).click()
  await p.waitForSelector('main.in-garden [data-bed="0"]')
  await open(a)
  await a.locator('.day-tasks button').nth(1).click()
  await a.locator('[data-bed="0"]').click()
  await a.waitForSelector('[data-near-bed="0"]')
  await click('씨앗 심기', a)
  await a.locator('[data-flower-id="lavender"]').click()
  await click('이 꽃으로 심기', a)
  await p.waitForSelector('[data-bed="0"][data-phase=seed]')
  await p.locator('[data-bed="0"]').click()
  await p.waitForSelector('[data-near-bed="0"]')
  await click('물 주기', p)
  await p.waitForSelector('[data-bed="0"][data-phase=growing]')
  for (const page of [a, p]) {
    await click('정원 나가기', page)
    await open(page)
    await page.waitForFunction(() => document.querySelectorAll('.day-tasks [data-done=true]').length === 3)
  }
  await a.screenshot({ path: '.artifacts/day-done.png' })
  assert.deepEqual(errors, [])
  console.log('async answers, calendar, photo progress, mobile layout and garden handoff passed')
} finally {
  await b.close()
  await server.close()
}
