import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4282, strictPort: true } })
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await b.newPage({ viewport: { width: 1360, height: 840 } })
  const errors = []
  p.setDefaultTimeout(18000)
  p.on('pageerror', (err) => errors.push(err.message))
  p.on('response', (r) => {
    if (r.status() >= 400) console.log(r.status(), r.url())
  })
  p.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  await p.goto(server.resolvedUrls.local[0] + '#travel')
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  const snap = async (name) => {
    await p.screenshot({ path: '.artifacts/moment-' + name + '.png' })
    console.log(name)
  }
  const frame = (key) =>
    p.waitForFunction((k) => document.querySelector('.characters button[data-frame$="' + k + '.webp"]'), key)
  const choose = async (name) => {
    await click('교감하기')
    await click(name)
  }
  await p.waitForSelector('[data-renderer=paper]')
  for (const k of ['여행 안내', '낮', '닫기']) await click(k)
  await click('교감하기')
  await snap('menu')
  await click('포옹하기')
  await frame('hug2')
  await p.waitForTimeout(500)
  await snap('hug')
  await choose('마주 보고 대화하기')
  await p.waitForSelector('[data-frame*="#bear-dialogue-"][data-talk-role="speak"]', {state:'attached'})
  const a = p.locator('.characters span').first()
  const z = p.locator('.characters span').last()
  assert.ok(await a.innerText())
  await snap('talk')
  await z.waitFor({ state: 'visible' })
  assert.ok(await z.innerText())
  await p.waitForSelector('[data-frame*="#raccoon-dialogue-"][data-talk-role="speak"]', {state:'attached'})
  await snap('answer')
  for (const [name, pose] of [
    ['손잡기', 'hold2'],
    ['선물 건네기', 'gift2'],
    ['볼 뽀뽀', 'kiss2'],
    ['같이 춤추기', 'bear-dance'],
    ['손 흔들기', 'bear-wave'],
    ['산책하기', 'walk'],
    ['달리기', 'run'],
  ]) {
    await choose(name)
    if (name==='손잡기') await p.waitForSelector('[data-frame$="-stroll-side"]')
    else if (pose === 'walk' || pose === 'run')
      await p.waitForSelector(`[data-action="${pose}"][data-frame*="bear-${pose}"]`, {state:'attached'})
    else await frame(pose)
    await snap(pose)
  }
  await p.setViewportSize({ width: 390, height: 844 })
  await click('전체 메뉴')
  await click('교감 동작')
  await snap('menu-mobile')
  await click('낮잠 자기')
  await frame('raccoon-sleep')
  await snap('sleep-mobile')
  await p.setViewportSize({ width: 320, height: 740 })
  const [topBar, dockBar] = await Promise.all(
    ['.space-top', '.space-dock'].map((selector) => p.locator(selector).boundingBox()),
  )
  assert.ok(topBar && topBar.x >= 0 && topBar.x + topBar.width <= 320)
  assert.ok(dockBar && dockBar.x >= 0 && dockBar.x + dockBar.width <= 320)
  await p.setViewportSize({ width: 1360, height: 840 })
  await p.waitForTimeout(350)
  await snap('sleep')
  await p.locator('.characters button').first().click()
  await a.waitFor({ state: 'visible' })
  await choose('포옹하기')
  await frame('hug2')
  await click('오늘의 루틴')
  await click('시작')
  await frame('bear-read')
  assert.equal(await a.innerText(), '')
  await click('일시정지')
  await click('루틴 접기')
  await p.waitForSelector('.characters button[data-action=walk]')
  assert.deepEqual(errors, [])
  console.log('Passed')
} finally {
  await b.close()
  server.httpServer.close()
}
