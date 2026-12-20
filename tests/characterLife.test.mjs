import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blinkAt, characterLife } from '../src/characters/characterLife.ts'
import { species } from '../src/pair.ts'

test('eyes close quickly, reopen more slowly when sleepy and occasionally blink twice', () => {
  assert.equal(blinkAt(0, false), 0)
  assert.equal(blinkAt(0.09, false), 1)
  assert.equal(blinkAt(0.23, false), 0)
  assert.ok(blinkAt(0.23, true) > 0)
  assert.equal(blinkAt(8.29, false), 1)
  assert.equal(blinkAt(8.47, false), 0)
  assert.equal(blinkAt(8.62, false), 1)
})

test('gaze follows a passing partner and relaxes without a target across all species', () => {
  for (const id of species) {
    const update = characterLife(id)
    let t = 0
    const tick = (dx, dt = 1 / 60) => update((t += dt), dt, 'fond', dx, true, 0, false)
    const right = tick(1.5, 0.5)
    assert.ok(right.look > 0)
    assert.ok(tick(-1.5).look > 0)
    assert.ok(tick(-1.5, 0.5).look < 0)
    assert.ok(Math.abs(tick(undefined, 0.75).look) < 0.001)
  }
})

test('moods affect face and posture, and walking motion resets on dedicated poses or reduced motion', () => {
  const sample = (m) => characterLife('cat')(1, 1, m, 2, true, 0, false)
  assert.ok(sample('bright').smile > sample('peaceful').smile)
  assert.ok(sample('sleepy').height < sample('peaceful').height)
  assert.ok(sample('sleepy').blink > sample('gentle').blink)
  assert.ok(Math.abs(sample('fond').lean) > Math.abs(sample('peaceful').lean))
  for (const id of species) {
    const update = characterLife(id)
    const a = update(1, 0.2, 'fond', 1, false, 1, false)
    const b = update(1.2, 0.2, 'fond', 1, false, -1, false)
    assert.ok(a.ear > b.ear && a.tail > b.tail)
    assert.ok(Object.values(update(1.3, 0.1, 'fond', 1, true, 1, true)).every((v) => v === 0))
  }
})

for (const [id, peak] of [['bear', 2.39], ['raccoon', 0.99]]) test(id + ' keeps the painted eye opening between blinks in every mood', () => {
  for (const mood of ['gentle', 'peaceful', 'bright', 'fond', 'sleepy']) {
    const update = characterLife(id)
    const blink = (time) => update(time, 1 / 60, mood, 1, true, 0, false).blink
    assert.equal(blink(peak - 0.5), 0)
    assert.equal(blink(peak), 1)
    assert.equal(blink(peak + 0.4), 0)
  }
})
