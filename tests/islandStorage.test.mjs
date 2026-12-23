import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import pg from 'pg'
import { createPairService } from '../server/pair.ts'
import { newHome } from '../src/home/home.ts'
import { initialYard } from '../src/home/yard.ts'
import { applyLayout } from '../src/home/personalLayout.ts'
import { postgresOnline } from './postgresOnline.mjs'
import { betaKey, invites } from './betaFixtures.mjs'

async function seedWallet(dbPath, postgresConfig, scope, owner, amount) {
  if (postgresConfig) {
    const client = new pg.Client(postgresConfig)
    await client.connect()
    try {
      await client.query(
        'UPDATE star_wallets SET balance = balance + $1, revision = revision + 1 WHERE scope = $2 AND owner = $3',
        [amount, scope, owner],
      )
    } finally {
      await client.end()
    }
  } else {
    const db = new DatabaseSync(dbPath)
    try {
      db.prepare(
        'UPDATE star_wallets SET balance = balance + ?, revision = revision + 1 WHERE scope = ? AND owner = ?',
      ).run(amount, scope, owner)
    } finally {
      db.close()
    }
  }
}

async function runStorageSuite(name, postgresConfig) {
  const dir = mkdtempSync(join(tmpdir(), 'diary-island-storage-'))
  const dbPath = join(dir, 'pair.sqlite')
  const origin = 'https://diary.example'
  const prevOrigin = process.env.PUBLIC_ORIGIN
  const prevInvites = process.env.DIARY_BETA_INVITES
  process.env.PUBLIC_ORIGIN = origin
  process.env.DIARY_BETA_INVITES = invites('island_a', 'island_b')
  let service = createPairService(dbPath, {
    uploadsDir: join(dir, 'uploads'),
    ...(postgresConfig ? { postgres: postgresConfig } : {}),
  })
  let server = createServer((req, res) => service.handle(req, res, () => res.writeHead(404).end()))
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  let port = server.address().port
  async function restartServer() {
    server.close()
    service.close()
    service = createPairService(dbPath, {
      uploadsDir: join(dir, 'uploads'),
      ...(postgresConfig ? { postgres: postgresConfig } : {}),
    })
    server = createServer((req, res) => service.handle(req, res, () => res.writeHead(404).end()))
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    port = server.address().port
  }
  try {
    async function post(path, body, cookie = '', expectStatus = 200) {
      const res = await fetch(`http://127.0.0.1:${port}/api/${path}`, {
        method: 'POST',
        headers: {
          origin,
          'content-type': 'application/json',
          ...(cookie ? { cookie } : {}),
        },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      assert.equal(
        res.status,
        expectStatus,
        `[${name}] ${path}:${body.action} expected ${expectStatus}, got ${res.status}: ${JSON.stringify(data)}`,
      )
      return { data, cookie: res.headers.get('set-cookie')?.split(';')[0] || cookie }
    }

    // 1. Register two accounts (A with two devices, B as partner)
    const a1 = await post('account', {
      action: 'register',
      name: 'island_a',
      password: 'gambas99-pass',
      betaKey: betaKey('island_a'),
    })
    const a2 = await post('account', { action: 'login', name: 'island_a', password: 'gambas99-pass' })
    const b1 = await post('account', {
      action: 'register',
      name: 'island_b',
      password: 'gambas88-pass',
      betaKey: betaKey('island_b'),
    })
    const aId = a1.data.user.id
    const bId = b1.data.user.id

    // 2. Unowned client-minted prop ID is REJECTED on saveLayout
    await post(
      'space',
      {
        action: 'saveLayout',
        userId: aId,
        part: 'yard',
        version: 0,
        value: {
          yard: 7,
          yardSpots: initialYard,
          yardProps: [{ id: 'forged-client-id', item: 'woodenBench', owner: 'personal', x: -5.4, z: 12.6, turn: 1 }],
        },
      },
      a1.cookie,
      400,
    )

    // 3. Personal star economy: insufficient balance rejected without mutation
    await post('space', { action: 'readStars', userId: aId }, a1.cookie)
    await post(
      'space',
      { action: 'buyYardProp', userId: aId, item: 'woodenBench', requestId: 'p-buy-insufficient' },
      a1.cookie,
      400,
    )
    await post(
      'space',
      { action: 'expandIsland', userId: aId, requestId: 'p-exp-insufficient' },
      a1.cookie,
      400,
    )

    // 4. Credit personal 별 조각 (120) -> buy two personal props with idempotency check
    await seedWallet(dbPath, postgresConfig, 'account', aId, 120)
    const bought1 = (
      await post(
        'space',
        { action: 'buyYardProp', userId: aId, item: 'woodenBench', requestId: 'p-buy-bench-1' },
        a1.cookie,
      )
    ).data
    assert.equal(bought1.stars, 105) // 120 - 15
    assert.equal(bought1.item.item, 'woodenBench')
    assert.equal(bought1.item.owner, 'personal')
    const p1Id = bought1.item.id

    // Replay same requestId -> idempotent, NO double charge and NO duplicate item!
    const bought1Replay = (
      await post(
        'space',
        { action: 'buyYardProp', userId: aId, item: 'woodenBench', requestId: 'p-buy-bench-1' },
        a1.cookie,
      )
    ).data
    assert.equal(bought1Replay.stars, 105)
    assert.equal(bought1Replay.item.id, p1Id)
    assert.equal(bought1Replay.yard.value.yardInventory.length, 1)

    // Same requestId with DIFFERENT item MUST be rejected (409) without mutating balance or inventory!
    await post(
      'space',
      { action: 'buyYardProp', userId: aId, item: 'stoneLantern', requestId: 'p-buy-bench-1' },
      a1.cookie,
      409,
    )
    assert.equal((await post('space', { action: 'readStars', userId: aId }, a1.cookie)).data.stars, 105)

    // Tier-2 item cannot be purchased while personal island is still Tier 1
    await post(
      'space',
      { action: 'buyYardProp', userId: aId, item: 'herbPlanter', requestId: 'p-buy-t2-locked' },
      a1.cookie,
      400,
    )

    const bought2 = (
      await post(
        'space',
        { action: 'buyYardProp', userId: aId, item: 'stoneLantern', requestId: 'p-buy-lantern-2' },
        a1.cookie,
      )
    ).data
    assert.equal(bought2.stars, 90) // 105 - 15
    const p2Id = bought2.item.id
    const currentYardVer = bought2.yard.version

    // 5. Place server-issued prop1 (keeping prop2 stowed in yardInventory) + anti-spoofing checks
    const prop1Placed = { id: p1Id, item: 'woodenBench', owner: 'personal', x: -5.4, z: 12.6, turn: 1 }
    const prop2Stowed = { id: p2Id, item: 'stoneLantern', owner: 'personal' }
    await post(
      'space',
      {
        action: 'saveLayout',
        userId: aId,
        part: 'yard',
        version: currentYardVer,
        value: { yard: 7, yardSpots: initialYard, yardProps: [prop1Placed], yardInventory: [prop2Stowed] },
      },
      a1.cookie,
    )
    const vAfterPlace = currentYardVer + 1

    // Anti-spoofing: islandTier injection, yardProps: null, dropping owned items, locked Tier 2 zone
    await post(
      'space',
      {
        action: 'saveLayout',
        userId: aId,
        part: 'yard',
        version: vAfterPlace,
        value: { yard: 7, yardSpots: initialYard, islandTier: 3, yardProps: [prop1Placed], yardInventory: [prop2Stowed] },
      },
      a1.cookie,
      400,
    )
    await post(
      'space',
      {
        action: 'saveLayout',
        userId: aId,
        part: 'yard',
        version: vAfterPlace,
        value: { yard: 7, yardSpots: initialYard, yardProps: null, yardInventory: [prop2Stowed] },
      },
      a1.cookie,
      400,
    )
    await post(
      'space',
      {
        action: 'saveLayout',
        userId: aId,
        part: 'yard',
        version: vAfterPlace,
        value: {
          yard: 7,
          yardSpots: initialYard,
          yardProps: [{ ...prop1Placed, x: -11.2, z: 11.2 }],
          yardInventory: [prop2Stowed],
        },
      },
      a1.cookie,
      400,
    )
    await post(
      'space',
      { action: 'update', yardData: { __personalIslandTierV1: 3, note: 'ok' } },
      a1.cookie,
    )

    // 6. Cross-device restore on Device 2 + indoor save after restore + legacy save preserves props & inventory
    const restored = (await post('space', { action: 'readLayouts', userId: aId }, a2.cookie)).data
    assert.equal(restored.islandTier, 1)
    assert.equal(restored.yard.value.yardProps.length, 1)
    assert.equal(restored.yard.value.yardInventory.length, 1)
    const applied = applyLayout(newHome(), 'yard', restored, [])
    await post(
      'space',
      { action: 'saveLayout', userId: aId, part: 'home', version: 0, value: { ...applied, theme: 'mint' } },
      a2.cookie,
    )
    // Legacy client omitting yardProps/yardInventory preserves both!
    await post(
      'space',
      { action: 'saveLayout', userId: aId, part: 'yard', version: vAfterPlace, value: { yard: 15, yardSpots: initialYard } },
      a1.cookie,
    )
    const afterLegacy = (await post('space', { action: 'readLayouts', userId: aId }, a2.cookie)).data
    assert.equal(afterLegacy.yard.value.yardProps.length, 1)
    assert.equal(afterLegacy.yard.value.yardInventory.length, 1)

    // Concurrent edit conflict (409) on stale version
    await post(
      'space',
      {
        action: 'saveLayout',
        userId: aId,
        part: 'yard',
        version: vAfterPlace,
        value: { yard: 3, yardSpots: initialYard, yardProps: [prop1Placed], yardInventory: [prop2Stowed] },
      },
      a2.cookie,
      409,
    )

    // 7. Personal island expansion 1 -> 2 (60 별 조각) with concurrent double-tap guard & idempotency replay!
    // Credit extra 120 so if double-tap were NOT guarded, Tier 3 (120) could have been unintentionally charged!
    await seedWallet(dbPath, postgresConfig, 'account', aId, 120)
    const expConcurrent = await Promise.all([
      fetch(`http://127.0.0.1:${port}/api/space`, {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json', cookie: a1.cookie },
        body: JSON.stringify({ action: 'expandIsland', userId: aId, targetTier: 2, requestId: 'p-exp-tier2' }),
      }).then(async (r) => ({ status: r.status, data: await r.json() })),
      fetch(`http://127.0.0.1:${port}/api/space`, {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json', cookie: a2.cookie },
        body: JSON.stringify({ action: 'expandIsland', userId: aId, targetTier: 2, requestId: 'p-exp-tier2-doubletap' }),
      }).then(async (r) => ({ status: r.status, data: await r.json() })),
    ])
    assert.equal(expConcurrent.filter((r) => r.status === 200).length, 1)
    assert.equal(expConcurrent.filter((r) => r.status === 409).length, 1)
    const afterExpStars = (await post('space', { action: 'readStars', userId: aId }, a1.cookie)).data.stars
    assert.equal(afterExpStars, 150) // 90 + 120 - 60 (Tier 3 NOT charged!)
    const afterExpLayout = (await post('space', { action: 'readLayouts', userId: aId }, a1.cookie)).data
    assert.equal(afterExpLayout.islandTier, 2)

    // Replay same requestId with same targetTier succeeds idempotently; different targetTier is rejected (409)
    const winningExpReqId = expConcurrent[0].status === 200 ? 'p-exp-tier2' : 'p-exp-tier2-doubletap'
    const expPersonalReplay = (
      await post('space', { action: 'expandIsland', userId: aId, targetTier: 2, requestId: winningExpReqId }, a2.cookie)
    ).data
    assert.equal(expPersonalReplay.islandTier, 2)
    assert.equal(expPersonalReplay.stars, 150)
    await post(
      'space',
      { action: 'expandIsland', userId: aId, targetTier: 3, requestId: winningExpReqId },
      a1.cookie,
      409,
    )

    // Server restart -> retry previous purchase & expand from Device 2 (no double charge, mismatch still rejected)
    await restartServer()
    const afterRestartReplay = (
      await post(
        'space',
        { action: 'buyYardProp', userId: aId, item: 'woodenBench', requestId: 'p-buy-bench-1' },
        a2.cookie,
      )
    ).data
    assert.equal(afterRestartReplay.stars, 150)
    assert.equal(afterRestartReplay.item.id, p1Id)
    await post(
      'space',
      { action: 'buyYardProp', userId: aId, item: 'flowerArch', requestId: 'p-buy-bench-1' },
      a2.cookie,
      409,
    )
    const afterRestartExp = (
      await post('space', { action: 'expandIsland', userId: aId, targetTier: 2, requestId: winningExpReqId }, a2.cookie)
    ).data
    assert.equal(afterRestartExp.islandTier, 2)
    assert.equal(afterRestartExp.stars, 150)

    // Concurrent buyYardProp with identical requestId -> single deduction & single item
    const buyRace = await Promise.all([
      fetch(`http://127.0.0.1:${port}/api/space`, {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json', cookie: a1.cookie },
        body: JSON.stringify({ action: 'buyYardProp', userId: aId, item: 'herbPlanter', requestId: 'p-buy-race-1' }),
      }).then(async (r) => ({ status: r.status, data: await r.json() })),
      fetch(`http://127.0.0.1:${port}/api/space`, {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json', cookie: a2.cookie },
        body: JSON.stringify({ action: 'buyYardProp', userId: aId, item: 'herbPlanter', requestId: 'p-buy-race-1' }),
      }).then(async (r) => ({ status: r.status, data: await r.json() })),
    ])
    assert.equal(buyRace.every((r) => r.status === 200), true)
    assert.equal((await post('space', { action: 'readStars', userId: aId }, a1.cookie)).data.stars, 125) // 150 - 25 (once!)
    // Drain remaining 125 -> 30 so downstream assertions stay consistent (buy 2 items: 25+30+40 = 95? Or just leave 125 and assert 125 below!)

    // 8. Couple pairing: shared 핑크별 completely separate from personal 별 조각!
    const created = (await post('pair', { userId: aId, action: 'create', role: 0 }, a1.cookie)).data
    const room = created.room
    const invite = (await post('pair', { userId: aId, room, action: 'sync' }, a1.cookie)).data.invite
    await post('pair', { userId: bId, action: 'join', code: invite }, b1.cookie)

    // Shared house starts at Tier 1 even though A's personal island is Tier 2!
    const initialShared = (await post('pair', { userId: aId, room, action: 'sync' }, a1.cookie)).data
    assert.equal(initialShared.house.islandTier ?? 1, 1)

    // Insufficient pinkStars rejected
    await post(
      'pair',
      { userId: aId, room, action: 'buyYardProp', item: 'flowerArch', requestId: 's-buy-no-pink' },
      a1.cookie,
      400,
    )

    // Seed shared 핑크별 (100) via room wallet (verify A's personal stars stay 30!)
    await post('pair', { userId: aId, room, action: 'sync', tripStop: 0 }, a1.cookie)
    await post('pair', { userId: bId, room, action: 'sync', tripStop: 1 }, b1.cookie)
    await post('pair', { userId: aId, room, action: 'redeemPassport', milestone: 0 }, a1.cookie)
    await post('pair', { userId: bId, room, action: 'redeemPassport', milestone: 0 }, b1.cookie)
    await seedWallet(dbPath, postgresConfig, 'room', room, 60)

    const beforePink = (await post('pair', { userId: aId, room, action: 'sync' }, a1.cookie)).data.pinkStars
    const sharedBought = (
      await post(
        'pair',
        { userId: aId, room, action: 'buyYardProp', item: 'flowerArch', requestId: 's-buy-flower-1' },
        a1.cookie,
      )
    ).data
    assert.equal(sharedBought.pinkStars, beforePink - 20)
    assert.equal(sharedBought.house.yardInventory.length, 1)
    assert.equal(sharedBought.house.yardInventory[0].owner, 'shared')
    const sharedPropId = sharedBought.house.yardInventory[0].id
    // Replay same requestId -> idempotent, NO double charge!
    const sharedBoughtReplay = (
      await post(
        'pair',
        { userId: aId, room, action: 'buyYardProp', item: 'flowerArch', requestId: 's-buy-flower-1' },
        a1.cookie,
      )
    ).data
    assert.equal(sharedBoughtReplay.pinkStars, beforePink - 20)
    assert.equal(sharedBoughtReplay.house.yardInventory.length, 1)

    // Same requestId with DIFFERENT item in shared room MUST be rejected (409)!
    await post(
      'pair',
      { userId: aId, room, action: 'buyYardProp', item: 'woodenBench', requestId: 's-buy-flower-1' },
      a1.cookie,
      409,
    )
    assert.equal((await post('pair', { userId: aId, room, action: 'sync' }, a1.cookie)).data.pinkStars, beforePink - 20)

    // A's personal 별 조각 is completely untouched (still 125)!
    assert.equal((await post('space', { action: 'readStars', userId: aId }, a1.cookie)).data.stars, 125)

    // Place server-issued shared prop (and reject unowned ID, missing revision, move item mutation)
    const rev1 = sharedBought.house.yardRevision
    await post(
      'pair',
      {
        userId: aId,
        room,
        action: 'house',
        houseChange: {
          type: 'yardProp',
          op: 'place',
          prop: { id: 'forged-shared-id', item: 'flowerArch', x: -6.2, z: 13.2, turn: 0 },
          revision: rev1,
        },
      },
      a1.cookie,
      400,
    )
    const sharedPlaced = (
      await post(
        'pair',
        {
          userId: aId,
          room,
          action: 'house',
          houseChange: {
            type: 'yardProp',
            op: 'place',
            prop: { id: sharedPropId, item: 'flowerArch', x: -6.2, z: 13.2, turn: 0 },
            revision: rev1,
          },
        },
        a1.cookie,
      )
    ).data
    assert.equal(sharedPlaced.house.yardProps.length, 1)
    assert.equal(sharedPlaced.house.yardInventory.length, 0)

    // Shared island expand 1 -> 2 deducts 60 핑크별; double-tap with targetTier: 2 rejected (409) without charging Tier 3!
    await seedWallet(dbPath, postgresConfig, 'room', room, 120)
    const sharedExpRace = await Promise.all([
      fetch(`http://127.0.0.1:${port}/api/pair`, {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json', cookie: b1.cookie },
        body: JSON.stringify({ userId: bId, room, action: 'expandIsland', targetTier: 2, requestId: 's-exp-tier2' }),
      }).then(async (r) => ({ status: r.status, data: await r.json() })),
      fetch(`http://127.0.0.1:${port}/api/pair`, {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json', cookie: a1.cookie },
        body: JSON.stringify({ userId: aId, room, action: 'expandIsland', targetTier: 2, requestId: 's-exp-tier2-double' }),
      }).then(async (r) => ({ status: r.status, data: await r.json() })),
    ])
    assert.equal(sharedExpRace.filter((r) => r.status === 200).length, 1)
    assert.equal(sharedExpRace.filter((r) => r.status === 409).length, 1)
    const sharedAfterExp = (await post('pair', { userId: bId, room, action: 'sync' }, b1.cookie)).data
    assert.equal(sharedAfterExp.house.islandTier, 2)
    assert.equal(sharedAfterExp.pinkStars, beforePink - 20 + 120 - 60)
    const winningSharedExpReqId = sharedExpRace[0].status === 200 ? 's-exp-tier2' : 's-exp-tier2-double'
    await post(
      'pair',
      { userId: aId, room, action: 'expandIsland', targetTier: 3, requestId: winningSharedExpReqId },
      a1.cookie,
      409,
    )
    assert.equal((await post('space', { action: 'readLayouts', userId: bId }, b1.cookie)).data.islandTier, 1)

    // 9. Public visit strips owner & yardInventory and enforces server islandTier (Tier 2 for A, ignores spoofed 3)
    await post(
      'pair',
      {
        userId: aId,
        room,
        action: 'space',
        space: {
          kind: 'publish',
          view: {
            ...newHome(),
            yard: 15,
            yardSpots: initialYard,
            islandTier: 3,
            yardProps: [{ id: p1Id, item: 'woodenBench', x: -5.4, z: 12.6, turn: 1 }],
          },
        },
      },
      a1.cookie,
    )
    const partnerSync = (await post('pair', { userId: bId, room, action: 'sync' }, b1.cookie)).data
    assert.ok(partnerSync.spaces.guestRoom)
    assert.equal(partnerSync.spaces.guestRoom.islandTier, 2)
    assert.equal('owner' in partnerSync.spaces.guestRoom.yardProps[0], false)
    assert.equal('yardInventory' in partnerSync.spaces.guestRoom, false)

    // 10. Relationship breakup revokes guestRoom while preserving A's personal Tier 2, props, and inventory
    await post(
      'account',
      { action: 'leave', userId: bId, name: 'island_b', password: 'gambas88-pass', room },
      b1.cookie,
    )
    const afterBreakupA = (await post('space', { action: 'readLayouts', userId: aId }, a1.cookie)).data
    assert.equal(afterBreakupA.islandTier, 2)
    assert.equal(afterBreakupA.yard.value.yardProps.length, 1)
    assert.equal(afterBreakupA.yard.value.yardInventory.length, 2)
    const afterBreakupSync = (await post('pair', { userId: aId, room, action: 'sync' }, a1.cookie)).data
    assert.equal(afterBreakupSync.spaces.guestRoom, null)
  } finally {
    server.close()
    service.close()
    if (prevOrigin === undefined) delete process.env.PUBLIC_ORIGIN
    else process.env.PUBLIC_ORIGIN = prevOrigin
    if (prevInvites === undefined) delete process.env.DIARY_BETA_INVITES
    else process.env.DIARY_BETA_INVITES = prevInvites
    rmSync(dir, { recursive: true, force: true })
  }
}

test('3B island economy, server-issued ownership, idempotency, and breakup preservation (SQLite)', async () => {
  await runStorageSuite('sqlite', null)
})

if (process.env.DIARY_TEST_CONFIG) {
  test('3B island economy, server-issued ownership, idempotency, and breakup preservation (isolated PostgreSQL)', async () => {
    const pgDir = process.env.DIARY_TEST_OWNER ? mkdtempSync(join(tmpdir(), 'diary-island-pg-')) : null
    const fixture = pgDir ? await postgresOnline(pgDir) : null
    try {
      const config = JSON.parse(
        readFileSync(pgDir ? join(pgDir, 'postgres.json') : process.env.DIARY_TEST_CONFIG, 'utf8'),
      )
      await runStorageSuite('postgres', config)
    } finally {
      await fixture?.close()
      if (pgDir) rmSync(pgDir, { recursive: true, force: true })
    }
  })
}
