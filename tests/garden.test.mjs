import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID, createHash } from 'node:crypto'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { unlinkSync } from 'node:fs'
import { createPairService } from '../server/pair.ts'
import { plots, gardenLimit, beside, gardenStart, gardenRoute, inReach } from '../src/garden/garden.ts'
import { growMs, readDiary, updateBasket } from '../src/garden/flowers.ts'

test('walk routes and movement limits stay on the island outside raised beds', () => {
  function check([x, y]) {
    assert.ok(Math.abs(x) + Math.abs(y) <= 5.011)
    assert.ok(!plots.some(([a, b]) => Math.abs(x - a) < 0.959 && Math.abs(y - b) < 0.789))
  }
  for (let u = -6; u <= 6; u += 0.125)
    for (let v = -6; v <= 6; v += 0.125) {
      const p = gardenLimit([u, v])
      check(p)
      assert.deepEqual(gardenLimit(p), p)
    }
  const [a, b] = gardenStart()
  const stops = plots.flatMap((_, i) => {
    const first = beside(i, a, b),
      second = beside(i, b, first)
    assert.ok(inReach(first, i) && inReach(second, i))
    assert.ok(Math.abs(first[0] - second[0]) > 1)
    return [first, second]
  })
  for (const from of [...stops, a, b])
    for (const to of stops) {
      let [x, y] = from
      for (const [u, v] of gardenRoute(from, to)) {
        for (let j = 0; j <= 100; j++) check([x + ((u - x) * j) / 100, y + ((v - y) * j) / 100])
        x = u
        y = v
      }
    }
})

test('old personal and room pots migrate once into bed 1, without reviving a harvest', () => {
  const plant = { id: randomUUID(), flowerId: 'lavender', planter: 0, bloomAt: 1 }
  const personal = readDiary(JSON.stringify({ entries: [{ text: '꽃 선물' }], garden: plant }))
  assert.deepEqual(personal.beds, [plant, null, null, null, null, null])
  assert.deepEqual(updateBasket(personal, 'pick').beds, personal.beds)
  const path = join(tmpdir(), randomUUID() + '.sqlite')
  const db = new DatabaseSync(path)
  const token = 'a'.repeat(64)
  db.exec(`CREATE TABLE gardens(room TEXT PRIMARY KEY,id TEXT,flowerId TEXT,planter INTEGER,bloomAt INTEGER);
    CREATE TABLE rooms(id TEXT PRIMARY KEY,first TEXT,second TEXT,invite TEXT,role INTEGER,stage INTEGER,revision INTEGER DEFAULT 0);`)
  db.prepare("INSERT INTO rooms VALUES('test',?,NULL,NULL,0,0,0)").run(
    createHash('sha256').update(token).digest('hex'),
  )
  db.prepare("INSERT INTO gardens VALUES('test',?,?,0,1)").run(plant.id, plant.flowerId)
  db.close()
  let service = createPairService(path)
  try {
    const run = (action, args = {}) => service.execute({ token, action, ...args })
    assert.deepEqual(run('sync', { gardening: true }).beds, personal.beds)
    run('gardenMove', { point: [-1.21, -1.52] })
    run('harvest', { bed: 0, plantId: plant.id })
    service.close()
    service = createPairService(path)
    const saved = run('sync')
    assert.equal(saved.garden, null)
    assert.ok(saved.beds.every((b) => !b))
    assert.equal(saved.basket.flowers, 3)
    assert.equal(saved.entries.length, 1)
  } finally {
    service.close()
    unlinkSync(path)
  }
})

test('two members grow six flowers, check proximity and harvest one bed independently', (t) => {
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const room = createPairService(':memory:')
  try {
    const run = (token, action, args = {}) => room.execute({ token, action, ...args })
    const a = run(null, 'create', { role: 0 }).token
    const b = run(null, 'join', { code: run(a, 'sync').invite }).token
    const sync = (token) => run(token, 'sync', { gardening: true })
    const move = (token, bed) => run(token, 'gardenMove', { point: beside(bed, ...gardenStart()) })
    const original = sync(a).positions
    sync(b)
    assert.throws(() => run(a, 'plant', { bed: 0, flowerId: 'lavender' }))
    for (const bed of [-1, 1.5, '0', 6, null])
      assert.throws(() => run(a, 'plant', { bed, flowerId: 'lavender' }))
    const names = ['lavender', 'red-rose', 'sunflower', 'white-lily', 'freesia', 'yellow-rose']
    for (const [bed, flowerId] of names.entries()) {
      move(a, bed)
      const p = run(a, 'plant', { bed, flowerId }).beds[bed]
      const cmd = { bed, plantId: p.id }
      assert.throws(() => run(a, 'water', cmd))
      move(b, bed)
      run(b, 'water', cmd)
      assert.throws(() => run(b, 'harvest', cmd))
    }
    const old = sync(a).beds
    assert.deepEqual(
      old.map((p) => p.flowerId),
      names,
    )
    now += growMs
    sync(b)
    assert.throws(() => run(b, 'harvest', { bed: 0, plantId: old[0].id }))
    move(b, 0)
    assert.throws(() => run(b, 'harvest', { bed: 0, plantId: old[1].id }))
    run(b, 'harvest', { bed: 0, plantId: old[0].id })
    assert.throws(() => run(b, 'harvest', { bed: 0, plantId: old[0].id }))
    for (const token of [a, b]) {
      const state = sync(token)
      assert.deepEqual(state.beds, [null, ...old.slice(1)])
      assert.deepEqual(state.positions, original)
      assert.equal(state.basket.flowers, 3)
      assert.equal(state.entries.length, 1)
    }
  } finally {
    room.close()
  }
})
