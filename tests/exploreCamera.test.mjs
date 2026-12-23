import test from 'node:test'
import assert from 'node:assert/strict'
import { exploreCamera } from '../src/travel/exploreCamera.ts'
import { limit } from '../src/pair.ts'
test('travel camera rests through small motions and keeps similar lag at 30 and 144 fps', () => {
  const run = (fps) => {
    const cam = exploreCamera()
    let at = cam.follow(0.25, 0.42, 1 / fps, 5, 10, false)
    assert.deepEqual(at, [0, 0])
    for (let i = 1; i <= fps * 2; i++) at = cam.follow((-4 * i) / fps, (3 * i) / fps, 1 / fps, 5, 10, false)
    const moving = at
    for (let i = 0; i < fps; i++) at = cam.follow(-8, 6, 1 / fps, 5, 10, false)
    assert.ok(Math.abs(at[0] + 7.56) < 0.002 && Math.abs(at[1] - 5.42) < 0.002)
    cam.reset()
    assert.deepEqual(cam.follow(1, 1, 1 / fps, 6, 10, true), [0, 0])
    return moving
  }
  const a = run(30),
    b = run(144)
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.1)
})
test('all three islands allow exploration before collecting stamps', () => {
  for (let stage = 0; stage < 3; stage++) {
    assert.deepEqual(limit([-9, 2], stage), [-9, 2])
    const points =
      stage === 2
        ? [
            [9, 2],
            [0, -4.5],
            [0, 9],
            [-6, -3.5],
          ]
        : stage === 1
          ? [
              [9, 2],
              [0, -4.2],
              [0, 12],
              [-6, -1.8],
            ]
          : [
              [9, 2],
              [0, -6],
              [0, 12],
              [-6, -4],
            ]
    for (const point of points) {
      for (const stamps of [0, 1, 3]) assert.deepEqual(limit(point, stage, stamps), point)
    }
  }
  // Han River keeps characters south of the riverside railing; Beach keeps them out of the sea and off the road.
  assert.ok(limit([0, -6], 1)[1] > -5.1)
  assert.ok(limit([0, -6], 2)[1] > -5.1)
  assert.ok(limit([0, 12], 2)[1] < 9.5)
})

import { meetingPoint, walkTo } from '../src/travel/nearby.ts'
test('approaching a partner and holding hands stay at the explored edge', () => {
  for (const other of [
    [-10, 2],
    [0, 11.5],
  ]) {
    const p = walkTo('approach', 1, [-1, 0], other, null, 3)
    assert.equal(p[1], other[1])
    assert.ok(Math.abs(other[0] - p[0]) < 1.4)
    const [u, v] = meetingPoint(other, p, 1, 3)
    assert.ok(Math.abs(u - other[0]) < 1)
    for (const dx of [-0.87, 0.87]) assert.deepEqual(limit([u + dx, v], 1, 3), [u + dx, v])
  }
})
