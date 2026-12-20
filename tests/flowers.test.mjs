import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { unlinkSync } from 'node:fs'
import { createPairService } from '../server/pair.ts'
import { bouquetMemory, readDiary, updateBasket, emptyBasket } from '../src/garden/flowers.ts'
import { defaultProfiles, validEntry } from '../src/pair.ts'
import { categories, flowers, flowerById } from '../src/garden/flowerCatalog.ts'
import { growMs } from '../src/garden/flowers.ts'
import { bloomTime } from '../src/travel/nearby.ts'

test('legacy personal diary preserves old pages across picking, crafting, gifting and reload', () => {
  const page = { id: 'legacy', text: '첫 산책' }
  let book = readDiary(JSON.stringify([page]))
  const gift = bouquetMemory(defaultProfiles(), 1, 1, '2026.12.14', '   오늘도 고마워!  ')
  assert.ok(validEntry(gift))
  assert.match(gift.text, /한강 피크닉.*\n.* → .*\n“오늘도 고마워!”/)
  assert.equal(updateBasket(book, gift), null)
  for (let i = 0; i < 3; i++) {
    assert.equal(updateBasket(book, 'craft'), null)
    book = updateBasket(book, 'pick')
  }
  book = updateBasket(book, 'craft')
  assert.deepEqual(book.basket, { flowers: 0, bouquets: 1, received: 0 })
  const saved = readDiary(JSON.stringify(updateBasket(book, gift)))
  assert.equal(updateBasket(saved, gift), null)
  assert.deepEqual(saved.basket, { flowers: 0, bouquets: 0, received: 1 })
  assert.equal(saved.entries[0].text, gift.text)
  assert.ok(saved.entries[0].id)
  assert.deepEqual(saved.entries[1], page)
  assert.throws(() => readDiary('{"entries":null}'))
})

test('shared flower ownership, consent, replay protection and durable gift diary', (t) => {
  let now = Date.parse('2026-12-13T16:00:00Z')
  t.mock.method(Date, 'now', () => now)
  const path = join(tmpdir(), randomUUID() + '.sqlite')
  let room = createPairService(path)
  try {
    const run = (token, action = 'sync', data = {}) => room.execute({ token, stage: 0, action, ...data })
    const a = run(null, 'create', { role: 0 }).token
    const b = run(null, 'join', { code: run(a).invite }).token
    const beat = () => [a, b].map((token) => run(token, 'sync', { walking: true }))
    beat()
    assert.throws(() => run(a, 'pick'))
    run(a, 'move', { point: [1.62, 2.35] })
    for (let i = 0; i < 3; i++) {
      now += bloomTime
      beat()
      assert.throws(() => run(a, 'craft'))
      assert.equal(run(a, 'pick').basket.flowers, i + 1)
      assert.throws(() => run(a, 'pick'))
    }
    assert.deepEqual(run(b).basket, emptyBasket())
    assert.equal(run(a, 'craft').basket.bouquets, 1)
    assert.throws(() => run(a, 'craft'))
    const ask = () => run(a, 'giveFlowers', { note: ' 함께 걷자! ' }).proposal.id
    assert.throws(ask)
    run(a, 'move', { point: [-0.3, 0.45] })
    assert.throws(() => run(a, 'giveFlowers', { note: 'a'.repeat(121) }))
    const first = ask()
    assert.throws(() => run(a, 'accept', { id: first }))
    run(b, 'decline', { id: first })
    const second = ask()
    now += 6800
    beat()
    assert.throws(() => run(b, 'accept', { id: second }))
    assert.equal(run(a).basket.bouquets, 1)
    assert.equal(run(b).entries.length, 0)
    run(a, 'move', { point: [-1.5, -0.2] })
    run(b, 'move', { point: [0, -0.2] })
    run(a, 'sit')
    run(b, 'sit')
    const id = ask()
    const accepted = run(b, 'accept', { id })
    assert.deepEqual(accepted.outing.seats, [0, 1])
    assert.equal(accepted.outing.recipient, 1)
    assert.equal(accepted.moment.bouquetFrom, 0)
    assert.equal(accepted.basket.received, 1)
    assert.equal(accepted.entries[0].day, '2026.12.14')
    assert.equal(accepted.entries[0].author, 0)
    assert.match(accepted.entries[0].text, /“함께 걷자!”/)
    assert.throws(() => run(b, 'accept', { id }))
    room.close()
    room = createPairService(path)
    assert.deepEqual({ ...run(a).basket }, emptyBasket())
    assert.equal(run(b).basket.received, 1)
    assert.deepEqual(run(a).entries, accepted.entries)
  } finally {
    room.close()
    unlinkSync(path)
  }
})

