import { chromium } from 'playwright-core'
import { betaKey, invites } from './betaFixtures.mjs'
import { loseReply } from './lostResponse.mjs'
import { spawn, execFileSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { mkdtemp, mkdir, rm, rename } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import assert from 'node:assert/strict'
import { once } from 'node:events'
const dir = await mkdtemp(join(tmpdir(), 'diary-online-'))
delete process.env.DIARY_PG_CONFIG
const postgres = process.env.DIARY_TEST_OWNER
  ? await (await import('./postgresOnline.mjs')).postgresOnline(dir)
  : null
await mkdir('.artifacts', { recursive: true })
const url = 'http://127.0.0.1:4328/'
async function start(dataDir = dir) {
  const app = spawn(process.execPath, ['--experimental-strip-types', 'server/start.ts'], {
    env: { ...process.env, DATA_DIR: dataDir, PORT: '4328', HOST: '127.0.0.1', PUBLIC_ORIGIN: '', DIARY_BETA_INVITES:invites('peach01','mint02','visitor03') },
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
  if (mode === '회원가입') await p.getByLabel('베타 초대키').fill(betaKey(name))
  await p.locator('input[type=password]').last().fill(mode === '복구' ? pass + '2' : pass)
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
  const privateRetry = await loseReply(a,data=>data.action==='createPrivate',1,false,'**/api/space')
  await a.getByLabel('기록 내용').fill('나의 오래된 추억')
  await click(a, '내 달력에 저장')
  await a.locator('.entries').getByText('나의 오래된 추억',{exact:true}).waitFor()
  await privateRetry()
  const otherDevice = await fresh(390)
  await account(otherDevice,'peach01','로그인')
  await click(otherDevice,'내 달력')
  await otherDevice.locator('.entries').getByText('나의 오래된 추억',{exact:true}).waitFor()
  await otherDevice.close()
  assert.equal(await b.evaluate(()=>Object.values(localStorage).some(s=>s.includes('나의 오래된 추억'))),false)
  a.once('dialog', (d) => d.accept())
  const checkCopy = await loseReply(a,data=>data.action==='copyEntry',1,true)
  await click(a, '우리 달력에 공유')
  await a.getByText('우리 달력에 공유했어요', { exact: true }).waitFor()
  await checkCopy()
  await a.getByText('나의 오래된 추억', { exact: true }).waitFor()
  const originalNote=a.locator('.entries article').filter({hasText:'나의 오래된 추억'})
  await originalNote.getByLabel('기록 수정').click()
  await a.getByLabel('기록 내용').fill('기기에만 남는 수정')
  await click(a,'수정 완료')
  const changed=a.locator('.entries article').filter({hasText:'기기에만 남는 수정'})
  a.once('dialog',d=>d.accept())
  await changed.getByLabel('기록 삭제').click()
  await changed.waitFor({state:'detached'})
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
  const checkPhoto = await loseReply(a, data=>data.action==='write' && data.entry.kind==='사진')
  await click(a, '둘이 한 컷')
  await a.getByText('우리 달력에 사진을 남겼어요!').waitFor()
  await checkPhoto()
  await click(a, '다이어리')
  await click(a, '우리 달력')
  await a.getByLabel('기록 내용').fill('첫 번째 여행')
  const checkJournal = await loseReply(a, data=>data.action==='write' && data.entry.kind==='일기',2)
  await click(a, '함께 기록하기')
  await a.getByRole('button',{name:'다시 확인하기'}).waitFor()
  assert.equal(await a.getByLabel('기록 내용').inputValue(),'첫 번째 여행')
  await shot(a,'confirm-save')
  await click(a,'다시 확인하기')
  await a.waitForFunction(()=>document.querySelector('textarea[aria-label="기록 내용"]')?.value==='')
  await a.locator('.entries').getByText('첫 번째 여행', { exact: true }).waitFor()
  await checkJournal()
  await click(b, '다이어리')
  await click(b, '우리 달력')
  await b.getByText('첫 번째 여행', { exact: true }).waitFor()
  await b.getByText('나의 오래된 추억', { exact: true }).waitFor()
  assert.equal(await b.getByText('기기에만 남는 수정',{exact:true}).count(),0)
  const photo = b.locator('.entries img').first()
  await photo.evaluate((im) => im.decode())
  const photoURL = await photo.getAttribute('src')
  assert.ok(photoURL.startsWith('/api/photo/'))
  const originalBytes = await photo.evaluate(async im => (await (await fetch(im.src)).blob()).size)
  assert.ok(originalBytes > 0 && originalBytes <= 179982)
  console.log('shared WebP bytes',originalBytes)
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
  if (postgres) await postgres.restore(file)
  else {
    const snapshot = new DatabaseSync(file, { readOnly: true })
    assert.equal(snapshot.prepare('SELECT count(*) AS n FROM sessions').get().n, 0)
    assert.equal(snapshot.prepare("SELECT count(*) AS n FROM entries WHERE kind='사진'").get().n, 1)
    snapshot.close()
  }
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
  const editFirst = page => page.locator('article').filter({hasText:'첫 번째 여행'}).getByLabel('기록 수정').click()
  await editFirst(a)
  await a.getByLabel('기록 내용').fill('기기 A 초안')
  await editFirst(c)
  await c.getByLabel('기록 내용').fill('기기 C에서 수정')
  await click(c,'수정 완료')
  await c.locator('.entries').getByText('기기 C에서 수정').waitFor()
  const submitA = a.getByRole('button',{name:'수정 완료', exact:true})
  if (await submitA.isEnabled()) await submitA.evaluate(button=>button.click())
  await a.locator('.save-conflict').getByText('기기 C에서 수정').waitFor()
  assert.equal(await a.getByLabel('기록 내용').inputValue(),'기기 A 초안')
  assert.equal(await submitA.isDisabled(),true)
  await shot(a,'edit-conflict')
  const checkReload = await loseReply(b,data=>data.action==='write' && data.entry.text==='재접속 시험',2)
  await b.getByLabel('기록 내용').fill('재접속 시험')
  await click(b,'함께 기록하기')
  await b.getByRole('button',{name:'다시 확인하기'}).waitFor()
  await b.setViewportSize({width:1280,height:850})
  await b.reload()
  await b.getByRole('button',{name:'다시 확인하기'}).waitFor()
  await shot(b,'retry-desktop')
  // Simulate expiration during recovery. The original session is valid again after reload.
  const expire = async route=>{
    const data=route.request().postDataJSON()
    if(data.action!=='write')return route.fallback()
    await route.fulfill({status:401,json:{error:'로그인이 필요해요.'}})
  }
  await b.route('**/api/pair',expire)
  const navigated=b.waitForEvent('framenavigated',{predicate:frame=>frame===b.mainFrame()})
  await click(b,'다시 확인하기')
  await navigated
  await b.unroute('**/api/pair',expire)
  await b.getByRole('button',{name:'다시 확인하기'}).waitFor()
  await click(b,'다시 확인하기')
  await b.waitForFunction(()=>!Object.keys(sessionStorage).some(k=>k.startsWith('pending-save:')))
  await checkReload()
  await a.locator('.entries').getByText('재접속 시험',{exact:true}).waitFor()
  await click(c, '커플 공간')
  c.once('dialog', (d) => d.accept())
  await click(c, '로그아웃')
  await c.getByRole('button', { name: '로그인', exact: true }).waitFor()
  await account(c, 'peach01', '복구', recovery)
  await c.getByText('실시간 연결됨').waitFor()
  await c.locator('.leave-room summary').click()
  await c.getByLabel('현재 비밀번호').fill(pass + '2')
  c.once('dialog', (d) => d.dismiss())
  await click(c, '연결 해제')
  await c.getByText('실시간 연결됨').waitFor()
  await c.locator('.online-head strong', { hasText: 'peach01' }).waitFor()
  c.once('dialog', (d) => d.accept())
  await click(c, '연결 해제')
  await click(c, '전체 메뉴')
  await click(c, '커플 공간')
  await c.getByRole('button', { name: '회원가입', exact: true }).waitFor()
  await Promise.all([a.close(), b.close(), c.close()])
  const stopped = once(app, 'exit')
  app.kill()
  await stopped
  await rename(join(dir,'uploads'), join(dir,'original-uploads-offline'))
  app = await start(dirname(file))
  const outsider = await browser.newContext()
  const post = async (path,data) => {
    const response=await outsider.request.post(url+'api/'+path,{headers:{origin:url.slice(0,-1)},data})
    return response
  }
  const registration=await post('account',{action:'register',name:'visitor03',password:pass,betaKey:betaKey('visitor03')})
  assert.equal(registration.status(),200)
  const visitor=(await registration.json()).user
  assert.equal((await post('pair',{action:'create',userId:visitor.id,room:null,role:0})).status(),200)
  assert.equal((await outsider.request.get(new URL(photoURL,url).href)).status(),404)
  assert.equal((await post('space',{action:'getEntry',id:photoURL.split('/').pop()})).status(),403)
  await outsider.close()
  const restored = await fresh()
  // WebSocket ready can precede the first room snapshot after sign-in.
  const gate = Promise.withResolvers()
  await restored.route('**/api/pair', async route => {
    await gate.promise
    await route.continue()
  })
  await account(restored, 'peach01', '로그인')
  await restored.getByText('실시간 연결됨').waitFor()
  const calendar = restored.getByRole('button', { name: '우리 달력', exact: true })
  const blocked = await calendar.isDisabled()
  gate.resolve()
  await restored.getByText('우리의 캐릭터', { exact: true }).waitFor()
  assert.ok(blocked, '공유 기록을 받기 전에 달력 클릭이 허용됨')
  await click(restored, '우리 달력')
  await restored.getByText('첫 번째 여행', { exact: true }).waitFor().catch(async error => {
    await shot(restored,'restore-failure')
    throw error
  })
  await restored
    .locator('.entries img')
    .first()
    .evaluate((im) => im.decode())
  const restoredBytes = await restored.locator('.entries img').first().evaluate(async im =>
    (await (await fetch(im.src)).blob()).size)
  assert.equal(restoredBytes,originalBytes)
  console.log('restored photo without original uploads, unrelated room denied')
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
  await postgres?.close()
  await rm(dir, { recursive: true, force: true })
}
