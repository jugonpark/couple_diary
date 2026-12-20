import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPairService } from '../server/pair.ts'
import { visitSpots, atSpot } from '../src/garden/gardenVisit.ts'
import { gardenLimit } from '../src/garden/garden.ts'
import { blocked } from '../src/shop/gardenShop.ts'
import { initial, wallet } from '../src/game.ts'
test('garden date spots stay reachable and distinct around the island edge', () => {
  for (const item of ['table', 'mailbox', 'fountain'])
    for (let i = -21; i <= 21; i++)
      for (let j = -14; j <= 21; j++) {
        const p = { u: i / 4, v: j / 4, id: 'edge', item, turn: 0 }
        if (blocked(p, [])) continue
        const [a, b] = visitSpots(p, [p])
        assert.ok(atSpot(a, gardenLimit(a)) && atSpot(b, gardenLimit(b)))
        assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.67, JSON.stringify({ p, a, b }))
      }
})
test('date invitation needs two distinct visitors at the same placed prop and only records tea once', (t) => {
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const s = createPairService(':memory:')
  try {
    const run = (token, action = 'sync', data = {}) => s.execute({ token, action, ...data })
    const a = run(null, 'create', { role: 0 }).token
    const b = run(null, 'join', { code: run(a).invite }).token
    const enter = (token) => run(token, 'sync', { gardening: true })
    run(a, 'sync', { wallet: wallet({ ...initial(now), stars: 60 }), gardening: true })
    run(a, 'buyDecor', { item: 'table' })
    const piece = run(a, 'gardenLife', {
      change: { type: 'arrange', piece: { item: 'table', id: 'new', u: 0, v: 3, turn: 0 } },
    }).life.layout[0]
    const [left, right] = visitSpots(piece, [piece])
    const join = (token) => run(token, 'gardenVisit', { piece })
    assert.throws(() => join(a))
    enter(b)
    assert.throws(() => join(a))
    run(a, 'gardenMove', { point: left })
    assert.equal(join(a).gardenVisit.active, false)
    assert.equal(join(a).entries.length, 0)
    assert.throws(() => join(b))
    run(b, 'gardenCancel')
    assert.equal(enter(a).gardenVisit, undefined)
    join(a)
    now += 46000
    enter(a)
    assert.equal(enter(b).gardenVisit, undefined)
    join(a)
    run(b, 'gardenMove', { point: right })
    assert.throws(() => run(b, 'gardenVisit', { piece: { ...piece, u: 1 } }))
    assert.equal(join(b).gardenVisit.active, true)
    assert.throws(() => join(a))
    assert.equal(enter(a).entries.length, 1)
    assert.equal(enter(b).entries.length, 1)
  } finally {
    s.close()
  }
})
