import { withGuestPostgres } from './guestPostgres.mjs'
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { betaKey, invites } from './betaFixtures.mjs'
import { initial } from '../src/game.ts'
await withGuestPostgres(async ({ dir, client, file }) => {
  const origin = 'http://127.0.0.1:4495',
    name = 'starsone',
    peer = 'starstwo',
    password = 'synth-stars-2026!'
  const env = {
    ...process.env,
    HOST: '127.0.0.1',
    PORT: '4495',
    DATA_DIR: dir,
    PUBLIC_ORIGIN: '',
    DIARY_PG_CONFIG: file,
    DIARY_BETA_INVITES: invites(name, peer),
  }
  delete env.DIARY_LOCAL_TLS_DIR
  const errors = []
  let browser
  const app = spawn(process.execPath, ['server/start.ts'], {
    env,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const click = (p, name) => p.getByRole('button', { name, exact: true }).click()
  const post = async (p, path, data) => {
    const r = await p.request.post(origin + '/api/' + path, { headers: { origin }, data })
    assert.equal(r.status(), 200, await r.text())
    return r.json()
  }
  const open = async (width, name, action) => {
    const p = await browser.newPage({ viewport: { width, height: 844 } })
    p.setDefaultTimeout(15000)
    p.on('pageerror', (e) => errors.push(e.message))
    const { user } = await post(p, 'account', { action, name, password, betaKey: betaKey(name) })
    const key = 'user:' + user.id + ':our-trip-v1'
    return {
      p,
      id: user.id,
      key,
      game: () => p.evaluate((key) => JSON.parse(localStorage.getItem(key)), key),
      wait: (stars) =>
        p.waitForFunction(
          ({ key, stars }) => {
            const g = JSON.parse(localStorage.getItem(key))
            return g?.stars === stars && !g.commands?.length && g.starRevision !== undefined
          },
          { key, stars },
        ),
    }
  }
  const shot = async (p, title) => {
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await p.screenshot({ path: '.artifacts/stars-' + title + '.png' })
  }
  try {
    await Promise.race([
      once(app.stdout, 'data'),
      once(app, 'exit').then(() => {
        throw Error('startup')
      }),
    ])
    mkdirSync('.artifacts', { recursive: true })
    browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
    const a = await open(390, name, 'register')
    await client.query(readFileSync('server/database/upgradeStars.sql', 'utf8'))
    await a.p.addInitScript(
      ({ key, g }) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(g))
      },
      { key: a.key, g: { ...initial(Date.now()), stars: 100, travelXp: 17, furniture: ['lamp'] } },
    )
    await a.p.goto(origin + '/#travel')
    await a.wait(0)
    await click(a.p, '전체 메뉴')
    await click(a.p, '커플 공간')
    await a.p.getByText('내 별 조각 0개', { exact: true }).click()
    await a.p.getByText('기기 보관 100개 · 사용 가능 계정 잔액 0개').waitFor()
    const restore = '기기 기록 대조'
    a.p.once('dialog', (d) => d.dismiss())
    await click(a.p, restore)
    assert.equal((await a.game()).stars, 0)
    await a.p.reload()
    await click(a.p, '전체 메뉴')
    await click(a.p, '커플 공간')
    await a.p.getByText('내 별 조각 0개', { exact: true }).click()
    await a.p.getByRole('button', { name: restore, exact: true }).waitFor()
    await shot(a.p, 'before-import')
    a.p.once('dialog', (d) => d.accept())
    await click(a.p, restore)
    await a.p.getByText(/계정 내역과 일치하지 않아/).waitFor()
    await a.wait(0)
    const archived = await a.p.evaluate(
      (k) => localStorage.getItem(k),
      'user:' + a.id + ':our-trip-pre-account-stars-v1',
    )
    assert.equal(JSON.parse(archived).stars, 100)
    assert.deepEqual(JSON.parse(archived).furniture, ['lamp'])
    await shot(a.p, 'denied')
    // Independently seed trusted prior ownership in this temporary cluster.
    await client.query(
      `UPDATE star_wallets SET balance=100,data=jsonb_set(data::jsonb,'{furniture}','["lamp"]')::text,revision=revision+1 where scope='account' and owner=$1`,
      [a.id],
    )
    await click(a.p, '잔액 다시 확인')
    await a.wait(100)
    a.p.once('dialog', (d) => d.accept())
    await click(a.p, restore)
    await a.p.getByText(/계정 내역과 일치해요/).waitFor()
    assert.equal(
      await a.p.evaluate((k) => localStorage.getItem(k), 'user:' + a.id + ':our-trip-pre-account-stars-v1'),
      archived,
    )
    const duplicate = await a.p.request.post(origin + '/api/space', {
      headers: { origin },
      data: { action: 'importLegacyStars', userId: a.id, legacy: { stars: 100 } },
    })
    assert.equal(duplicate.status(), 400)
    await client.query(readFileSync('server/database/upgradeStars.sql', 'utf8'))
    assert.deepEqual((await a.game()).furniture, ['lamp'])
    assert.equal((await a.game()).travelXp, 17)
    await shot(a.p, 'import')
    await a.p.waitForFunction((k) => JSON.parse(localStorage.getItem(k))?.travelXp === 17, a.key)
    await a.p.reload()
    await click(a.p, '전체 메뉴')
    await click(a.p, '별빛 잡화점')
    await click(a.p, '별 조각 50개로 구매')
    await a.wait(50)
    assert.equal((await a.game()).travelXp, 17)
    await shot(a.p, 'shop')
    console.log('mobile, legacy comparison cancel/reject/match, purchase and unchanged XP passed')
    const b = await open(1366, name, 'login')
    await b.p.goto(origin + '/#travel')
    await b.wait(50)
    await b.p.waitForFunction((k) => JSON.parse(localStorage.getItem(k))?.travelXp === 17, b.key)
    assert.equal((await b.game()).wardrobe.inventory, 1)
    await click(b.p, '오늘의 루틴')
    await b.p.getByText('물 한 잔 마시기', { exact: true }).click()
    await b.wait(60)
    assert.equal((await b.game()).travelXp, 27)
    await shot(b.p, 'desktop')
    console.log('desktop restore and activity reward passed')
    const c = await open(390, peer, 'register')
    const { room } = await post(b.p, 'pair', { action: 'create', role: 0, userId: b.id, room: null })
    const { invite } = await post(b.p, 'pair', { action: 'sync', room, userId: b.id })
    await post(c.p, 'pair', { action: 'join', userId: c.id, room: null, code: invite })
    await client.query(
      'insert into passports(room,stamps) values($1,15) on conflict(room) do update set stamps=15',
      [room],
    )
    await post(c.p, 'pair', { action: 'redeemPassport', userId: c.id, room, milestone: 0 })
    await a.p.reload()
    await a.wait(60)
    await click(a.p, '전체 메뉴')
    await click(a.p, '커플 공간')
    await a.p.getByText('내 별 조각 60개 · 우리 핑크별 25개', { exact: true }).click()
    await shot(a.p, 'pink')
    await a.p.waitForFunction((k) => JSON.parse(localStorage.getItem(k))?.travelXp === 27, a.key)
    await post(c.p, 'pair', { action: 'buyDecor', item: 'pinwheel', sharedGarden: true, userId: c.id, room })
    await a.p.getByText('내 별 조각 60개 · 우리 핑크별 15개', { exact: true }).waitFor()
    assert.equal((await a.game()).travelXp, 27)
    assert.deepEqual((await a.game()).gardenItems, [])
    await a.p.reload()
    await a.wait(60)
    assert.equal(
      (await client.query("SELECT count(*) FROM star_entries WHERE reason='browser-import'")).rows[0].count,
      '0',
    )
    assert.equal(
      (await client.query("SELECT count(*) FROM star_entries WHERE reason='check' AND amount=10")).rows[0]
        .count,
      '1',
    )
    console.log('shared balance live refresh, room decor, no leakage to account, no replay passed')
    const p=a.p
    await click(p,'전체 메뉴')
    await click(p,'오늘의 루틴')
    const routine=p.locator('#routine')
    const press=(name)=>routine.getByRole('button',{name,exact:true}).click()
    const status=(text)=>routine.getByText(text).waitFor()
    const reconnect=()=>p.evaluate(()=>window.dispatchEvent(new Event('online')))
    // Advance only the synthetic tab's clock. PostgreSQL still decides eligibility.
    const finishLocal=()=>p.evaluate(()=>{
      const old=Date.now
      Date.now=()=>old()+1501000
      document.dispatchEvent(new Event('visibilitychange'))
    })
    let release
    const hold=new Promise(resolve=>{release=resolve})
    let offline=false,lost=false,waiting=false
    await p.route('**/api/space',async route=>{
      const body=route.request().postDataJSON()
      if(body.action!=='starActivity')return route.continue()
      if(offline)return route.abort()
      if(body.event.kind==='start')await hold
      if(body.event.kind==='finish'&&!lost){
        const response=await route.fetch()
        if(response.status()===409)waiting=true
        if(response.ok()){
          lost=true
          return route.abort()
        }
        return route.fulfill({response})
      }
      return route.continue()
    })
    await press('시작')
    await status(/서버 확인 중/)
    await shot(p,'start-pending')
    release()
    await a.wait(60)
    await status(/서버 시작 확인/)
    await press('일시정지')
    await a.wait(60)
    await press('시작')
    await a.wait(60)
    const age=ms=>client.query(`UPDATE star_wallets SET data=jsonb_set(data::jsonb,'{verification,timer,since}',to_jsonb($2::bigint))::text WHERE owner=$1 AND scope='account'`,[a.id,Date.now()-ms])
    await age(1440000)
    await finishLocal()
    await status(/별 조각 확인 대기/)
    const until=async fn=>{
      const limit=Date.now()+20000
      while(!fn()&&Date.now()<limit)await new Promise(r=>setTimeout(r,100))
      assert(fn())
    }
    await until(()=>waiting)
    await shot(p,'finish-pending')
    assert.equal((await a.game()).stars,60)
    await age(1501000)
    await reconnect()
    await until(()=>lost)
    await p.reload()
    await a.wait(90)
    await click(p,'전체 메뉴')
    await click(p,'오늘의 루틴')
    await status(/30개 적립됨/)
    const sessions=(await a.game()).sessions
    offline=true
    await press('시작')
    await status(/서버 확인 중/)
    await finishLocal()
    await status(/별 조각 확인 대기/)
    await p.reload()
    offline=false
    await reconnect()
    await a.wait(90)
    await click(p,'전체 메뉴')
    await click(p,'오늘의 루틴')
    await status(/적립되지 않았어요/)
    assert.equal((await a.game()).sessions,sessions+1)
    assert.equal((await client.query("SELECT COUNT(*) n FROM star_entries WHERE owner=$1 AND reason='finish' AND amount=30",[a.id])).rows[0].n,'1')
    await shot(p,'offline')
    console.log('delayed start, pause/resume, delayed finish, lost response, reload, offline-only record and single credit passed')
    assert.deepEqual(errors, [])
  } finally {
    await browser?.close()
    if (app.exitCode === null && !app.signalCode) {
      const exit = once(app, 'exit')
      app.kill()
      await exit
    }
  }
})
