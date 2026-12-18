import { chromium } from 'playwright-core'
import { spawn, execFileSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import assert from 'node:assert/strict'
import { once } from 'node:events'
const dir = await mkdtemp(join(tmpdir(), 'diary-online-'))
await mkdir('.artifacts', { recursive: true })
const url = 'http://127.0.0.1:4328/'
async function start(dataDir = dir) {
  const app = spawn(process.execPath, ['--experimental-strip-types', 'server/start.ts'], {
    env: { ...process.env, DATA_DIR: dataDir, PORT: '4328', HOST: '127.0.0.1', PUBLIC_ORIGIN: '' },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await Promise.race([
    once(app.stdout, 'data'),
    once(app, 'exit').then(() => {
      throw Error('server exited')
    }),
  ])
  return app
}
let app = await start()
const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
})
const pages = [],
  errors = [],
  frames = []
const click = (p, name) => p.getByRole('button', { name, exact: true }).click()
const shot = (p, name) => p.screenshot({ path: '.artifacts/online-' + name + '.png' })
async function fresh(width = 390) {
  const p = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: true })
  pages.push(p)
  p.setDefaultTimeout(16000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('websocket', (ws) => ws.on('framereceived', (e) => frames.push(JSON.parse(e.payload).type)))
  await p.goto(url + '#travel')
  await click(p, '전체 메뉴')
  await click(p, '커플 공간')
  return p
}
const pass = 'test-password-123456'
async function account(p, name, mode = '회원가입', recovery = '') {
  if (mode === '복구') {
    await click(p, '로그인')
    await click(p, '복구 키로 비밀번호 찾기')
    await p.getByLabel('복구 키', { exact: true }).fill(recovery)
  } else await click(p, mode)
  await p.getByLabel('아이디', { exact: true }).fill(name)
  await p.locator('input[type=password]').fill(mode === '복구' ? pass + '2' : pass)
  await click(
    p,
    mode === '회원가입' ? '계정 만들기' : mode === '복구' ? '비밀번호 재설정' : '로그인하고 이어가기',
  )
  let key
  if (mode !== '로그인') {
    key = await p.locator('.recovery-card code').innerText()
    await click(p, '보관하고 계속하기')
  }
  await p.locator('.online-head strong', { hasText: name }).waitFor()
  return key
}
try {
  const a = await fresh()
  await click(a, '둘만의 방 만들기')
  const code = await a.locator('.invite code').innerText()
  const original = await a.evaluate(() => localStorage.getItem('our-trip-pair'))
  const recovery = await account(a, 'peach01')
  assert.equal(await a.locator('.invite code').innerText(), code)
  await a.getByText('실시간 연결됨').waitFor()
  const b = await fresh(360)
  await shot(b, 'login')
  await account(b, 'mint02')
  await b.getByLabel('초대 코드').fill(code)
  await click(b, '참여')
  await b.getByText('실시간 연결됨').waitFor()
  await a.getByText('지금 둘 다 접속 중이에요.').waitFor()
  await shot(a, 'connected')
  await click(a, '내 달력')
  await a.getByLabel('기록 내용').fill('나의 오래된 추억')
  await click(a, '내 달력에 저장')
  a.once('dialog', (d) => d.accept())
  await click(a, '우리 달력에 공유')
  await a.getByText('우리 달력에 공유했어요', { exact: true }).waitFor()
  await a.getByText('나의 오래된 추억', { exact: true }).waitFor()
  await click(a, '커플 공간')
  const connections = frames.filter(f=>f==='ready').length
  for (const p of [a, b]) {
    await click(p, '함께 산책하기')
    await p.waitForSelector('.characters .mine')
  }
  const actor = b.locator('.characters button').first()
  await b.waitForTimeout(3600)
  const before = await actor.boundingBox()
  await a.keyboard.press('ArrowLeft')
  await b.waitForFunction(
    (x) => document.querySelector('.characters button').getBoundingClientRect().x < x - 3,
    before.x,
  )
  assert.ok(frames.includes('position'))
  assert.equal(frames.filter(f=>f==='ready').length, connections, '산책 진입 시 기존 연결 유지')
  await click(a, '둘이 한 컷')
  await a.getByText('우리 달력에 사진을 남겼어요!').waitFor()
  await click(a, '다이어리')
  await click(a, '우리 달력')
  await a.getByLabel('기록 내용').fill('첫 번째 여행')
  await click(a, '함께 기록하기')
  await a.getByText('첫 번째 여행', { exact: true }).waitFor()
  await click(b, '다이어리')
  await click(b, '우리 달력')
  await b.getByText('첫 번째 여행', { exact: true }).waitFor()
  await b.getByText('나의 오래된 추억', { exact: true }).waitFor()
  const photo = b.locator('.entries img').first()
  await photo.evaluate((im) => im.decode())
  const photoURL = await photo.getAttribute('src')
  assert.ok(photoURL.startsWith('/api/photo/'))
  assert.equal((await fetch(url.slice(0, -1) + photoURL)).status, 404)
  const guest = await fetch(url + 'api/pair', {
    method: 'POST',
    headers: { origin: url.slice(0, -1), 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: original, action: 'sync' }),
  })
  assert.equal(guest.status, 400)
  await shot(b, 'diary')
  const file = execFileSync(process.execPath, ['server/backup.mjs'], {
    encoding: 'utf8',
    env: { ...process.env, DATA_DIR: dir },
    windowsHide: true,
  }).trim()
  const snapshot = new DatabaseSync(file, { readOnly: true })
  assert.equal(snapshot.prepare('SELECT count(*) AS n FROM sessions').get().n, 0)
  assert.equal(snapshot.prepare("SELECT count(*) AS n FROM entries WHERE kind='사진'").get().n, 1)
  snapshot.close()
  console.log('legacy claim, two accounts, WebSocket motion, diary, private photo passed')
  const exit = once(app, 'exit')
  app.kill()
  await exit
  const ready = frames.filter((f) => f === 'ready').length
  app = await start()
  for (let i = 0; i < 60 && frames.filter((f) => f === 'ready').length < ready + 2; i++)
    await b.waitForTimeout(250)
  assert.ok(frames.filter((f) => f === 'ready').length >= ready + 2)
  await b.getByText('첫 번째 여행', { exact: true }).waitFor()
  const c = await fresh(375)
  await account(c, 'peach01', '로그인')
  await c.getByText('실시간 연결됨').waitFor()
  await click(c, '우리 달력')
  await c.getByText('첫 번째 여행', { exact: true }).waitFor()
  await c
    .locator('.entries img')
    .first()
    .evaluate((im) => im.decode())
  await click(c, '커플 공간')
  c.once('dialog', (d) => d.accept())
  await click(c, '로그아웃')
  await c.getByRole('button', { name: '로그인', exact: true }).waitFor()
  await account(c, 'peach01', '복구', recovery)
  await c.getByText('실시간 연결됨').waitFor()
  await c.locator('.leave-room summary').click()
  await c.getByLabel('현재 비밀번호').fill(pass + '2')
  c.once('dialog', (d) => d.accept())
  await click(c, '연결 해제')
  await click(c, '전체 메뉴')
  await click(c, '커플 공간')
  await c.getByRole('button', { name: '회원가입', exact: true }).waitFor()
  await Promise.all([a.close(), b.close(), c.close()])
  const stopped = once(app, 'exit')
  app.kill()
  await stopped
  app = await start(dirname(file))
  const restored = await fresh()
  await account(restored, 'peach01', '로그인')
  await click(restored, '우리 달력')
  await restored.getByText('첫 번째 여행', { exact: true }).waitFor()
  await restored
    .locator('.entries img')
    .first()
    .evaluate((im) => im.decode())
  await restored.goto(url)
  await click(restored,'집 꾸미기')
  await click(restored,'둘만의 집으로')
  await restored.locator('.space-name').filter({hasText:'둘만의 집'}).waitFor()
  await click(restored,'집 꾸미기')
  await click(restored,'사진 액자 · 기념품 선반')
  await click(restored,'오른쪽 액자')
  await restored.locator('.exhibit-album button').first().click()
  await restored.waitForSelector('canvas[data-frame1=ready]')
  await click(restored,'접기')
  await restored.waitForTimeout(700)
  await shot(restored,'framed')
  assert.deepEqual(errors, [])
  console.log('database restart, cross-device login, logout and recovery passed')
} finally {
  await browser.close()
  if (app.exitCode === null) {
    const exit = once(app, 'exit')
    app.kill()
    await exit
  }
  await rm(dir, { recursive: true, force: true })
}
