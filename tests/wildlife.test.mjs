import { createPairService } from '../server/pair.ts'
import {collectPinkStars} from './pinkFixtures.mjs'
import { initial, wallet } from '../src/game.ts'
import { allSites } from '../src/travel/trails.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { newHome, changeHome, readHome } from '../src/home/home.ts'
import { suggestSpot } from '../src/shop/interior.ts'
import { seasonalFish, species, conditions, rareAt, found } from '../src/travel/wildlife.ts'
import { stamps } from '../src/travel/trails.ts'

test('old marks, night catch and changing weather unlock separate specimens once', () => {
  assert.equal(new Set(species.map((s) => s.id)).size, 33)
  let h = { ...newHome(), marks: { '0-3': 1, '0-5': 1 } }
  assert.equal(found(h, species[0]), 1)
  const act = (change, t) => (h = changeHome(h, { stage: 0, ...change }, 0, t).home)
  const night = Date.parse('2026-12-16T20:00:00+09:00')
  assert.throws(() => act({ type: 'cast' }, night - 1))
  act({ type: 'cast' }, night)
  const retry = { type: 'collect', site: 3, retry: true }
  assert.throws(() => act(retry, night + 1000))
  act(retry, night + 3000)
  assert.equal(h.rare['0-3-rare'], 1)
  assert.throws(() => act({ type: 'cast' }, night + 4000))
  const times = Array.from({ length: 48 }, (_, i) => night + i * 10800000)
  const clear = times.find((t) => conditions(t).weather === '맑음')
  const wet = times.find((t) => conditions(t).weather !== '맑음')
  assert.ok(clear && wet)
  const shell = { ...retry, site: 5 }
  assert.throws(() => act(shell, clear))
  act(shell, wet)
  assert.equal(found(h, rareAt(0, 5, wet)), 1)
  assert.throws(() => act(shell, wet))
  assert.equal(stamps(h), 2)
})
test('partners stock only discovered fish, share three slots and each feed once a day', () => {
  let h = { ...newHome(), marks: { '0-3': 1, '1-3': 2, '2-3': 3, '0-4': 3 }, rare: { '1-3-rare': 1 } }
  const act = (change, role = 0) => (h = changeHome(h, change, role, 0, ['aquarium'], true).home)
  const add = (id) => act({ type: 'stock', id, add: true }, 1)
  assert.throws(() => add('0-3'))
  act({ type: 'place', spot: suggestSpot('aquarium', 'living', h), revision: 0 })
  for (const i of [0, 1]) {
    act({ type: 'use', value: 'aquarium' }, i)
    act({ type: 'feed' }, i)
    assert.throws(() => act({ type: 'feed' }, i))
  }
  assert.equal(h.fish.meals, 2)
  assert.throws(() => add('0-4'))
  assert.throws(() => add('0-3-rare'))
  add('0-3')
  assert.throws(() => add('0-3'))
  add('1-3')
  add('2-3')
  assert.throws(() => add('1-3-rare'))
  act({ type: 'stock', id: '1-3', add: false })
  add('1-3-rare')
  assert.deepEqual(readHome(JSON.parse(JSON.stringify(h))).tank, ['0-3', '2-3', '1-3-rare'])
  assert.equal(h.marks['1-3'], 2)
})

