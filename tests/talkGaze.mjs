import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

process.env.DIARY_TEST = '1'
const server = await preview({ preview: { host: '127.0.0.1', port: 4409, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })

async function readActors(page) {
  return page.locator('.characters button').evaluateAll((list) =>
    list.map((b) => ({
      frame: b.dataset.frame ?? '',
      action: b.dataset.action ?? '',
      motion: b.dataset.motion ?? '',
      gaze: b.dataset.gaze ?? '',
      role: b.dataset.talkRole ?? '',
      nod: b.dataset.nod ?? '',
      blink: b.dataset.blink ?? '',
      line: b.querySelector('span')?.textContent ?? '',
    })),
  )
}

try {
  await mkdir('.artifacts/mobile', { recursive: true })
  const errors = []

  // 1. Standard motion: Han River 390x844 talk start, nod/blink, turn switch, end, and walk transition.
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (/Shader Error|WebGL context lost/.test(m.text())) errors.push(m.text())
  })
  const checkClear = async () => {
    assert.equal(await page.locator('.camp-world-hints:visible').count(), 0)
    assert.ok(await page.locator('.characters button').evaluateAll((buttons) =>
      buttons.every((b) => getComputedStyle(b, '::before').visibility === 'hidden')))
    const bubble = await page.locator('.characters button span:not(:empty)').boundingBox()
    assert.ok(bubble && bubble.x >= 0 && bubble.x + bubble.width <= 390)
  }
  page.setDefaultTimeout(18000)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()

  const openTalk = async (targetPage) => {
    await targetPage.getByRole('button', { name: '전체 메뉴', exact: true }).click()
    await targetPage.getByRole('button', { name: '교감 동작', exact: true }).click()
    await targetPage.getByRole('button', { name: '마주 보고 대화하기', exact: true }).click()
  }

  await page.clock.setFixedTime(new Date('2026-12-17T03:00:00Z'))
  await page.goto(server.resolvedUrls.local[0])
  await click('여행 떠나기')
  await click('한강')
  await page.waitForSelector('main.stage1')
  await page.waitForSelector('[data-renderer=paper]')
  await page.waitForTimeout(800)

  await openTalk(page)
  await page.waitForSelector('.characters button[data-action="talk"][data-frame*="dialogue.png#"]', { state: 'attached' })
  await page.waitForFunction(() => {
    const btns = [...document.querySelectorAll('.characters button')]
    return btns.length === 2 && btns[0].dataset.gaze === 'right' && btns[1].dataset.gaze === 'left'
  })

  const atStart = await readActors(page)
  console.log('start', atStart)
  assert.deepEqual(
    atStart.map((a) => a.gaze),
    ['right', 'left'],
  )
  assert.deepEqual(
    atStart.map((a) => a.role),
    ['speak', 'listen'],
  )
  assert.ok(atStart[0].line.length > 0, 'speaker bubble should appear on talk start')
  await checkClear()
  await page.screenshot({ path: '.artifacts/mobile/d12-talk-start.png' })

  // Sample across turns to verify listener nod, brief blink, and speaker handoff.
  let sawRightNod = false
  let sawLeftNod = false
  let sawBlink = false
  let sawTurnSwitch = false
  let shy = false, joined = false, clasp = false
  let speakerNodded = false
  for (let i = 0; i < 108; i++) {
    const state = await readActors(page)
    if (state[0].frame.endsWith('-shy') && state[0].gaze === 'left') shy = true
    if (shy && state.every(a => a.frame.endsWith('-laugh'))) joined = true
    if (!clasp && state.every(a => a.frame.endsWith('-hand'))) {
      assert.ok(state.every(a => !a.role && !a.line && a.action === 'talk'))
      clasp = true
      await page.waitForTimeout(280)
      await page.screenshot({path:'.artifacts/mobile/d12-hands.png'})
    }
    for (const a of state) {
      if (a.role === 'speak' && a.nod === '1') speakerNodded = true
      if (a.blink === '1') sawBlink = true
    }
    if (state[1].role === 'listen' && state[1].nod === '1') sawRightNod = true
    if (state[0].role === 'listen' && state[0].nod === '1') sawLeftNod = true
    if (!sawTurnSwitch && state[0].frame.includes('dialogue.png#') && state[1].role === 'speak') {
      sawTurnSwitch = true
      console.log('turn', state)
      await checkClear()
      await page.waitForTimeout(210)
      await page.screenshot({ path: '.artifacts/mobile/d12-talk-turn.png' })
    }
    if (state[0].action === '') break
    await page.waitForTimeout(90)
  }
  assert.ok(shy && joined && clasp, JSON.stringify({shy,joined,clasp}))
  assert.equal(speakerNodded, false, 'speaker should never nod')
  assert.ok(sawRightNod, 'right listener should nod during turn 0/2')
  assert.ok(sawTurnSwitch, 'conversation should switch to the other speaker')
  assert.ok(sawLeftNod, 'left listener should nod during turn 1')
  assert.ok(sawBlink, 'at least one brief blink should occur during talk')

  // Wait for conversation end and confirm clean return to neutral state.
  await page.waitForFunction(() =>
    [...document.querySelectorAll('.characters button')].every((b) => !b.dataset.action && !b.dataset.gaze),
  )
  const atEnd = await readActors(page)
  await page.locator('.camp-world-hints').waitFor({ state: 'visible' })
  console.log('end', atEnd)
  for (const a of atEnd) {
    assert.equal(a.gaze, '')
    assert.equal(a.role, '')
    assert.equal(a.nod, '')
    assert.equal(a.blink, '')
  }
  await page.screenshot({ path: '.artifacts/mobile/d12-talk-end.png' })

  // Interrupt an active conversation directly into walking and verify D8 stroll works cleanly.
  await openTalk(page)
  await page.waitForSelector('.characters button[data-action="talk"][data-gaze="right"]', { state: 'attached' })
  if (!(await page.locator('[data-pilot="1"]').count())) {
    await click('전체 메뉴')
    await click('직접 이동')
  }
  await page.keyboard.down('ArrowDown')
  try {
    await page.waitForSelector('[data-pilot="1"][data-motion="walk"]', { state: 'attached' })
    await page.waitForTimeout(280)
    const walking = await readActors(page)
    console.log('walk', walking)
    for (const a of walking) {
      assert.equal(a.action, '')
      assert.equal(a.gaze, '')
      assert.equal(a.role, '')
      assert.equal(a.nod, '')
      assert.equal(a.blink, '')
    }
    await page.screenshot({ path: '.artifacts/mobile/d12-walk.png' })
  } finally {
    await page.keyboard.up('ArrowDown')
  }
  await page.close()

  // 2. Reduced motion: keep gentle gaze facing each other, never nod or blink.
  const quiet = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  quiet.on('pageerror', (e) => errors.push(e.message))
  quiet.setDefaultTimeout(18000)
  await quiet.emulateMedia({ reducedMotion: 'reduce' })
  const clickQuiet = (name) => quiet.getByRole('button', { name, exact: true }).click()
  await quiet.goto(server.resolvedUrls.local[0])
  await clickQuiet('여행 떠나기')
  await clickQuiet('한강')
  await quiet.waitForSelector('main.stage1')
  await quiet.waitForSelector('[data-renderer=paper]')
  await quiet.waitForTimeout(500)
  await openTalk(quiet)
  await quiet.waitForSelector('.characters button[data-action="talk"][data-gaze="right"]', { state: 'attached' })
  await quiet.screenshot({ path: '.artifacts/mobile/d12-reduced.png' })
  for (let i = 0; i < 25; i++) {
    const state = await readActors(quiet)
    for (const a of state) {
      assert.equal(a.nod, '', 'reduced motion must not nod')
      assert.equal(a.blink, '', 'reduced motion must not blink')
    }
    await quiet.waitForTimeout(160)
  }
  await quiet.close()

  // Independent paintings use their own eye landmarks, including a mirrored listener.
  const other = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  other.on('pageerror', (e) => errors.push(e.message))
  other.setDefaultTimeout(18000)
  await other.addInitScript(() => localStorage.setItem('our-trip-cast-v1', '["rabbit","cat"]'))
  await other.goto(server.resolvedUrls.local[0])
  for (const name of ['여행 떠나기', '한강'])
    await other.getByRole('button', { name, exact: true }).click()
  await other.waitForSelector('main.stage1 [data-species="cat"][data-renderer="paper"]', { state: 'attached' })
  await other.waitForTimeout(1000)
  await openTalk(other)
  for (const [speaker, width, height] of [['rabbit', 390, 844], ['cat', 1440, 900]]) {
    await other.setViewportSize({ width, height })
    await other.locator('[data-species="' + speaker + '"][data-talk-role="speak"]').waitFor({state:'attached'})
    await other.waitForTimeout(320)
    const duo = await readActors(other)
    assert.deepEqual(duo.map(a => a.gaze), ['right', 'left'])
    assert.ok(duo[0].frame.includes('#rabbit-dialogue-') && duo[1].frame.includes('#cat-dialogue-'))
    await other.screenshot({ path: '.artifacts/mobile/d12-duo-' + width + '.png' })
  }
  await other.close()

  assert.deepEqual(errors, [])
  console.log('Passed D12 Han River verification')
} finally {
  await browser.close()
  server.httpServer.close()
}
