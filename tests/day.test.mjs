import test from 'node:test'
import { strict as assert } from 'node:assert'
import { dialogue, periodAt } from '../src/day.ts'
test('a saved temperament changes the greeting independently of species', () => {
  const greet = (index, personality) => dialogue(0, index, 'day', false, 0, 0, personality)
  assert.equal(greet(1, '활발한'), greet(0, '활발한'))
  assert.notEqual(greet(0, '활발한'), greet(0, '차분한'))
})
test('local clock switches light at 06, 17, and 20', () => {
  for (const [hour, minute, want] of [
    [5, 59, 'night'],
    [6, 0, 'day'],
    [16, 59, 'day'],
    [17, 0, 'dusk'],
    [19, 59, 'dusk'],
    [20, 0, 'night'],
    [0, 0, 'night'],
  ]) {
    assert.equal(periodAt(new Date(2026, 11, 13, hour, minute).getTime()), want)
  }
})
test('dialogue distinguishes characters, locations, light and focus', () => {
  for (let i = 0; i < 2; i++) {
    const line = (stage, period, n = 0) => dialogue(stage, i, period, false, n, 0)
    assert.equal(new Set([0, 1, 2].map((s) => line(s, 'day'))).size, 3)
    assert.equal(new Set(['day', 'dusk', 'night'].map((p) => line(0, p, 1))).size, 3)
    assert.notEqual(dialogue(1, i, 'dusk', true, 0, 0), line(1, 'dusk'))
    assert.notEqual(line(0, 'day'), dialogue(0, 1 - i, 'day', false, 0, 0))
  }
})