test('paired home shares a partner catch, stocking and both meals through SQLite', (t) => {
  const service = createPairService(':memory:')
  try {
    let now = Date.now()
    t.mock.method(Date, 'now', () => now)
    const run = (token, action = 'sync', extra = {}) => service.execute({ token, action, ...extra })
    const a = run(null, 'create', { role: 0 }).token
    const b = run(null, 'join', { code: run(a).invite }).token
    const act = (token, houseChange) => run(token, 'house', { houseChange })
    for (const token of [a, b])
      run(token, 'sync', { walking: true, wallet: wallet({ ...initial(now), stars: 100 }) })
    run(a, 'move', { stage: 0, point: allSites[3].point })
    act(a, { type: 'cast', stage: 0 })
    now += 3000
    act(a, { type: 'collect', stage: 0, site: 3 })
    for (const token of [a, b]) run(token, 'sync', { atHome: true, walking: false })
    collectPinkStars(run,a,b)
    run(a, 'buyFurniture', { item: 'aquarium', sharedHouse: true })
    act(a, { type: 'place', spot: suggestSpot('aquarium', 'living', newHome()), revision: 0 })
    for (const token of [a, b]) act(token, { type: 'use', value: 'aquarium' })
    act(b, { type: 'stock', id: '0-3', add: true })
    assert.deepEqual(run(a).house.tank, ['0-3'])
    act(a, { type: 'nameFish', id: '0-3', name: '  별이 ' })
    act(b, { type: 'decorateTank', slot: 2, ornament: 3 })
    act(a, { type: 'decorateTank', slot: 0, ornament: 1 })
    assert.deepEqual(run(b).house.decorTank, [1, 0, 3])
    assert.equal(run(b).house.fishNames['0-3'], '별이')
    assert.throws(() => act(a, { type: 'nameFish', id: '2-3', name: '미수집' }))
    assert.throws(() => act(b, { type: 'decorateTank', slot: -1, ornament: 3 }))
    assert.throws(() => act(a, { type: 'decorateTank', slot: 1, ornament: 4 }))
    for (const token of [a, b]) act(token, { type: 'feed' })
    assert.equal(run(b).house.fish.meals, 2)
    assert.throws(() => act(a, { type: 'feed' }))
  } finally {
    service.close()
  }
})

test('seasonal fish follow Seoul calendar and reject early and repeated catches', () => {
  let h = newHome()
  const ids = new Set()
  for (const stage of [0, 1, 2])
    for (const month of [3, 6, 9, 12]) {
      const at = Date.UTC(2026, month - 2, new Date(Date.UTC(2026, month - 1, 0)).getUTCDate(), 15)
      const fish = seasonalFish(stage, at)
      ids.add(fish.id)
      assert.notEqual(fish.id, seasonalFish(stage, at - 1).id)
      const go = (mode, time) => changeHome(h, { type: 'angle', stage, mode, round: at }, 0, time)
      h = go('cast', at).home
      assert.throws(() => go('catch', at + 100))
      h = go('catch', at + 3000).home
      assert.equal(found(h, fish), 1)
      assert.throws(() => go('catch', at + 3001))
    }
  assert.equal(ids.size, 12)
})
test('legend requires two people at the same pier and two timely pulls for a single shared catch', (t) => {
  const service = createPairService(':memory:')
  try {
    let now = Date.now()
    t.mock.method(Date, 'now', () => now)
    const run = (token, action = 'sync', extra = {}) => service.execute({ token, action, ...extra })
    const a = run(null, 'create', { role: 0 }).token,
      b = run(null, 'join', { code: run(a).invite }).token
    const sync = () =>
      [a, b].map((token) => run(token, 'sync', { walking: true, wallet: wallet(initial(now)) }))
    const pier = (token) => run(token, 'move', { stage: 0, point: allSites[3].point })
    let round = now
    const act = (token, mode) =>
      run(token, 'house', { houseChange: { type: 'angle', stage: 0, mode, round } })
    const start = sync().map((p) => p.wallet.earned)
    pier(a)
    assert.throws(() => act(a, 'invite'))
    pier(b)
    act(a, 'invite')
    assert.throws(() => act(a, 'join'))
    act(b, 'join')
    assert.throws(() => act(b, 'pull'))
    now += 3600
    sync()
    act(a, 'pull')
    assert.throws(() => act(a, 'pull'))
    now += 3000
    sync()
    assert.throws(() => act(b, 'pull'))
    round = now
    act(b, 'invite')
    act(a, 'join')
    now += 3700
    sync()
    act(b, 'pull')
    now += 1100
    act(a, 'pull')
    assert.throws(() => act(a, 'pull'))
    sync().forEach((p, i) => {
      assert.equal(p.house.rare['0-legend'], 3)
      assert.equal(p.wallet.earned, start[i])
      assert.equal(p.pinkStars,30)
      assert.equal(p.entries.length, 1)
    })
  } finally {
    service.close()
  }
})

test('catalogue keeps legacy catch IDs and player names separate from species names', () => {
  const home = readHome({...newHome(), rare:{'1-3-rare':1,'2-legend':3}, tank:['1-3-rare'], fishNames:{'1-3-rare':'반짝이'}})
  const names = species.filter(s=>found(home,s)).map(s=>s.name)
  assert.deepEqual(names,['은어','참다랑어'])
  assert.equal(home.fishNames[home.tank[0]],'반짝이')
  assert.equal(new Set(species.map(s=>s.name)).size,species.length)
})
