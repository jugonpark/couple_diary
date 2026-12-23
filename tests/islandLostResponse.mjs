import { chromium } from 'playwright-core'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { betaKey, invites } from './betaFixtures.mjs'

const root = await mkdtemp(join(tmpdir(), 'island-3b-lost-'))
const port = 4398
const origin = `http://127.0.0.1:${port}`
const userA = 'lostresp_a'
const userB = 'lostresp_b'
const env = {
  ...process.env,
  HOST: '127.0.0.1',
  PORT: String(port),
  DATA_DIR: root,
  PUBLIC_ORIGIN: '',
  DIARY_BETA_INVITES: invites(userA, userB),
}
delete env.DIARY_PG_CONFIG
delete env.DIARY_LOCAL_TLS_DIR

let browser, app
const errors = []

async function start() {
  app = spawn(process.execPath, ['--experimental-strip-types', 'server/start.ts'], {
    env,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await Promise.race([
    once(app.stdout, 'data'),
    once(app, 'exit').then(() => {
      throw Error('server start failed')
    }),
  ])
}
async function stop() {
  if (app && app.exitCode === null && !app.signalCode) {
    const exit = once(app, 'exit')
    app.kill()
    await exit
  }
}

function seedStars(scope, owner, amount) {
  const db = new DatabaseSync(join(root, 'pair.sqlite'))
  try {
    db.prepare(
      'INSERT INTO star_wallets(scope,owner,balance,data) VALUES(?,?,?,?) ON CONFLICT(scope,owner) DO UPDATE SET balance=star_wallets.balance+excluded.balance, revision=star_wallets.revision+1',
    ).run(scope, owner, amount, '{}')
  } finally {
    db.close()
  }
}

async function openMobileYardSheet(page) {
  await page.locator('.house-view').waitFor()
  const isOutside = await page.locator('.house-view[data-outside="true"]').count()
  if (!isOutside) {
    await page.getByRole('button', { name: /마당으로|외출/ }).first().click()
    await page.locator('.house-view[data-outside="true"]').waitFor()
  }
  await page.getByRole('button', { name: '마당 꾸미기' }).click()
  const sheet = page.locator('.space-sheet')
  await sheet.waitFor()
  return sheet
}

try {
  await start()
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })

  const ctxA = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const pageA = await ctxA.newPage()
  pageA.setDefaultTimeout(16000)
  pageA.on('pageerror', (e) => errors.push('A:' + e.message))

  const regA = await pageA.request.post(origin + '/api/account', {
    headers: { origin },
    data: { action: 'register', name: userA, password: 'lost-resp-2026!', betaKey: betaKey(userA) },
  })
  assert.equal(regA.status(), 200)
  const { user: aInfo } = await regA.json()
  assert.equal(
    (
      await pageA.request.post(origin + '/api/space', {
        headers: { origin },
        data: { action: 'readStars', userId: aInfo.id },
      })
    ).status(),
    200,
  )
  seedStars('account', aInfo.id, 120)

  // Track requestIds & inject one-shot response-loss after server commit
  let dropNextAction = null
  const seenReqIds = []
  await pageA.route('**/api/space', async (route) => {
    const body = route.request().postDataJSON()
    if (body?.action === 'buyYardProp' || body?.action === 'expandIsland') {
      seenReqIds.push({ endpoint: 'space', action: body.action, item: body.item, targetTier: body.targetTier, requestId: body.requestId })
    }
    if (dropNextAction && body?.action === dropNextAction) {
      dropNextAction = null
      const upstream = await route.fetch()
      assert.equal(upstream.status(), 200)
      await route.abort('failed')
      return
    }
    await route.continue()
  })

  await pageA.route('**/api/pair', async (route) => {
    const body = route.request().postDataJSON()
    if (body?.action === 'buyYardProp' || body?.action === 'expandIsland') {
      seenReqIds.push({ endpoint: 'pair', action: body.action, item: body.item, targetTier: body.targetTier, requestId: body.requestId })
    }
    if (dropNextAction && body?.action === dropNextAction) {
      dropNextAction = null
      const upstream = await route.fetch()
      assert.equal(upstream.status(), 200)
      await route.abort('failed')
      return
    }
    await route.continue()
  })

  // === Scenario 0: When writePendingYard() fails (storage quota/blocked), NO buy or expand request is sent ===
  await pageA.goto(origin + '/')
  let sheet = await openMobileYardSheet(pageA)
  await sheet.getByRole('tab', { name: /자유 배치/ }).click()
  await sheet.locator('.yard-balance').getByText('별 조각 120').waitFor()

  await pageA.evaluate(() => {
    const orig = Storage.prototype.setItem
    window.__origSetItem = orig
    Storage.prototype.setItem = function (k, v) {
      if (typeof k === 'string' && k.startsWith('trip-pending-yard-v1:')) {
        throw new DOMException('QuotaExceededError', 'QuotaExceededError')
      }
      return orig.call(this, k, v)
    }
  })
  await sheet.getByRole('button', { name: /원목 정원 벤치 구매 · 별 조각 15개/ }).click()
  await sheet.getByRole('status').filter({ hasText: '구매 요청을 보내지 않았어요' }).waitFor()
  await sheet.getByRole('button', { name: /2단계 확장 \(확장 마당\) · 별 조각 60개/ }).click()
  await sheet.getByRole('status').filter({ hasText: '섬 확장 요청을 보내지 않았어요' }).waitFor()
  assert.equal(seenReqIds.length, 0)
  await pageA.evaluate(() => {
    Storage.prototype.setItem = window.__origSetItem
    delete window.__origSetItem
  })

  // === Scenario 1: Personal buyYardProp lost response -> immediate retry (same requestId, 120 -> 105, 1 item) ===

  dropNextAction = 'buyYardProp'
  await sheet.getByRole('button', { name: /원목 정원 벤치 구매 · 별 조각 15개/ }).click()
  await sheet.locator('.yard-pending').waitFor()

  // Tapping the same buy button (now labeled '원목 정원 벤치 구매 결과 다시 확인') reuses the SAME requestId!
  await sheet.getByRole('button', { name: /원목 정원 벤치 구매 결과 다시 확인/ }).click()
  await sheet.locator('.yard-pending').waitFor({ state: 'hidden' })
  await sheet.locator('.yard-balance').getByText('별 조각 105').waitFor()
  await sheet.getByText('보관 중인 마당 소품 (1)').waitFor()

  const benchCalls = seenReqIds.filter((r) => r.endpoint === 'space' && r.item === 'woodenBench')
  assert.equal(benchCalls.length, 2)
  assert.equal(benchCalls[0].requestId, benchCalls[1].requestId)

  const layoutAfterBench = await (
    await pageA.request.post(origin + '/api/space', {
      headers: { origin },
      data: { action: 'readLayouts', userId: aInfo.id },
    })
  ).json()
  assert.equal(layoutAfterBench.yard.value.yardInventory.length, 1)
  const firstBenchId = layoutAfterBench.yard.value.yardInventory[0].id

  // === Scenario 2: Personal buyYardProp lost response -> PAGE REFRESH -> retry (105 -> 90, still 1 lantern) ===
  await sheet.locator('[aria-label="마당 소품 상점"]').getByRole('button', { name: /따뜻한 정원등/ }).click()
  dropNextAction = 'buyYardProp'
  await sheet.getByRole('button', { name: /따뜻한 정원등 구매 · 별 조각 15개/ }).click()
  await sheet.locator('.yard-pending').waitFor()

  await pageA.reload()
  sheet = await openMobileYardSheet(pageA)
  // Auto-opens to 자유 배치 with persisted recovery banner!
  await sheet.locator('.yard-pending').waitFor()
  await sheet.locator('.yard-pending').getByRole('button', { name: '결과 다시 확인' }).click()
  await sheet.locator('.yard-pending').waitFor({ state: 'hidden' })
  await sheet.locator('.yard-balance').getByText('별 조각 90').waitFor()
  await sheet.getByText('보관 중인 마당 소품 (2)').waitFor()

  const lanternCalls = seenReqIds.filter((r) => r.endpoint === 'space' && r.item === 'stoneLantern')
  assert.equal(lanternCalls.length, 2)
  assert.equal(lanternCalls[0].requestId, lanternCalls[1].requestId)

  // === Scenario 3: Intentional repeat purchase of woodenBench works with a NEW requestId (90 -> 75, 3 items) ===
  await sheet.locator('[aria-label="마당 소품 상점"]').getByRole('button', { name: /원목 정원 벤치/ }).click()
  await sheet.getByRole('button', { name: /원목 정원 벤치 구매 · 별 조각 15개/ }).click()
  await sheet.locator('.yard-balance').getByText('별 조각 75').waitFor()
  await sheet.getByText('보관 중인 마당 소품 (3)').waitFor()
  const benchCallsAfterRepeat = seenReqIds.filter((r) => r.endpoint === 'space' && r.item === 'woodenBench')
  assert.equal(benchCallsAfterRepeat.length, 3)
  assert.notEqual(benchCallsAfterRepeat[2].requestId, benchCallsAfterRepeat[0].requestId)

  // === Scenario 4: Personal expandIsland 1->2 lost response -> PAGE REFRESH -> retry (does NOT charge Tier 3!) ===
  // Seed +120 so balance is 195 (enough for both 60 and 120 if Tier 3 were ever mistakenly charged)
  seedStars('account', aInfo.id, 120)
  await pageA.reload()
  sheet = await openMobileYardSheet(pageA)
  await sheet.getByRole('tab', { name: /자유 배치/ }).click()
  await sheet.getByRole('tab', { name: /상점 · 확장/ }).click()
  await sheet.locator('.yard-balance').getByText('별 조각 195').waitFor()

  dropNextAction = 'expandIsland'
  await sheet.getByRole('button', { name: /2단계 확장 \(확장 마당\) · 별 조각 60개/ }).click()
  await sheet.locator('.yard-pending').waitFor()

  await pageA.reload()
  sheet = await openMobileYardSheet(pageA)
  await sheet.locator('.yard-pending').waitFor()
  await sheet.locator('.yard-pending').getByRole('button', { name: '결과 다시 확인' }).click()
  await sheet.locator('.yard-pending').waitFor({ state: 'hidden' })
  await sheet.getByText('개인 마당 · 2단계 확장 마당 (0/12)').waitFor()
  await sheet.locator('.yard-balance').getByText('별 조각 135').waitFor()

  const expCalls = seenReqIds.filter((r) => r.endpoint === 'space' && r.action === 'expandIsland')
  assert.equal(expCalls.length, 2)
  assert.equal(expCalls[0].requestId, expCalls[1].requestId)
  assert.equal(expCalls[0].targetTier, 2)
  assert.equal(expCalls[1].targetTier, 2)

  // Verify original bench ID is still intact
  const layoutFinalPersonal = await (
    await pageA.request.post(origin + '/api/space', {
      headers: { origin },
      data: { action: 'readLayouts', userId: aInfo.id },
    })
  ).json()
  assert.equal(layoutFinalPersonal.islandTier, 2)
  assert.equal(layoutFinalPersonal.yard.value.yardInventory.some((i) => i.id === firstBenchId), true)
  assert.equal(layoutFinalPersonal.yard.value.yardInventory.length, 3)

  // === Scenario 5: Shared 핑크별 buyYardProp & expandIsland lost response + refresh retry ===
  const created = await pageA.request.post(origin + '/api/pair', {
    headers: { origin },
    data: { userId: aInfo.id, action: 'create', role: 0 },
  })
  assert.equal(created.status(), 200)
  const { room } = await created.json()
  const invite = (
    await (
      await pageA.request.post(origin + '/api/pair', {
        headers: { origin },
        data: { userId: aInfo.id, room, action: 'sync' },
      })
    ).json()
  ).invite

  const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const pageB = await ctxB.newPage()
  pageB.setDefaultTimeout(16000)
  pageB.on('pageerror', (e) => errors.push('B:' + e.message))
  const regB = await pageB.request.post(origin + '/api/account', {
    headers: { origin },
    data: { action: 'register', name: userB, password: 'lost-resp-2026!', betaKey: betaKey(userB) },
  })
  assert.equal(regB.status(), 200)
  const { user: bInfo } = await regB.json()
  assert.equal(
    (
      await pageB.request.post(origin + '/api/pair', {
        headers: { origin },
        data: { userId: bInfo.id, action: 'join', code: invite },
      })
    ).status(),
    200,
  )

  // Seed 220 shared 핑크별 (enough for 20 + 60 + 120 if double-charged!)
  seedStars('room', room, 220)

  // Open 커플 집 on mobile A
  await pageA.goto(origin + '/')
  await pageA.locator('.house-view').waitFor()
  await pageA.getByRole('button', { name: '메뉴' }).click()
  await pageA.getByRole('button', { name: '커플 집' }).first().click()
  sheet = await openMobileYardSheet(pageA)
  await sheet.getByRole('tab', { name: /자유 배치/ }).click()
  await sheet.getByText('우리 마당 · 1단계 기본 정원 (0/6)').waitFor()
  await sheet.locator('.yard-balance').getByText('핑크별 220').waitFor()

  // Shared buyYardProp lost response -> refresh -> retry (220 -> 200, 1 item)
  await sheet.locator('[aria-label="마당 소품 상점"]').getByRole('button', { name: /작은 꽃 화단/ }).click()
  dropNextAction = 'buyYardProp'
  await sheet.getByRole('button', { name: /작은 꽃 화단 구매 · 핑크별 20개/ }).click()
  await sheet.locator('.yard-pending').waitFor()

  await pageA.reload()
  await pageA.locator('.house-view').waitFor()
  await pageA.getByRole('button', { name: '메뉴' }).click()
  await pageA.getByRole('button', { name: '커플 집' }).first().click()
  sheet = await openMobileYardSheet(pageA)
  await sheet.locator('.yard-pending').waitFor()
  await sheet.locator('.yard-pending').getByRole('button', { name: '결과 다시 확인' }).click()
  await sheet.locator('.yard-pending').waitFor({ state: 'hidden' })
  await sheet.locator('.yard-balance').getByText('핑크별 200').waitFor()
  await sheet.getByText('보관 중인 마당 소품 (1)').waitFor()

  const sharedBuyCalls = seenReqIds.filter((r) => r.endpoint === 'pair' && r.action === 'buyYardProp')
  assert.equal(sharedBuyCalls.length, 2)
  assert.equal(sharedBuyCalls[0].requestId, sharedBuyCalls[1].requestId)

  // Shared expandIsland 1->2 lost response -> retry (200 -> 140, Tier 2, NOT Tier 3!)
  dropNextAction = 'expandIsland'
  await sheet.getByRole('button', { name: /2단계 확장 \(확장 마당\) · 핑크별 60개/ }).click()
  await sheet.locator('.yard-pending').waitFor()
  await sheet.locator('.yard-pending').getByRole('button', { name: '결과 다시 확인' }).click()
  await sheet.locator('.yard-pending').waitFor({ state: 'hidden' })
  await sheet.getByText('우리 마당 · 2단계 확장 마당 (0/12)').waitFor()
  await sheet.locator('.yard-balance').getByText('핑크별 140').waitFor()

  const sharedExpCalls = seenReqIds.filter((r) => r.endpoint === 'pair' && r.action === 'expandIsland')
  assert.equal(sharedExpCalls.length, 2)
  assert.equal(sharedExpCalls[0].requestId, sharedExpCalls[1].requestId)
  assert.equal(sharedExpCalls[0].targetTier, 2)
  assert.equal(sharedExpCalls[1].targetTier, 2)

  // Account isolation check: Account B's context has NO pending banner from Account A
  await pageB.goto(origin + '/')
  await pageB.locator('.house-view').waitFor()
  await pageB.getByRole('button', { name: '메뉴' }).click()
  await pageB.getByRole('button', { name: '커플 집' }).first().click()
  const sheetB = await openMobileYardSheet(pageB)
  await sheetB.getByRole('tab', { name: /자유 배치/ }).click()
  assert.equal(await sheetB.locator('.yard-pending').count(), 0)
  await sheetB.getByText('우리 마당 · 2단계 확장 마당 (0/12)').waitFor()
  await sheetB.locator('.yard-balance').getByText('핑크별 140').waitFor()

  assert.deepEqual(errors, [])
  console.log('3B lost-response & refresh-retry E2E (personal 별 조각 + shared 핑크별 + expand 1->2) passed')
  await ctxB.close()
  await ctxA.close()
} finally {
  await browser?.close()
  await stop()
  await rm(root, { recursive: true, force: true })
}
