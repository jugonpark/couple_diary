import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  available,
  bloomTime,
  interact,
  outing,
  walkTo,
  meetingPoint,
  togetherHere,
  canPick,
} from '../src/travel/nearby.ts'
import { limit, startPoints } from '../src/pair.ts'
import { createPairService } from '../server/pair.ts'

test('flowers are within walking range on all three stages, and only grow back after 15 seconds', () => {
  for (const stage of [0, 1, 2]) {
    const state = outing()
    const [a, b] = startPoints()
    const p = walkTo('garden', stage, a, b, null)
    assert.deepEqual(limit(p, stage), p)
    assert.ok(canPick(stage, p))
    assert.equal(interact(state, 0, 'pick', stage, a, 0), false)
    assert.equal(interact(state, 0, 'pick', stage, p, 0), true)
    assert.equal(interact(state, 1, 'pick', stage, p, bloomTime - 1), false)
    assert.equal(interact(state, 1, 'pick', stage, p, bloomTime), true)
  }
})
test('meeting moves as little as possible and keeps both cutouts on land', () => {
  for (const stage of [0, 1, 2]) {
    for (const other of [limit([-5, 2], stage), limit([5, 1.2], stage), [0, 0]]) {
      const p = walkTo('approach', stage, [-1, 0], other, null)
      assert.ok(togetherHere(p, other))
      const [u, v] = meetingPoint(p, other, stage)
      for (const d of [-0.87, 0.87]) assert.deepEqual(limit([u + d, v], stage), [u + d, v])
    }
  }
  assert.deepEqual(meetingPoint([-1, 1.1], [0.2, 1.1], 0), [-0.4, 1.1])
})
test('shared seating, movement, picking, invitations and stage changes obey room and distance rules', () => {
  const service = createPairService(':memory:')
  try {
    const run = (token, action = 'sync', data = {}) => service.execute({ token, action, stage: 0, ...data })
    const a = run(null, 'create', { role: 0 }).token,
      b = run(null, 'join', { code: run(a).invite }).token
    assert.throws(() => run(a, 'sit'))
    for (const token of [a, b]) run(token, 'sync', { walking: true })
    assert.throws(() => run(a, 'moment', { moment: 'hold', nearby: true }))
    assert.throws(() => run(a, 'pick'))
    assert.throws(() => run(b, 'sit'))
    run(a, 'move', { point: [-2, -0.23] })
    run(b, 'move', { point: [-0.71, -0.23] })
    run(a, 'sit')
    run(b, 'sit')
    assert.deepEqual(run(b).outing.seats, [0, 1])
    assert.deepEqual(available(0, run(a).positions, 0, run(a).outing, Date.now(), true), ['stand'])
    assert.throws(() => run(a, 'moment', { moment: 'hug', nearby: true }))
    run(a, 'stand')
    run(b, 'move', { point: [-0.71, -0.22] })
    const invitation = run(a, 'moment', { moment: 'hold', nearby: true }).proposal
    assert.equal(run(a).moment, null)
    assert.throws(() => run(a, 'accept', { id: invitation.id }))
    assert.throws(() => run(b, 'sit'))
    run(b, 'accept', { id: invitation.id })
    assert.ok(run(a).moment.nearby)
    run(a, 'move', { point: [1, 2.2] })
    assert.equal(run(b).moment, null)
    run(a, 'pick')
    run(b, 'move', { point: [2.14, 2.18] })
    assert.equal(run(b).outing.flower.role, 0)
    assert.throws(() => run(b, 'pick'))
    run(a, 'trip')
    assert.deepEqual(run(b).outing, outing())
    assert.throws(() => run(a, 'sit', { stage: 1 }))
  } finally {
    service.close()
  }
})
