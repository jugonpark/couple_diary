import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
await mkdir('.artifacts', { recursive: true })
process.env.DIARY_TEST = '1'
const server = await preview({ preview: { host: '127.0.0.1', port: 4285, strictPort: true } })
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 850 }, hasTouch: true })
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const shot = (name) => page.screenshot({ path: '.artifacts/control-' + name + '.png' })
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const actor = (i) => page.locator('.characters button').nth(i)
  // The camera follows the pilot. Compare world positions for motion and screen pixels for taps.
  const position = (i) => actor(i).evaluate(el => el.dataset.position.split(',').map(Number))
  const moved = (index, axis, from, delta) => page.waitForFunction(
    ({ index, axis, from, delta }) => {
      const current = Number(document.querySelectorAll('.characters button')[index].dataset.position?.split(',')[axis])
      return (current - from) * Math.sign(delta) > Math.abs(delta)
    }, { index, axis, from, delta })
  const feet = async (i) => {
    const b = await actor(i).boundingBox()
    return [b.x + b.width / 2, b.y + b.height]
  }
  const idle = async () => {
    await page.waitForSelector('.characters button[data-motion=idle] + button[data-motion=idle]')
    await page.waitForTimeout(460)
  }
  await page.goto(server.resolvedUrls.local[0] + '#travel')
  await page.waitForSelector('[data-renderer=paper]')
  for (const name of ['여행 안내', '낮', '닫기']) await click(name)
  await click('메뉴')
  await click('직접 이동')
  await idle()
  const start = await position(0),
    partner = await position(1)
  await page.keyboard.down('a')
  await page.waitForSelector('[data-pilot="1"][data-motion=walk]')
  await moved(0, 0, start[0], -0.25)
  await page.keyboard.up('a')
  await idle()
  assert.ok((await position(0))[0] < start[0] - 0.25)
  assert.deepEqual(await position(1), partner)
  await page.keyboard.press('2')
  await page.keyboard.down('Shift')
  await page.keyboard.down('ArrowDown')
  await page.waitForSelector('[data-pilot="2"][data-motion=run]')
  await moved(1, 1, partner[1], 0.25)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await idle()
  const stopped = await position(1)
  assert.ok(stopped[1] > partner[1] + 0.25)
  await page.waitForTimeout(250)
  assert.deepEqual(await position(1), stopped)
  await page.keyboard.up('ArrowDown')
  await page.keyboard.up('Shift')
  await shot('desktop')
  console.log('walk, role switch, run and blur')
  await click('오늘의 루틴')
  await click('할 일 추가')
  await page.keyboard.type('wasd12')
  await page.keyboard.press('ArrowLeft')
  assert.equal(await page.getByLabel('새 할 일').inputValue(), 'wasd12')
  await page.keyboard.press('Escape')
  await idle()
  assert.equal(await actor(1).getAttribute('data-pilot'), '2')
  if (!(await page.locator('#routine').isVisible())) await click('오늘의 루틴')
  await click('시작')
  await page.waitForSelector('[data-motion=read]')
  await page.keyboard.press('1')
  await page.keyboard.press('ArrowLeft')
  assert.equal(await actor(0).getAttribute('data-motion'), 'read')
  await click('일시정지')
  await click('루틴 접기')
  await idle()
  const b = await actor(0).boundingBox()
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width / 2 + 70, b.y + b.height / 2 + 43, { steps: 6 })
  await page.mouse.up()
  await idle()
  assert.equal(await page.locator('#care:popover-open').count(), 0)
  assert.equal(await actor(0).getAttribute('data-pilot'), '1')
  assert.ok((await position(0))[1] > start[1] + 0.15)
  const p = await feet(0)
  await page.mouse.click(p[0], p[1] - 50)
  await page.waitForSelector('#care:popover-open')
  await click('돌보기 닫기')
  console.log('typing, focus, drag versus short tap')
  await page.keyboard.press('Escape')
  await page.waitForSelector('.drive', { state: 'hidden' })
  await idle()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(450)
  await click('전체 메뉴')
  await click('직접 이동')
  await click('이동 방향과 주변 행동 선택')
  await click('2번 라쿤 직접 이동')
  const mobile = await feet(1)
  const origin = await position(1)
  await page.touchscreen.tap(mobile[0] + 21, mobile[1] + 28)
  await moved(1, 1, origin[1], 0.1)
  await idle()
  assert.ok((await position(1))[1] > origin[1] + 0.1)
  await page.waitForTimeout(1800)
  await shot('touch')
  await page.setViewportSize({ width: 320, height: 740 })
  await page.waitForTimeout(400)
  await shot('small')
  await click('이동 방향과 주변 행동 선택')
  await click('자동')
  await page.waitForSelector('.characters [data-pilot]', { state: 'detached' })
  // The next automatic action depends on time of day and earlier actions.
  await page.waitForFunction(() => !document.querySelector(':popover-open') &&
    [...document.querySelectorAll('.characters button')].some(el => el.dataset.action || el.dataset.autonomy),
    undefined, { timeout: 45000 })
  assert.deepEqual(errors, [])
  console.log('touch destination and auto resume passed')
} finally {
  await browser.close()
  server.httpServer.close()
}
