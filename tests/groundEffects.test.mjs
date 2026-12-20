import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Matrix4 } from 'three'
import { groundEffects } from '../src/travel/groundEffects.ts'

test('each walker accumulates distance independently and alternates paws without teleport trails', () => {
  const land = new Group()
  const fx = groundEffects(land, 'sand', 2)
  const marks = land.children[1]
  fx.step(0, 0.21, 0, 0.21, 0)
  fx.step(1, 0.21, 1, 0.21, 0)
  fx.step(1, 4, 1, 3.79, 0)
  fx.begin(0.1, false, false)
  assert.equal(marks.count, 0)
  fx.step(0, 0.42, 0, 0.21, 0)
  fx.step(0, 0.84, 0, 0.42, 0)
  fx.begin(0.2, false, false)
  assert.equal(marks.count, 2)
  const m = new Matrix4()
  marks.getMatrixAt(0, m)
  const left = m.elements[14]
  marks.getMatrixAt(1, m)
  assert.ok(left * m.elements[14] < 0)
  fx.begin(4, false, false)
  assert.equal(marks.count, 2)
  fx.begin(5.2, false, false)
  assert.equal(marks.count, 0)
  fx.dispose()
  assert.equal(land.children.length, 0)
})

test('rain washes away tracks early and only recent impacts leave rings', () => {
  const land = new Group()
  const fx = groundEffects(land, 'snow', 2)
  const [rings, marks] = land.children
  fx.step(1, 0, 0.41, 0, 0.41)
  fx.begin(0.2, false, true)
  fx.impact(0, 0, 0.1)
  fx.impact(1, 1, 0.4)
  assert.equal(rings.count, 1)
  assert.equal(marks.count, 1)
  fx.begin(1.7, false, true)
  assert.equal(marks.count, 0)
  assert.equal(rings.count, 0)
  fx.dispose()
})
