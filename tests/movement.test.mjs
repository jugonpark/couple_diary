import { test } from 'node:test'
import assert from 'node:assert/strict'
import { direction, destination } from '../src/travel/movement.ts'
import { limit } from '../src/pair.ts'

test('keyboard axes cancel, accept mixed bindings and keep diagonal speed constant', () => {
  const axis = (...codes) => direction(new Set(codes))
  assert.deepEqual(axis('KeyA', 'ArrowRight'), [0, 0])
  assert.deepEqual(axis('ArrowUp', 'KeyW'), [0, -1])
  assert.deepEqual(axis('KeyD', 'ArrowRight'), [1, 0])
  const [x, y] = axis('KeyA', 'ArrowDown')
  assert.ok(Math.abs(Math.hypot(x, y) - 1) < 1e-8)
  assert.equal(x, -y)
})

test('manual goals remain on dry ground with space for a stationary partner on every stage', () => {
  for (const stage of [0, 1, 2]) {
    for (const x of [-4, -1, 0, 1, 4]) {
      for (const y of [-3, 0.45, 1.1, 2, 5]) {
        const other = limit([x, y], stage)
        for (const from of [
          [-0.95, 0.45],
          [0.95, 0.45],
        ]) {
          const point = destination([x, y], other, from, stage)
          assert.deepEqual(limit(point, stage), point)
          assert.ok(Math.abs(point[0] - other[0]) >= 1.05)
        }
      }
    }
  }
})
