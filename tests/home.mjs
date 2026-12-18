import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4305, strictPort: true } })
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
const click = async (p, name) => {
  const more = p.locator('[data-shelf=closed] .shelf-toggle')
  if (/잠자기|TV 보기|비 구경|자율 생활/.test(name) && await more.isVisible()) await more.click()
  await p.getByRole('button', { name, exact: true }).click()
}

const house = async (p) => {
  await click(p, '교감하기')
  await click(p, '둘만의 집')
  await p.waitForSelector('.house-tabs button[data-motion]')
}
const shot = async (p, name) => {
  await p.waitForTimeout(1000)
  await p.screenshot({ path: '.artifacts/' + name + '.png' })
}
try {
  const a = await open(1320, 820)
  await house(a)
  const canvas = a.locator('.house-stage canvas')
  const box = await canvas.boundingBox()
  await canvas.click({ position: { x: box.width * 0.5, y: box.height * 0.45 } })
  await a.waitForSelector('.house-actions button[aria-pressed=true]')
  assert.equal(await a.locator('.house-actions button[aria-pressed=true]').innerText(), '소파에 앉기')
  await a.locator('.house-tabs button').last().click()
  await click(a, '잠자기')
  await a.waitForSelector('.house-tabs button[data-motion=sleep]')
  await a.waitForSelector('.house-tabs button[data-motion=sit]')
  await shot(a, 'home')
  await click(a, '집 꾸미기')
  await click(a, '화분')
  await click(a, '책장')
  await click(a, '숲속 민트')
  await a.reload()
  await a.setViewportSize({ width: 390, height: 844 })
  await click(a, '다이어리')
  await click(a, '둘만의 집')
  await a.waitForSelector('.house-view[data-theme=mint]')
  await click(a, '집 꾸미기')
  assert.equal(await a.locator('.house-actions button').nth(3).innerText(), '책장')
  await shot(a, 'home-small')
  assert.ok(await a.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth))
  assert.ok(
    await canvas.evaluate(
      (c) => c.getBoundingClientRect().bottom <= c.parentElement.getBoundingClientRect().bottom,
    ),
  )
  await click(a, '생활로')
  await click(a, '자율 생활')
  await click(a, '더보기')
  await a.waitForSelector('.auto-home[aria-pressed=true]')
  await click(a, '접기')
  await click(a, '요리하기')
  await click(a, '해풍 직화 소고기 꼬치')
  await click(a, '함께 요리')
  await click(a, '상 차리기')
  await a.getByText(/일기 저장 완료/).waitFor()
  await a.waitForFunction(
    () => document.querySelectorAll('.house-tabs button[data-frame*="dining.png"]').length === 2,
  )
  await shot(a, 'meal-mobile')
  await click(a, '닫기')
  assert.ok(await a.evaluate(() => !document.querySelector('.house-view')))
  console.log('personal, swap, rest, mobile passed')
  await a.setViewportSize({ width: 1200, height: 800 })
  const b = await open(1160, 800)
  for (const p of [a, b]) {
    await click(p, '다이어리')
    await click(p, '둘이 쓰기')
  }
  await click(a, '둘만의 방 만들기')
  await b.getByLabel('초대 코드').fill(await a.locator('.invite code').innerText())
  await click(b, '참여')
  for (const p of [a, b]) {
    await p.getByText('지금 둘 다 접속 중이에요.', { exact: true }).waitFor()
    await click(p, '닫기')
    await house(p)
  }
  await a.getByText('둘이 함께 있어요', { exact: true }).waitFor()
  await click(b, '집 꾸미기')
  await click(b, '라일락')
  await a.waitForSelector('.house-view[data-theme=violet]')
  await click(b, '생활로')
  await click(a, '요리하기')
  await click(a, '바닷가 감바스 알 아히요')
  await click(b, '함께 요리')
  await a.getByText(/함께 요리 중/).waitFor()
  await a.waitForFunction(() =>
    [...document.querySelectorAll('.house-tabs button')].every((b) =>
      ['laugh', 'clap'].includes(b.dataset.motion),
    ),
  )
  await shot(a, 'home-dinner')
  await click(b, '상 차리기')
  await a.getByText(/일기 저장 완료/).waitFor()
  for (const p of [a, b]) {
    await p.waitForFunction(
      () => document.querySelectorAll('.house-tabs button[data-frame*="dining.png"]').length === 2,
    )
  }
  for (const animal of ['bear', 'raccoon']) {
    await a.waitForSelector(`.house-tabs button[data-frame$="${animal}-bite"]`)
  }
  await a.screenshot({ path: '.artifacts/meal-pair.png' })
  const seats = await a
    .locator('.house-tabs button')
    .evaluateAll((nodes) => nodes.map((n) => ({ ...n.dataset })))
  assert.equal(seats[0].artHeight, seats[1].artHeight)
  assert.notEqual(seats[0].location, seats[1].location)
  await a.locator('.house-nav button').first().click()
  await b.locator('.house-nav').getByText('침실', { exact: true }).waitFor()
  await click(a, 'TV 보기')
  await click(b, '함께 TV 보기')
  await a.getByText(/둘이 함께 · 오늘/).waitFor()
  await click(b, '비 구경')
  await click(a, '함께 비 구경')
  await b.getByText(/둘이 함께 · 오늘/).waitFor()
  await click(a, '닫기')
  await click(a, '다이어리')
  await click(a, '우리 달력')
  await a
    .locator('.entries')
    .getByText(/함께 빗소리/)
    .waitFor()
  await a
    .locator('.entries')
    .getByText(/TV를 보며/)
    .waitFor()
  await a
    .locator('.entries')
    .getByText(/둘이 함께 요리하고/)
    .waitFor()
  assert.deepEqual(errors, [])
  console.log('shared house, cooking and journal passed')
} finally {
  await browser.close()
  await server.close()
}
