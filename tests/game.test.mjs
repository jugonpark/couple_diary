import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, update, dateKey, restore, key } from '../src/game.ts'

const noon = new Date(2026, 11, 13, 12).getTime()
const go = (state, type, extra = {}, at = noon) => update(state, { type, ...extra }, at)
test('one reward per task, snapshot on the third activity only', () => {
  let g = initial(noon)
  for (let id = 0; id < 3; id++) {
    g = go(g, 'check', { id })
    assert.equal(go(g, 'check', { id }), g)
    assert.equal(g.queue.length, id === 2 ? 1 : 0)
  }
  assert.deepEqual([g.gauge, g.stars], [45, 30])
  g = go(g, 'add', { text: ' 산책 ' })
  g = go(g, 'check', { id: g.serial })
  assert.equal(g.queue.length, 1)
  assert.equal(g.queue[0].tasks.length, 3)
  assert.equal(g.queue[0].reason, '일일 목표 달성')
})
test('25 minute focus survives pause and completion only grants once', () => {
  let g = go(initial(noon), 'start')
  assert.equal(g.end, noon + 1500000)
  g = go(g, 'pause', {}, noon + 60000)
  assert.equal(g.remaining, 1440000)
  g = go(g, 'start', {}, noon + 70000)
  g = go(g, 'tick', {}, g.end)
  assert.equal(g.stars, 30)
  assert.equal(g.seconds, 1500)
  assert.equal(g.gauge, 25)
  assert.equal(go(g, 'tick', {}, noon + 1600000), g)
})
test('a daily snapshot and an arrival on the same reward keep the correct places', () => {
  let g = initial(noon)
  for (let i = 0; i < 3; i++) g = go(g, 'test')
  for (let id = 0; id < 3; id++) g = go(g, 'check', { id })
  // The second task unlocked the river. Finish this pending arrival first.
  assert.deepEqual(
    g.queue.map((s) => s.stage),
    [1, 1],
  )
  g = initial(noon)
  for (let i = 0; i < 2; i++) g = go(g, 'test')
  for (let id = 0; id < 2; id++) g = go(g, 'check', { id })
  g = go(go(g, 'toggle'), 'start')
  g = go(g, 'tick', {}, g.end)
  assert.deepEqual(
    g.queue.map((s) => s.stage),
    [0, 1],
  )
  assert.deepEqual([g.stars, g.gauge], [50, 5])
  const shot = { id: g.queue[0].id, image: 'data' }
  g = go(g, 'shot', shot)
  assert.equal(go(g, 'shot', shot), g)
  assert.equal(g.photos.length, 1)
})
test('cycling through all stages carries overflow, cheat adds no stars', () => {
  let g = go(initial(noon), 'check', { id: 0 })
  for (let i = 0; i < 12; i++) g = go(g, 'test')
  assert.deepEqual(
    g.queue.map((s) => s.stage),
    [1, 2, 0],
  )
  assert.equal(g.stars, 10)
  assert.equal(g.gauge, 15)
})
test('restoring after midnight assigns elapsed timers to their completion day', () => {
  const tomorrow = noon + 86400000
  let g = go(initial(noon), 'check', { id: 0 })
  g = go(g, 'check', { id: 1 })
  g = go(g, 'start')
  globalThis.localStorage = { getItem: (k) => (k === key ? JSON.stringify(g) : null) }
  const restored = restore(tomorrow)
  assert.equal(restored.day, dateKey(tomorrow))
  assert.equal(restored.sessions, 0)
  assert.equal(restored.todos.length, 1)
  assert.equal(restored.queue[0].day, dateKey(noon))
  assert.equal(restored.queue[0].sessions, 1)
  assert.equal(restored.stars, 50)
})
test('reset and empty task cannot earn rewards', () => {
  let g = initial(noon)
  assert.equal(go(g, 'add', { text: '   ' }), g)
  g = go(go(go(g, 'toggle'), 'start'), 'reset')
  assert.equal(go(g, 'tick', {}, noon + 10000).stars, 0)
  assert.equal(g.remaining, 10000)
})
