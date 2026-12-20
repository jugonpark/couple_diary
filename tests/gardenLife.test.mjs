import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPairService } from '../server/pair.ts'
import { defaultProfiles } from '../src/pair.ts'
import { gardenDay, seasonAt, changeLife, readLife, level } from '../src/garden/gardenLife.ts'
import { hybrids, flowerById, canUseFlower, availableFlowers } from '../src/garden/flowerCatalog.ts'
import { readDiary, growMs, tendGarden } from '../src/garden/flowers.ts'
import { beside, gardenStart } from '../src/garden/garden.ts'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { unlinkSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

test('seasons and daily care use Seoul midnight even on an overseas client', () => {
  const now = Date.parse('2026-02-28T15:00:00Z')
  assert.equal(gardenDay(now - 1), '2026-02-28')
  assert.equal(gardenDay(now), '2026-03-01')
  assert.equal(seasonAt(now - 1), '겨울')
  for (const [month, season] of [
    '겨울',
    '겨울',
    '봄',
    '봄',
    '봄',
    '여름',
    '여름',
    '여름',
    '가을',
    '가을',
    '가을',
    '겨울',
  ].entries())
    assert.equal(seasonAt(Date.UTC(2026, month, 1)), season)
})
test('hybrid recipes use distinct real flowers and keep both parents', () => {
  let life = readDiary(null).life
  const profiles = defaultProfiles()
  for (const recipe of hybrids) {
    assert.equal(new Set(recipe.parents).size, 2)
    assert.throws(() => tendGarden(null, { action: 'plant', flowerId: recipe.id }, 0, 1))
    const beds = recipe.parents.map((flowerId, i) => {
      assert.ok(flowerById(flowerId))
      return { flowerId, id: String(i), planter: 0, bloomAt: 100 }
    })
    const action = { type: 'cross', id: recipe.id }
    assert.throws(() => changeLife(life, beds, action, 1, profiles, 99))
    assert.throws(() => changeLife(life, [beds[0], null], action, 1, profiles, 100))
    const next = changeLife(life, beds, action, 1, profiles, 100)
    assert.ok(next.entry.text.includes(recipe.meaning))
    assert.equal(beds[1].bloomAt, 100)
    life = next.life
    assert.throws(() => changeLife(life, beds, action, 1, profiles, 100))
    assert.ok(canUseFlower(recipe.id, life.unlocked))
  }
  assert.equal(
    availableFlowers(life.unlocked).filter((f) => life.unlocked.includes(f.id)).length,
    hybrids.length,
  )
  assert.deepEqual(readDiary(JSON.stringify({ life, entries: [] })).life, life)
})
test('care pairs accumulate asynchronously, milestones write once, editing never resets care', () => {
  let life = readLife()
  const apply = (change, role = 0, day = 0) => {
    const result = changeLife(life, [], change, role, defaultProfiles(), Date.UTC(2026, 1, 1 + day))
    life = result.life
    return result.entry
  }
  const init = { type: 'tree', name: '봄날', date: '2024-02-29', edit: false }
  assert.throws(() => apply({ ...init, date: '2026-02-29' }))
  assert.throws(() => apply({ type: 'care' }))
  assert.ok(apply(init))
  assert.throws(() => apply(init))
  for (let i = 0; i < 7; i++) {
    assert.equal(apply({ type: 'care' }, 0, i), undefined)
    assert.throws(() => apply({ type: 'care' }, 0, i))
  }
  assert.equal(level(life.tree), 1)
  for (let i = 0; i < 7; i++) assert.equal(!!apply({ type: 'care' }, 1, 7 + i), [0, 2, 6].includes(i))
  apply({ ...init, edit: true, name: '단풍' })
  assert.equal(level(life.tree), 4)
  assert.deepEqual(life.tree.counts, [7, 7])
  assert.throws(() => apply({ type: 'place', slot: 4, item: 'house' }))
  assert.throws(() => apply({ type: 'place', slot: 0, item: 'toString' }))
})
test('room validates crossing and unlocks seeds for both players, persistent and isolated', (t) => {
  const file = join(tmpdir(), randomUUID() + '.sqlite')
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  let service = createPairService(file)
  try {
    const run = (token, action = 'sync', extra = {}) => service.execute({ token, action, ...extra })
    const a = run(null, 'create', { role: 0 }).token
    const b = run(null, 'join', { code: run(a).invite }).token
    const c = run(null, 'create', { role: 0 }).token
    const enter = (token) => run(token, 'sync', { gardening: true })
    const step = (token, bed) => run(token, 'gardenMove', { point: beside(bed, ...gardenStart()) })
    const recipe = hybrids[0]
    const cross = (token) => run(token, 'gardenLife', { change: { type: 'cross', id: recipe.id } })
    assert.throws(() => cross(a))
    enter(a)
    enter(b)
    step(a, 0)
    assert.throws(() => run(a, 'plant', { bed: 0, flowerId: recipe.id }))
    for (const [bed, flowerId] of recipe.parents.entries()) {
      step(a, bed)
      step(b, bed)
      const plantId = run(a, 'plant', { bed, flowerId }).beds[bed].id
      run(b, 'water', { bed, plantId })
    }
    assert.throws(() => cross(b))
    now += growMs
    enter(a)
    enter(b)
    assert.equal(cross(b).entries.length, 1)
    assert.throws(() => cross(a))
    step(a, 2)
    run(a, 'plant', { bed: 2, flowerId: recipe.id })
    assert.equal(run(b).beds[2].flowerId, recipe.id)
    assert.deepEqual(run(c).life, readLife())
    service.close()
    service = createPairService(file)
    assert.deepEqual(run(a).life.unlocked, [recipe.id])
    assert.equal(run(b).entries.length, 1)
  } finally {
    service.close()
    unlinkSync(file)
  }
})
