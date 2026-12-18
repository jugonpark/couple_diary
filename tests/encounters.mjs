import { chromium } from 'playwright-core'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { port: 4355, host: '127.0.0.1', strictPort: true } })
const b = await chromium.launch({
  channel: 'chrome',
  args: [
    '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
})
const errors = []
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 800 } })
  p.on('pageerror', (err) => {
    errors.push(err.message)
    console.log(err.message)
  })
  p.setDefaultTimeout(14000)
  await p.addInitScript(() => localStorage.setItem('our-trip-cast-v1', JSON.stringify(['cat', 'rabbit'])))
  await p.goto(server.resolvedUrls.local[0])
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  const shot = (name) => p.screenshot({ path: '.artifacts/encounter-' + name + '.png' })
  async function stroll(place, other) {
    const actors = place === 'house' ? '.house-tabs button' : '.characters button'
    const coords = (page) =>
      page
        .locator(actors)
        .evaluateAll((nodes) =>
          nodes.map((n) => (n.dataset.location || n.dataset.position).split(',').map(Number)),
        )
    await p.waitForTimeout(1200)
    const start = await coords(p)
    for (const key of ['ArrowRight', 'ArrowLeft']) {
      await (other || p).keyboard.down(key)
      await p.waitForTimeout(360)
      await (other || p).keyboard.up(key)
      await p.waitForTimeout(800)
      const pos = await coords(p)
      console.log(place, key, start, pos)
      assert.ok(Math.abs(pos[1][0] - pos[0][0] - start[1][0] + start[0][0]) < 0.035)
      if (key === 'ArrowRight') assert.ok(pos[0][0] > start[0][0] + 0.12)
      if (other) assert.deepEqual(await coords(other), pos)
    }
    await shot(place + '-walking')
    await (other || p).getByRole('button', { name: '손 놓기' }).click()
  }
  for (const place of ['house', 'garden']) {
    if (place === 'garden') {
      await p.setViewportSize({ width: 390, height: 844 })
      await click('정원')
    }
    const scope = p.locator(place === 'house' ? '.house-view' : '.garden-hud')
    const actors = place === 'house' ? '.house-tabs button' : '.characters button'
    await scope.waitFor()
    await p.waitForTimeout(850)
    await shot(place + '-entry')
    for (const [key, label] of [
      ['hug', '포옹하기'],
      ['hold', '손잡기'],
      ['kiss', '볼 뽀뽀'],
    ]) {
      if (place === 'house' && key === 'hold') await shot('house-phone')
      await scope.locator('.tender-launch').click()
      if (key === 'hug') await shot(place + '-menu')
      await scope.getByRole('button', { name: label, exact: true }).click()
      await p.waitForFunction(
        ([selector, k]) => document.querySelectorAll(selector + '[data-motion=' + k + ']').length === 2,
        [actors, key],
      )
      await p.waitForTimeout(1300)
      await shot(place + '-' + key)
      const frames = await p.locator(actors).evaluateAll((nodes) => nodes.map((n) => n.dataset.frame))
      assert.ok(
        frames.every((f) => f.includes(key === 'hug' ? 'embrace.png' : key==='hold'?'stroll.png':'affection.png')),
        frames.join(','),
      )
      console.log(place, label, frames)
      if (key === 'hug') await scope.locator('.tender-launch:enabled').waitFor()
      else if (key === 'hold') await stroll(place)
      else await scope.getByRole('button', { name: '교감 끝내기' }).click()
      if (key === 'hug' && place === 'house') await p.setViewportSize({ width: 390, height: 844 })
    }
  }
  const q = await b.newPage({ viewport: { width: 1200, height: 800 } })
  q.on('pageerror', (e) => errors.push(e.message))
  const tap = (page, name) => page.getByRole('button', { name, exact: true }).click()
  for (const page of [p, q]) {
    await page.goto(server.resolvedUrls.local[0] + '?shared=1#travel')
    await page.waitForSelector('[data-renderer=paper]')
    await tap(page, '다이어리')
    await tap(page, '둘이 쓰기')
  }
  await tap(p, '둘만의 방 만들기')
  await q.getByLabel('초대 코드').fill(await p.locator('.invite code').innerText())
  await tap(q, '참여')
  for (const page of [p, q]) {
    await page.getByText('지금 둘 다 접속 중이에요.', { exact: true }).waitFor()
    await tap(page, '닫기')
    await tap(page, '교감하기')
    await tap(page, '둘만의 집')
  }
  for (const loc of ['house', 'garden']) {
    if (loc === 'garden')
      for (const page of [p, q]) {
        await tap(page, '닫기')
        await tap(page, '다이어리')
        await tap(page, '우리 달력')
        await tap(page, '둘만의 정원')
      }
    await p.getByText(loc === 'garden' ? '함께 가꾸는 중' : '둘이 함께 있어요', { exact: true }).waitFor()
    await p.locator('.tender-launch').click()
    await tap(p, '포옹하기')
    await tap(q, '수락하기')
    for (const page of [p, q])
      await page.waitForFunction(
        (selector) => document.querySelectorAll(selector + '[data-motion=hug]').length === 2,
        loc === 'garden' ? '.characters button' : '.house-tabs button',
      )
    await p.waitForTimeout(1150)
    await shot('shared-' + loc)
    await tap(q, '교감 끝내기')
    await p.locator('.tender-launch:enabled').waitFor()
    await p.locator('.tender-launch').click()
    await tap(p, '손잡기')
    await tap(q, '수락하기')
    await p.waitForTimeout(3100)
    await stroll(loc, q)
    await p.locator('.tender-launch:enabled').waitFor()
    console.log('shared', loc, 'passed')
  }
  assert.deepEqual(errors, [])
} catch (err) {
  for (const context of b.contexts())
    for (const page of context.pages())
      await page.screenshot({ path: '.artifacts/encounter-fail-' + page.viewportSize().width + '.png' })
  throw err
} finally {
  await b.close()
  await server.close()
}
