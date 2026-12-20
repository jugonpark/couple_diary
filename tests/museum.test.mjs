import test from 'node:test'
import assert from 'node:assert/strict'
import { createPairService } from '../server/pair.ts'
import { beside, gardenStart } from '../src/garden/garden.ts'
import { readLife } from '../src/garden/gardenLife.ts'
test('garden museum checks distance, shares sightings and protects the three exhibits', () => {
  const s = createPairService(':memory:')
  try {
    const run = (token, action = 'sync', extras = {}) => s.execute({ token, action, ...extras })
    const a = run(null, 'create', { role: 0 }).token
    const b = run(null, 'join', { code: run(a).invite }).token
    const act = (t, bed, type = 'observe', add = true) => run(t, 'gardenLife', { change: { type, bed, add } })
    const move = (t, bed) => run(t, 'gardenMove', { point: beside(bed, ...gardenStart()) })
    for (const t of [a, b]) run(t, 'sync', { gardening: true })
    assert.throws(() => act(a, 2))
    assert.throws(() => act(b, 0, 'exhibit'))
    for (const i of [0, 1, 2, 3]) {
      move(a, i)
      act(a, i)
      assert.throws(() => act(a, i))
      if (i < 3) act(b, i, 'exhibit')
    }
    assert.throws(() => act(b, 3, 'exhibit'))
    move(b, 0)
    act(b, 0)
    act(a, 1, 'exhibit', false)
    act(b, 3, 'exhibit')
    const m = readLife(run(a).life).museum
    assert.equal(m.seen[0], 3)
    assert.deepEqual(m.display, [0, 2, 3])
    assert.equal(run(b).entries.length, 5)
  } finally {
    s.close()
  }
})

test('museum visitors move independently and leave without overwriting garden paths', (t) => {
  const s = createPairService(':memory:')
  try {
    let now = Date.now()
    t.mock.method(Date, 'now', () => now)
    const run = (token, action = 'sync', extras = {}) => s.execute({ token, action, ...extras })
    const a = run(null, 'create', { role: 0 }).token
    const b = run(null, 'join', { code: run(a).invite }).token
    const visit = (token, museumPoint) => run(token, 'sync', { gardening: false, museumPoint })
    const garden = run(a, 'sync', { gardening: true }).gardenPositions
    assert.equal(visit(b, [6, 1]).museumGuest, undefined)
    assert.deepEqual(visit(a, [-7, 1]).museumGuest, [6, 1])
    assert.deepEqual(visit(b, [20, 12]).museumGuest, [-7, 1])
    assert.deepEqual(visit(a, [0, 0]).museumGuest, [9.6, 3.6])
    assert.throws(() => visit(a, [NaN, 1]))
    assert.throws(() => run(a, 'gardenLife', { change: { type: 'observe', bed: 0 } }))
    assert.deepEqual(run(a, 'sync', { gardening: true }).gardenPositions, garden)
    assert.equal(visit(b, [2, 1]).museumGuest, undefined)
    now += 10000
    assert.equal(visit(a, [0, 0]).museumGuest, undefined)
  } finally {
    s.close()
  }
})

test('shared donations must be discovered, unique, credited and open new walking areas', () => {
  const s = createPairService(':memory:')
  try {
    const run = (token, action = 'sync', extras = {}) => s.execute({ token, action, ...extras })
    const a = run(null, 'create', { role: 0 }).token
    const b = run(null, 'join', { code: run(a).invite }).token
    const visit = (token) => run(token, 'sync', { gardening: false, museumPoint: [23, 1] })
    const give = (token, id) => run(token, 'gardenLife', { change: { type: 'donate', id } })
    run(a, 'sync', { gardening: true })
    for (let bed = 0; bed < 6; bed++) {
      run(a, 'gardenMove', { point: beside(bed, ...gardenStart()) })
      run(a, 'gardenLife', { change: { type: 'observe', bed } })
    }
    assert.throws(() => give(a, 'bug-0'))
    visit(a)
    visit(b)
    assert.throws(() => give(a, '0-legend'))
    assert.throws(() => give(b, 'bug-6'))
    for (let i = 0; i < 6; i++) {
      give(i % 2 ? b : a, 'bug-' + i)
      assert.throws(() => give(i % 2 ? a : b, 'bug-' + i))
      visit(a)
      assert.equal(visit(b).museumGuest[0], i < 2 ? 9.6 : i < 5 ? 16.6 : 23)
    }
    const saved = run(a)
    assert.deepEqual(
      saved.life.museum.donations.map((d) => d.role),
      [0, 1, 0, 1, 0, 1],
    )
    assert.equal(saved.entries.filter((e) => e.text.includes('기증')).length, 6)
  } finally {
    s.close()
  }
})
