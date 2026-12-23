import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPairService } from '../server/pair.ts'
import { good, goods, arrange, blocked, gardenSpent } from '../src/shop/gardenShop.ts'
import { readLife, changeLife } from '../src/garden/gardenLife.ts'
import { initial, update, wallet } from '../src/game.ts'
import { defaultProfiles } from '../src/pair.ts'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { unlinkSync } from 'node:fs'
import {collectPinkStars} from './pinkFixtures.mjs'
import { randomUUID } from 'node:crypto'

const add = (item = 'duck', u = 0.5, v = 3) => ({
  type: 'arrange',
  piece: { id: 'new', item, u, v, turn: 0 },
})
test('garden purchases use the same stars as clothing, unlock once and never count as new income', () => {
  const now = Date.now()
  let g = { ...initial(now), stars: 80 }
  const buy = (item) => update(g, { type: 'buyDecor', item }, now)
  assert.equal(goods.length, new Set(goods.map((x) => x.id)).size)
  for (const id of ['unknown', 'lamp', 'fountain']) assert.equal(buy(id), g)
  g = buy('duck')
  assert.equal(g.stars, 50)
  assert.equal(buy('duck'), g)
  g = update(g, { type: 'buyBeret' }, now)
  assert.equal(g.stars, 0)
  assert.equal(wallet(g).earned, 80)
  assert.equal(gardenSpent(g.gardenItems), 30)
  assert.equal(buy('pinwheel'), g)
})
test('free positioning rejects overlaps, unknown ownership, off-map placements, stale edits and invalid input', () => {
  assert.throws(() => arrange([], add(), []))
  const layout = arrange([], add(), ['duck'])
  const previous = layout[0]
  for (const c of [
    add('house', 0, 1.5),
    add('lamp', 0, 99),
    add('lamp', NaN),
    add('lamp', -4.5, -0.48),
    add('lamp', 0.56, 3),
    add('unknown'),
  ])
    assert.throws(() => arrange(layout, c, ['duck']))
  const moved = arrange(layout, { type: 'arrange', previous, piece: { ...previous, u: 2, v: 0, turn: 4 } }, [
    'duck',
  ])
  assert.equal(moved[0].id, previous.id)
  assert.throws(() => arrange(moved, { type: 'store', previous }, ['duck']))
  assert.throws(() =>
    arrange(moved, { type: 'arrange', previous: moved[0], piece: { ...moved[0], item: 'house' } }, ['duck']),
  )
  assert.deepEqual(arrange(moved, { type: 'store', previous: moved[0] }, []), [])
})
test('all four legacy decorations keep their coordinates and can be moved or stored on reload', () => {
  const life = readLife({ decor: ['house', 'lamp', 'mushroom', 'rabbit'] })
  assert.equal(life.layout.length, 4)
  for (const item of life.layout) assert.equal(blocked(item, life.layout), '')
  const previous = life.layout[0]
  const move = { type: 'arrange', previous, piece: { ...previous, u: 0, v: 0.25, turn: 7 } }
  const next = changeLife(life, [], move, 0, defaultProfiles(), Date.now()).life
  assert.equal(next.layout.length, 4)
  assert.deepEqual(readLife(JSON.parse(JSON.stringify(next))), next)
  const stored = changeLife(
    next,
    [],
    { type: 'store', previous: next.layout[0] },
    0,
    defaultProfiles(),
    Date.now(),
  ).life
  assert.equal(readLife(stored).layout.length, 3)
})
test('room shares designs without double-debit, checks spending both ways and retains placements after restart', () => {
  const file = join(tmpdir(), randomUUID() + '.sqlite')
  let s = createPairService(file)
  try {
    const run = (token, action = 'sync', data = {}) => s.execute({ action, token, ...data })
    const a = run(null, 'create', { role: 0 }).token
    const b = run(null, 'join', { code: run(a).invite }).token
    const c = run(null, 'create', { role: 1 }).token
    const sync = (token, stars, items = []) =>
      run(token, 'sync', {
        gardening: true,
        wallet: wallet({ ...initial(Date.now()), stars, gardenItems: items }),
      })
    const purchase = (token, item) => run(token, 'buyDecor', { item, sharedGarden: true })
    sync(a, 70)
    sync(b, 60)
    sync(c, 0)
    const place = (token) => run(token, 'gardenLife', { change: add() })
    assert.throws(() => place(a))
    assert.throws(()=>purchase(a,'duck'),/핑크별/)
    collectPinkStars(run,a,b)
    assert.deepEqual(purchase(a, 'duck').sharedItems, ['duck'])
    assert.deepEqual(purchase(b, 'duck').gardenItems, [])
    assert.equal(purchase(a, 'duck').pinkStars,20)
    run(a, 'buyBeret')
    run(b, 'buyBeret')
    assert.throws(() => purchase(b, 'pine'))
    assert.throws(() => purchase(b, 'missing'))
    purchase(b, 'pinwheel')
    assert.throws(() => place(c))
    assert.equal(place(b).life.layout.length, 1)
    assert.deepEqual(sync(a, 70 - good('pine').price, ['pine']).gardenItems, [])
    assert.deepEqual(run(a).sharedItems.sort(), ['duck', 'pinwheel'])
    s.close()
    s = createPairService(file)
    assert.equal(run(a).life.layout[0].item, 'duck')
    assert.equal(run(a).wallet.earned, 70)
    assert.deepEqual(run(b).gardenItems, [])
    assert.equal(run(b).pinkStars,10)
  } finally {
    s.close()
    unlinkSync(file)
  }
})