test('catalog rows have unique slugs and can be recorded without changing legacy gift text', () => {
  const old = {
    entries: [{ id: 'before', text: '기존 선물' }],
    basket: { flowers: 1, bouquets: 2, received: 3 },
  }
  const book = readDiary(JSON.stringify(old))
  assert.deepEqual(book.basket, old.basket)
  assert.equal(book.garden, null)
  assert.equal(new Set(flowers.map((f) => f.id)).size, flowers.length)
  for (const flower of flowers) {
    assert.match(flower.id, /^[a-z]+(-[a-z0-9]+)*$/)
    assert.match(flower.color, /^#[0-9a-f]{6}$/i)
    assert.ok(Object.hasOwn(categories, flower.category))
    assert.equal(flowerById(flower.id), flower)
    const entry = bouquetMemory(defaultProfiles(), 0, 0, '2026.12.14', '', flower)
    assert.ok(validEntry(entry))
    for (const field of [flower.name, flower.meaning, flower.note])
      assert.ok(field.trim() && entry.text.includes(field))
    const saved = updateBasket(book, entry)
    assert.deepEqual(saved.entries[1], old.entries[0])
    assert.equal(saved.basket.bouquets, 1)
  }
  assert.equal(flowerById('unknown'), undefined)
})

test('a shared bed survives restarts, needs its partner and rewards both exactly once', (t) => {
  let now = Date.parse('2026-12-14T01:00Z')
  t.mock.method(Date, 'now', () => now)
  const path = join(tmpdir(), randomUUID() + '.sqlite')
  let service = createPairService(path)
  try {
    const run = (token, action = 'sync', args = {}) => service.execute({ token, action, stage: 0, ...args })
    const a = run(null, 'create', { role: 1 }).token
    const b = run(null, 'join', { code: run(a).invite }).token
    const c = run(null, 'create', { role: 0 }).token
    assert.throws(() => run(a, 'plant', { flowerId: 'unknown' }))
    const plant = run(a, 'plant', { flowerId: 'freesia' }).garden
    assert.equal(plant.planter, 1)
    const id = { plantId: plant.id }
    assert.deepEqual(run(b).garden, plant)
    assert.equal(run(c).garden, null)
    assert.throws(() => run(c, 'water', id))
    assert.throws(() => run(a, 'water', id))
    assert.throws(() => run(b, 'plant', { flowerId: 'red-rose' }))
    assert.throws(() => run(b, 'harvest', id))
    now += 86400000
    run(b, 'water', id)
    assert.throws(() => run(b, 'water', id))
    service.close()
    service = createPairService(path)
    now += growMs - 1
    assert.throws(() => run(a, 'harvest', id))
    now++
    const harvested = run(b, 'harvest', id)
    assert.equal(harvested.garden, null)
    assert.equal(harvested.entries.length, 1)
    assert.match(harvested.entries[0].text, /프리지아 · 당신의 시작을 응원합니다, 천진난만/)
    assert.throws(() => run(a, 'harvest', id))
    assert.equal(run(a).basket.flowers, 3)
    assert.equal(run(b).basket.flowers, 3)
    run(a, 'plant', { flowerId: 'freesia' })
    assert.throws(() => run(b, 'water', id))
    for (const token of [a, b]) run(token, 'sync', { walking: true })
    run(a, 'craft')
    run(a, 'move', { point: [0.3, 0.45] })
    assert.throws(() => run(a, 'giveFlowers', { flowerId: 'unknown' }))
    const invite = run(a, 'giveFlowers', { flowerId: 'freesia', note: '너를 응원해!' }).proposal
    assert.equal(run(b).proposal.flowerId, 'freesia')
    const accepted = run(b, 'accept', { id: invite.id })
    assert.equal(accepted.outing.flowerId, 'freesia')
    assert.match(
      accepted.entries[0].text,
      /프리지아 · 당신의 시작을 응원합니다, 천진난만\n새로운 출발이나 도전을 응원할 때\n“너를 응원해!”/,
    )
    assert.deepEqual(run(a).entries, accepted.entries)
    assert.equal(run(c).entries.length, 0)
  } finally {
    service.close()
    unlinkSync(path)
  }
})
