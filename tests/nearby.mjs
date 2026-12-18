import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4292, strictPort: true } })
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
  p.setDefaultTimeout(14500)
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(server.resolvedUrls.local[0] + '#travel')
  await p.waitForSelector('[data-renderer=paper]')
  return p
}
const click = (p, name) => p.getByRole('button', { name, exact: true }).click()
const near = (p, action) => p.locator('[data-near=' + action + ']').click()
const snap = async (p, name) => {
  await p.screenshot({ path: '.artifacts/near-' + name + '.png' })
  console.log(name)
}
try {
  const a = await open(1360, 850)
  for (const name of ['여행 안내', '낮', '닫기']) await click(a, name)
  await a.keyboard.press('1')
  await a.keyboard.down('ArrowUp')
  await a.waitForSelector('[data-near=sit]')
  await a.keyboard.up('ArrowUp')
  await a.keyboard.press('e')
  await a.waitForSelector('[data-frame$="bear-sofa.png"]')
  await a.keyboard.press('2')
  await near(a, 'bench')
  await near(a, 'sit')
  await a.waitForSelector('[data-frame$="raccoon-sofa.png"]')
  await a.waitForTimeout(550)
  assert.equal(await a.locator('[data-motion=sit]').count(), 2)
  await snap(a, 'bench')
  await near(a, 'stand')
  await near(a, 'garden')
  await a.waitForSelector('[data-near=pick]')
  const drive = await a.locator('.drive').boundingBox()
  const nav = await a.locator('.right-dock').boundingBox()
  assert.ok(drive.y + drive.height < nav.y)
  await snap(a, 'garden')
  await near(a, 'pick')
  await a.waitForSelector('[data-motion=pick]')
  await a.waitForTimeout(1050)
  await snap(a, 'flower')
  assert.equal(await a.locator('[data-near=pick]').count(), 0)
  await a.keyboard.press('1')
  await near(a, 'stand')
  await near(a, 'approach')
  await near(a, 'hold')
  await a.waitForSelector('[data-frame$="-stroll-side"]')
  await snap(a, 'hold')
  await a.waitForSelector('[data-near=hug]')
  await a.keyboard.press('h')
  await a.waitForSelector('[data-frame$="hug2.webp"]')
  await snap(a, 'hug')
  await a.keyboard.press('Escape')
  const b = await open(320, 740)
  for (const p of [a, b]) {
    await click(p, '다이어리')
    await click(p, '둘이 쓰기')
  }
  await click(a, '둘만의 방 만들기')
  await b.getByLabel('초대 코드').fill(await a.locator('.invite code').innerText())
  await click(b, '참여')
  await b.getByText('지금 둘 다 접속 중이에요.', { exact: true }).waitFor()
  for (const p of [a, b]) {
    await click(p, '우리 달력')
    await p.getByRole('button', { name: /으로 함께 산책하기/ }).click()
  }
  await a.waitForSelector('[data-near=approach]')
  await near(a, 'bench')
  await near(a, 'sit')
  await b.waitForSelector('[data-motion=sit]')
  const checkMenu = async (selector) => {
    const dock = await b.locator('.right-dock').boundingBox()
    const area = await b.locator(selector).boundingBox()
    assert.ok(area && area.y + area.height <= dock.y, selector + ' overlaps menu')
  }
  await checkMenu('.walk-status')
  await snap(b, 'shared-seat')
  await near(a, 'stand')
  await near(b, 'garden')
  await near(b, 'pick')
  await a.waitForSelector('[data-motion=pick]')
  await near(a, 'approach')
  await near(a, 'hug')
  await b.getByRole('button', { name: '수락하기' }).waitFor()
  await checkMenu('.invitation')
  await click(b, '수락하기')
  await Promise.all([a, b].map((p) => p.waitForSelector('[data-motion=hug]')))
  await checkMenu('.invitation')
  assert.equal(await b.locator('.camp-world-hints button:visible').count(), 0)
  await snap(b, 'shared-hug')
  await b.keyboard.press('ArrowLeft')
  await Promise.all([a, b].map((p) => p.waitForSelector('[data-action=""]')))
  assert.deepEqual(errors, [])
  console.log('Passed')
} finally {
  await browser.close()
  server.httpServer.close()
}
