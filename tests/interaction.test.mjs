import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { createPairService } from '../server/pair.ts'
import { affectionLevel, friendship, initial, update, wallet } from '../src/game.ts'

test('care is personal, once per kind per day, and survives rollover without sharing', () => {
  const time = new Date(2026, 11, 14, 12).getTime()
  let game = initial(time)
  const doCare = (kind, at = time) => (game = update(game, { type: 'care', kind, friend: '0-bear' }, at))
  for (const k of ['pet', 'snack', 'hello', 'journal']) {
    doCare(k)
    doCare(k)
  }
  assert.equal(friendship(game, '0-bear').total, 4)
  assert.equal(affectionLevel(4), 2)
  assert.equal(friendship(game, '1-bear').total, 0)
  assert.deepEqual(wallet(game), wallet(initial(time)))
  doCare('pet', time + 86400000)
  assert.equal(friendship(game, '0-bear').total, 5)
  assert.deepEqual(friendship(game, '0-bear').done, ['pet'])
})

test('invites require two walkers, a matching id and the right responder; timeouts, cancellation and exit release both', (t) => {
  let now = Date.parse('2026-12-14T02:00Z')
  t.mock.method(Date, 'now', () => now)
  const s = createPairService(':memory:')
  try {
    const run = (token, action = 'sync', data = {}) => s.execute({ token, stage: 0, action, ...data })
    const a = run(null, 'create', { role: 0 }).token
    const b = run(null, 'join', { code: run(a).invite }).token
    const ask = () => run(a, 'moment', { moment: 'hold' }).proposal.id
    const beat = () => [a, b].map((token) => run(token, 'sync', { walking: true }))
    run(a, 'sync', { walking: true })
    assert.throws(ask)
    beat()
    const before = run(b, 'move', { point: [1.8, 1.1] }).positions
    assert.deepEqual(run(a, 'hug').positions, before)
    const id = ask()
    assert.equal(run(b).moment, null)
    assert.deepEqual(run(b).positions, before)
    assert.throws(() => run(a, 'accept', { id }))
    assert.throws(() => run(b, 'withdraw', { id }))
    assert.throws(() => run(b, 'accept', { id: 'old' }))
    assert.throws(ask)
    run(b, 'decline', { id })
    const newId = ask()
    assert.throws(() => run(b, 'accept', { id }))
    run(a, 'withdraw', { id: newId })
    const expired = ask()
    for (let n = 0; n < 5; n++) {
      now += 4000
      beat()
    }
    assert.equal(run(a).proposal, null)
    assert.throws(() => run(b, 'accept', { id: expired }))
    const start = () => run(b, 'accept', { id: ask() }).moment.id
    const momentId = start()
    run(b, 'stopMoment', { momentId })
    assert.equal(run(a).moment, null)
    start()
    run(b, 'sync', { walking: false })
    assert.equal(run(a).moment, null)
    beat()
    start()
    now += 6600
    assert.equal(beat()[0].moment, null)
    assert.equal(run(a).bond.total, 0)
    assert.deepEqual(run(a, 'move', { point: [-1.4, 0.3] }).positions[0], [-1.4, 0.3])
  } finally {
    s.close()
  }
})
test('only both completed heartbeats grant a shared reward, once a Seoul day across SQLite restarts', (t) => {
  const file = join(tmpdir(), randomUUID() + '.sqlite')
  let now = Date.parse('2026-12-14T14:59:40Z')
  t.mock.method(Date, 'now', () => now)
  let s = createPairService(file)
  try {
    const run = (token, action = 'sync', data = {}) => s.execute({ token, action, stage: 0, ...data })
    const a = run(null, 'create', { role: 1 }).token
    const b = run(null, 'join', { code: run(a).invite }).token
    const sync = (token) => run(token, 'sync', { walking: true })
    function finish() {
      sync(a)
      sync(b)
      const id = run(a, 'moment', { moment: 'wave' }).proposal.id
      run(b, 'accept', { id })
      now += 5000
      const before = sync(a).bond.total
      const total = sync(b).bond.total
      assert.equal(sync(a).bond.total, total)
      return [before, total]
    }
    assert.deepEqual(finish(), [0, 1])
    assert.deepEqual(finish(), [1, 1])
    s.close()
    s = createPairService(file)
    assert.deepEqual(run(b).bond, { total: 1, today: ['wave'] })
    now += 11000
    assert.deepEqual(run(a).bond, { total: 1, today: [] })
    assert.deepEqual(finish(), [1, 2])
  } finally {
    s.close()
    unlinkSync(file)
  }
})
