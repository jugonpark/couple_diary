import { allSites } from '../src/travel/trails.ts'
import { withGuestPostgres } from './guestPostgres.mjs'
import { createPairService } from '../server/pair.ts'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { betaKey, invites } from './betaFixtures.mjs'

const names = ['staruser1', 'staruser2', 'staruser3']
process.env.DIARY_BETA_INVITES = invites(...names)
await withGuestPostgres(async ({ dir, client, file }) => {
  let app, svc, origin
  const start = async () => {
    svc = createPairService(join(dir, 'synthetic'), { postgres: JSON.parse(readFileSync(file)) })
    app = createServer((req, res) => svc.handle(req, res, () => res.writeHead(404).end()))
    app.listen(0, '127.0.0.1')
    await once(app, 'listening')
    origin = 'http://127.0.0.1:' + app.address().port
  }
  const stop = async () => {
    app.close()
    await once(app, 'close')
    svc.close()
  }
  const post = async (u, path, body, status = 200) => {
    const r = await fetch(origin + '/api/' + path, {
      method: 'POST',
      headers: { origin, cookie: u.cookie ?? '', 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await r.json()
    assert.equal(r.status, status, JSON.stringify([body.action, data.error]))
    if (data.user) {
      u.id = data.user.id
      u.room = data.user.room
      u.cookie = r.headers.get('set-cookie').split(';')[0]
    }
    if (data.linked) u.room = data.room
    return data
  }
  const login = async (name, action = 'register') => {
    const u = { name, password: 'demo-couple-2026!' }
    await post(u, 'account', { action, ...u, betaKey: betaKey(name) })
    return u
  }
  const pair = (u, action, data = {}, status) =>
    post(u, 'pair', { action, userId: u.id, room: u.room, ...data }, status)
  const space = (u, action, data = {}, status) => post(u, 'space', { action, userId: u.id, ...data }, status)
  const read = (u) => space(u, 'readStars')
  await start()
  try {
    const guest = {}
    const { token } = await pair(guest, 'create', { role: 0 })
    const guestState = await pair(guest, 'sync', {
      token,
      wallet: { earned: 99999, owned: true, wearing: [true, false] },
    })
    assert.equal(guestState.wallet.earned, 0)
    assert.equal(guestState.wallet.owned, false)
    const a = await login(names[0]),
      b = await login(names[1]),
      c = await login(names[2])
    await space(
      c,
      'importLegacyStars',
      { legacy: { stars: 50000, owned: false, wearing: [false, false], giftCost: 0, purchaseOffset: 0 } },
      400,
    )
    await space(
      c,
      'starEvents',
      {
        events: [
          { kind: 'focus', id: 'rollback-event-0001' },
          { kind: 'grant', id: 'not-a-real-event' },
        ],
      },
      400,
    )
    assert.equal((await read(c)).stars, 0)
    const event = { kind: 'focus', id: 'test-event-focus-0001', amount: 50000 }
    await space(c, 'starEvents', { events: [event] }, 400)
    const act = (user, kind, key, status = 200, id = crypto.randomUUID(), fields = {}) =>
      space(user, 'starActivity', { event: { kind, key, id, ...fields } }, status)
    const offline=crypto.randomUUID()
    await space(c,'starActivity',{existingOnly:true,event:{kind:'start',key:offline,id:crypto.randomUUID()}},400)
    await act(c,'finish',offline,400)
    const timer = crypto.randomUUID()
    await act(c, 'finish', timer, 400)
    const cancelled = crypto.randomUUID()
    await act(c, 'start', cancelled)
    await act(c, 'reset', cancelled)
    await act(c, 'finish', cancelled, 400)
    const accepted={kind:'start',key:timer,id:crypto.randomUUID()}
    await space(c,'starActivity',{event:accepted})
    await space(c,'starActivity',{event:accepted,existingOnly:true})
    await act(c,'finish',timer,409)
    await act(c, 'pause', timer)
    await act(c, 'finish', timer, 400)
    await act(c, 'resume', timer)
    // Simulate a local finish 5 seconds ahead of the server's accepted start.
    await client.query(
      `UPDATE star_wallets SET data=jsonb_set(data::jsonb,'{verification,timer,since}',to_jsonb($2::bigint))::text WHERE scope='account' AND owner=$1`,
      [c.id, Date.now() - 1495000],
    )
    const waiting=await act(c,'finish',timer,409)
    assert.ok(waiting.retryAfter>0)
    assert.equal((await read(c)).stars,0)
    await act(c, 'finish', timer, 400, crypto.randomUUID(), { amount: 50000 })

    await client.query(
      `UPDATE star_wallets SET data=jsonb_set(data::jsonb,'{verification,timer,since}',to_jsonb($2::bigint))::text WHERE scope='account' AND owner=$1`,
      [c.id, Date.now() - 1501000],
    )
    const replay = crypto.randomUUID()
    await Promise.all([act(c, 'finish', timer, 200, replay), act(c, 'finish', timer, 200, replay)])
    await act(c, 'finish', timer, 400)
    await act(c, 'start', timer, 400)
    assert.equal((await read(c)).verification, undefined)
    assert.equal((await read(c)).stars, 30)
    await space(c, 'buyFurniture', { role: 0, item: 'mirror', contentVersion: 999 }, 400)
    await space(c, 'buyFurniture', { role: 0, item: 'fridge', price: 0 }, 400)
    assert.equal((await read(c)).stars, 30)
    await space(c, 'buyFurniture', { role: 0, item: 'mirror' })
    assert.equal((await read(c)).stars, 0)
    console.log('activity replay, rollback, blocked import, prices and nonnegative balance passed')
    await pair(a, 'create', { role: 1 })
    const room = a.room
    const { invite } = (await client.query('select invite from rooms where id=$1', [room])).rows[0]
    await pair(b, 'join', { code: invite })
    await client.query('INSERT INTO wardrobes VALUES($1,1,200,1,1),($1,0,100,0,0)', [room])
    await client.query("INSERT INTO furniture_goods VALUES($1,1,'lamp')", [room])
    await client.query('INSERT INTO purchase_offsets VALUES($1,1,5)', [room])
    await act(b, 'finish', timer, 400)
    const old = await read(a)
    assert.equal(old.stars, 135)
    assert.equal(old.legacyXp, 200)
    assert.equal(old.inventory, 1)
    assert.deepEqual(old.furniture, ['lamp'])
    await space(b, 'readStars', { userId: a.id }, 401)
    const copy = await login(a.name, 'login')
    assert.deepEqual(await read(copy), old)
    const sync = await pair(a, 'sync', {
      wallet: { earned: 999999, inventory: 0, owned: false, wearing: [false, false] },
    })
    await pair(a, 'buyFurniture', { item: 'pouf', sharedHouse: 'true' }, 400)
    await space(a, 'buyFurniture', { role: 1, item: 'pouf', sharedHouse: true }, 400)
    assert.equal(sync.personalWallet.stars, 135)
    assert.equal(sync.pinkStars, 0)
    assert.equal((await read(b)).stars, 100)
    await pair(a, 'buyFurniture', { item: 'pouf', sharedHouse: true }, 400)
    await pair(a, 'buyFurniture', { item: 'cactus' })
    await pair(copy, 'buyFurniture', { item: 'cactus' })
    assert.equal((await read(a)).stars, 115)
    const today = sync.daily.today.day
    await pair(a, 'claimPrize', { answerDay: today, prize: 'attendance' })
    await pair(copy, 'claimPrize', { answerDay: today, prize: 'attendance' })
    assert.equal((await read(a)).stars, 120)
    await client.query(
      'INSERT INTO passports(room,stamps) VALUES($1,15) ON CONFLICT(room) DO UPDATE SET stamps=15',
      [room],
    )
    const earned = await pair(b, 'redeemPassport', { milestone: 0 })
    assert.equal(earned.pinkStars, 25)
    assert.equal((await pair(b, 'redeemPassport', { milestone: 0 })).pinkStars, 25)
    await Promise.all([a, b].map((u) => pair(u, 'buyFurniture', { item: 'pouf', sharedHouse: true })))
    const state = await pair(a, 'sync')
    assert.equal(state.pinkStars, 10)
    assert.equal(
      (
        await client.query("SELECT count(*) FROM star_entries WHERE scope='room' AND owner=$1 AND amount<0", [
          room,
        ])
      ).rows[0].count,
      '1',
    )
    assert(state.sharedFurniture.includes('pouf'))
    assert(!state.furniture.includes('pouf'))
    assert.equal((await read(a)).stars, 120)
    assert.equal((await read(b)).stars, 100)
    await pair(c, 'sync', { room }, 401)
    console.log('legacy totals, authenticated ownership, personal purchases, concurrent shared spend passed')
    await pair(a, 'sendParcel', { item: 'straw', wrap: { paper: 'mint', ribbon: 'berry', letter: 'gift' } })
    const gift = (await pair(b, 'sync')).parcels[0]
    await pair(b, 'openParcel', { id: gift.id })
    assert.equal((await read(b)).inventory, 2)
    assert.equal((await read(b)).stars, 100)
    assert.equal((await read(a)).stars, 30)
    await pair(a, 'sendParcel', { item: 'straw', wrap: { paper: 'mint', ribbon: 'berry', letter: 'gift' } })
    assert.equal((await read(a)).stars, 30)
    await post(a, 'account', { action: 'leave', name: a.name, password: a.password, room, userId: a.id })
    const solo = await login(a.name, 'login')
    assert.equal((await read(solo)).stars, 30)
    assert.equal((await pair(b, 'sync')).pinkStars, 10)
    await pair(b, 'buyDecor', { item: 'pinwheel', sharedGarden: true }, 400)
    await pair(solo, 'create', { role: 0 })
    const next = await pair(solo, 'sync')
    assert.equal(next.pinkStars, 0)
    assert.deepEqual(next.sharedFurniture, [])
    assert.deepEqual(next.furniture.sort(), ['cactus', 'lamp'])
    assert.equal(next.personalWallet.stars, 30)
    await stop()
    await start()
    assert.equal((await read(solo)).stars, 30)
    assert.equal((await read(b)).inventory, 2)
    assert.equal((await pair(b, 'sync')).pinkStars, 10)
    assert.equal(
      (await client.query('SELECT earned FROM wardrobes WHERE room=$1 AND member=1', [room])).rows[0].earned,
      '200',
    )
    await act(c, 'check', '88', 400)
    await act(c, 'check', '0')
    await act(c, 'check', '0', 400)
    const custom = crypto.randomUUID()
    await act(c, 'add', custom)
    await act(c, 'check', custom)
    await act(c, 'add', custom, 400)
    await act(c, 'remove', '1')
    await act(c, 'check', '1', 400)
    await act(c, 'check', '2')
    const extra = crypto.randomUUID()
    await act(c, 'add', extra)
    await act(c, 'check', extra)
    assert.equal((await read(c)).stars, 30)
    const home = (change, status = 200, point = allSites[change.site ?? 3]?.point) =>
      space(c, 'starActivity', { event: { id: crypto.randomUUID(), kind: 'home', change, point } }, status)
    const collect = { type: 'collect', stage: 0, site: 0 }
    await home({ ...collect, site: 2 }, 400)
    await home({ ...collect, site: 3 }, 400)
    await home(collect, 400, [0, 0])
    await home(collect)
    await home(collect, 400)
    await home({ type: 'angle', stage: 0, mode: 'catch' }, 400)
    await home({ type: 'serve' }, 400)
    await home({ type: 'cook', recipe: 'gambas' })
    await home({ type: 'serve' }, 400)
    await client.query(
      `UPDATE star_wallets SET data=jsonb_set(data::jsonb,'{verification,home,cooking,end}','0')::text where scope='account' AND owner=$1`,
      [c.id],
    )
    await home({ type: 'serve' })
    await home({ type: 'serve' }, 400)
    assert.equal((await read(c)).stars, 50)
    await stop()
    await start()
    await home(collect, 400)
    await act(c, 'check', '0', 400)
    assert.equal((await read(c)).stars, 50)
    console.log('task transitions, daily cap, discoveries, meal and restart passed')
    console.log('gifts, leave, role change, new room, restart, original history passed')
  } finally {
    await stop()
  }
})
