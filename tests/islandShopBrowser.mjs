import { chromium } from 'playwright-core'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { betaKey, invites } from './betaFixtures.mjs'

const root = await mkdtemp(join(tmpdir(), 'island-3b-browser-'))
const port = 4397
const origin = `http://127.0.0.1:${port}`
const userA = 'islandui_a'
const userB = 'islandui_b'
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

try {
  await start()
  await mkdir('.artifacts', { recursive: true })
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })

  // 1. Mobile (390x844): Personal 별 조각 purchase, placement, and island expansion
  const ctxA1 = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const pageA1 = await ctxA1.newPage()
  pageA1.setDefaultTimeout(16000)
  pageA1.on('pageerror', (e) => errors.push('A1:' + e.message))

  const regA = await pageA1.request.post(origin + '/api/account', {
    headers: { origin },
    data: { action: 'register', name: userA, password: 'island-pass-2026!', betaKey: betaKey(userA) },
  })
  assert.equal(regA.status(), 200)
  const { user: aInfo } = await regA.json()
  // Initialize wallet via readStars, then credit 120 personal 별 조각
  const initStars = await pageA1.request.post(origin + '/api/space', {
    headers: { origin },
    data: { action: 'readStars', userId: aInfo.id },
  })
  assert.equal(initStars.status(), 200)
  seedStars('account', aInfo.id, 120)

  await pageA1.goto(origin + '/')
  await pageA1.locator('.house-view').waitFor()
  // Go outside to yard on mobile
  const doorBtn = pageA1.getByRole('button', { name: /마당으로|외출/ }).first()
  await doorBtn.click()
  await pageA1.locator('.house-view[data-outside="true"]').waitFor()

  // Open 마당 꾸미기 sheet
  await pageA1.getByRole('button', { name: '마당 꾸미기' }).click()
  const sheetA1 = pageA1.locator('.space-sheet')
  await sheetA1.waitFor()

  // Verify 3A starter tab works without repurchase
  await sheetA1.getByRole('tab', { name: '기본 소품' }).click()
  await sheetA1.getByRole('button', { name: '우체통' }).waitFor()

  // Switch to 자유 배치 tab
  await sheetA1.getByRole('tab', { name: /자유 배치/ }).click()
  await sheetA1.getByText('개인 마당 · 1단계 기본 정원 (0/6)').waitFor()
  await sheetA1.getByText('별 조각 120').waitFor()

  // Buy 원목 정원 벤치 (15 별 조각) in 상점 · 확장 (default when 0 items)
  await sheetA1.getByRole('button', { name: /원목 정원 벤치 구매 · 별 조각 15개/ }).click()
  await sheetA1.locator('.yard-balance').getByText('별 조각 105').waitFor()
  await sheetA1.getByRole('button', { name: /보관 중인 마당 소품 \(1\)/ }).click()

  // Select stowed prop and place on map (tier 1 grass spot) in 배치 · 보관함
  const invGroup = sheetA1.locator('[aria-label="보관 중인 마당 소품"]')
  await invGroup.getByRole('button', { name: /원목 정원 벤치/ }).click()
  const mapBtn = sheetA1.getByRole('button', { name: '자유 배치 마당 지도' })
  await mapBtn.scrollIntoViewIfNeeded()
  const box = await mapBtn.boundingBox()
  assert.ok(box)
  // Click left-side tier-1 grass: nx ~ 0.30 (x ~ -5.5), nz ~ 0.70 (z ~ 12.5)
  await mapBtn.click({ position: { x: Math.round(box.width * 0.3), y: Math.round(box.height * 0.7) } })
  await sheetA1.getByText('개인 마당 · 1단계 기본 정원 (1/6)').waitFor()

  // Verify selecting placed prop from 배치된 마당 소품 list & rotating it
  const placedList = sheetA1.locator('[aria-label="배치된 마당 소품"]')
  await placedList.getByRole('button', { name: /#1 원목 정원 벤치/ }).click()
  await sheetA1.getByRole('button', { name: '90° 회전' }).click()
  await placedList.getByRole('button', { name: /#1 원목 정원 벤치.*90°/ }).waitFor()
  await pageA1.screenshot({ path: '.artifacts/3c-mobile-place-tab-390.png' })

  // Switch to 상점 · 확장 tab and expand personal island 1 -> 2 (60 별 조각)
  await sheetA1.getByRole('tab', { name: /상점 · 확장/ }).click()
  await sheetA1.getByRole('button', { name: /2단계 확장 \(확장 마당\) · 별 조각 60개/ }).click()
  await sheetA1.getByText('개인 마당 · 2단계 확장 마당 (1/12)').waitFor()
  await sheetA1.locator('.yard-balance').getByText('별 조각 45').waitFor()

  // Tier 2 prop should now be unlocked
  const herbBtn = sheetA1.locator('[aria-label="마당 소품 상점"]').getByRole('button', { name: /허브 텃밭 상자/ })
  assert.equal(await herbBtn.isDisabled(), false)

  // Verify no mobile horizontal overflow
  assert.equal(await pageA1.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
  await pageA1.screenshot({ path: '.artifacts/3c-mobile-shop-tab-390.png' })
  await pageA1.screenshot({ path: '.artifacts/island-3b-mobile-390.png' })
  await ctxA1.close()

  // 2. Desktop (1366x860) Device 2: Cross-device automatic restore of Tier 2, balance 45, and placed prop
  const ctxA2 = await browser.newContext({ viewport: { width: 1366, height: 860 } })
  const pageA2 = await ctxA2.newPage()
  pageA2.setDefaultTimeout(16000)
  pageA2.on('pageerror', (e) => errors.push('A2:' + e.message))

  const loginA2 = await pageA2.request.post(origin + '/api/account', {
    headers: { origin },
    data: { action: 'login', name: userA, password: 'island-pass-2026!' },
  })
  assert.equal(loginA2.status(), 200)

  await pageA2.goto(origin + '/')
  await pageA2.locator('.house-view').waitFor()
  await pageA2.getByRole('button', { name: /마당으로/ }).first().click()
  await pageA2.locator('.house-view[data-outside="true"]').waitFor()
  await pageA2.getByRole('button', { name: '마당 꾸미기' }).click()
  const sheetA2 = pageA2.locator('.space-sheet')
  await sheetA2.waitFor()
  await sheetA2.getByRole('tab', { name: /자유 배치/ }).click()
  await sheetA2.getByText('개인 마당 · 2단계 확장 마당 (1/12)').waitFor()
  await sheetA2.getByText('별 조각 45').waitFor()
  await pageA2.screenshot({ path: '.artifacts/island-3b-desktop-1366.png' })

  // 3. Shared Couple Space (핑크별): Pair A + B, buy shared prop & expand shared island on Desktop
  const created = await pageA2.request.post(origin + '/api/pair', {
    headers: { origin },
    data: { userId: aInfo.id, action: 'create', role: 0 },
  })
  assert.equal(created.status(), 200)
  const { room } = await created.json()
  const synced = await pageA2.request.post(origin + '/api/pair', {
    headers: { origin },
    data: { userId: aInfo.id, room, action: 'sync' },
  })
  const { invite } = await synced.json()

  const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const pageB = await ctxB.newPage()
  pageB.setDefaultTimeout(16000)
  pageB.on('pageerror', (e) => errors.push('B:' + e.message))
  const regB = await pageB.request.post(origin + '/api/account', {
    headers: { origin },
    data: { action: 'register', name: userB, password: 'island-pass-2026!', betaKey: betaKey(userB) },
  })
  assert.equal(regB.status(), 200)
  const { user: bInfo } = await regB.json()
  const joined = await pageB.request.post(origin + '/api/pair', {
    headers: { origin },
    data: { userId: bInfo.id, action: 'join', code: invite },
  })
  assert.equal(joined.status(), 200)

  // Seed 100 shared 핑크별 on the room
  seedStars('room', room, 100)

  // Open 커플 집 on Desktop (A2) after reload to pick up room link
  await pageA2.goto(origin + '/')
  await pageA2.locator('.house-view').waitFor()
  await pageA2.getByRole('button', { name: /전체 메뉴|메뉴/ }).first().click()
  await pageA2.getByRole('button', { name: '커플 집' }).first().click()
  await pageA2.getByRole('button', { name: /마당으로/ }).first().click()
  await pageA2.locator('.house-view[data-outside="true"]').waitFor()
  await pageA2.getByRole('button', { name: '마당 꾸미기' }).click()
  const sharedSheet = pageA2.locator('.space-sheet')
  await sharedSheet.waitFor()
  await sharedSheet.getByRole('tab', { name: /자유 배치/ }).click()
  await sharedSheet.getByText('우리 마당 · 1단계 기본 정원 (0/6)').waitFor()
  await sharedSheet.getByText('핑크별 100').waitFor()

  // Buy 작은 꽃 화단 (20 핑크별)
  await sharedSheet.locator('[aria-label="마당 소품 상점"]').getByRole('button', { name: /작은 꽃 화단/ }).click()
  await sharedSheet.getByRole('button', { name: /작은 꽃 화단 구매 · 핑크별 20개/ }).click()
  await sharedSheet.locator('.yard-balance').getByText('핑크별 80').waitFor()
  await sharedSheet.getByRole('button', { name: /보관 중인 마당 소품 \(1\)/ }).click()

  // Place it on shared yard map
  const sharedInv = sharedSheet.locator('[aria-label="보관 중인 마당 소품"]')
  await sharedInv.getByRole('button', { name: /작은 꽃 화단/ }).click()
  const sharedMap = sharedSheet.getByRole('button', { name: '자유 배치 마당 지도' })
  await sharedMap.scrollIntoViewIfNeeded()
  const sbox = await sharedMap.boundingBox()
  assert.ok(sbox)
  await sharedMap.click({ position: { x: Math.round(sbox.width * 0.3), y: Math.round(sbox.height * 0.7) } })
  await sharedSheet.getByText('우리 마당 · 1단계 기본 정원 (1/6)').waitFor()

  // Expand shared island 1 -> 2 (60 핑크별)
  await sharedSheet.getByRole('tab', { name: /상점 · 확장/ }).click()
  await sharedSheet.getByRole('button', { name: /2단계 확장 \(확장 마당\) · 핑크별 60개/ }).click()
  await sharedSheet.getByText('우리 마당 · 2단계 확장 마당 (1/12)').waitFor()
  await sharedSheet.locator('.yard-balance').getByText('핑크별 20').waitFor()

  // Verify A's personal 별 조각 is still 45
  const finalPersonal = await pageA2.request.post(origin + '/api/space', {
    headers: { origin },
    data: { action: 'readStars', userId: aInfo.id },
  })
  assert.equal((await finalPersonal.json()).stars, 45)

  assert.deepEqual(errors, [])
  console.log('3B mobile purchase/placement/expansion, cross-device restore, and shared 핑크별 UI passed')
  await ctxB.close()
  await ctxA2.close()
} finally {
  await browser?.close()
  await stop()
  await rm(root, { recursive: true, force: true })
}
