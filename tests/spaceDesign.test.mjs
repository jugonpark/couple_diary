import test from 'node:test'
import assert from 'node:assert/strict'
import { foragePoint, forageWindowMs, nearbySite } from '../src/travel/trails.ts'
import { species } from '../src/travel/wildlife.ts'
import { islandTarget } from '../src/travel/islandWalk.ts'
import { conflict, positions, renovate } from '../src/shop/interior.ts'
import { newHome } from '../src/home/home.ts'
import { getStageCulinary } from '../src/cooking/campDinner.ts'

test('inland rewards, including rare variants, stay local to their habitat', () => {
  for (const s of species.filter((s) => !s.fish && s.stage !== 2))
    assert.doesNotMatch(s.name + s.hint, /조개|소라|재첩|바지락|담치|꼬막/)
})

test('forage rotations and ingredient approaches stay accessible on all maps', () => {
  for (let stage = 0; stage < 3; stage++) {
    for (let i = 0; i < 96; i++) {
      const now = i * forageWindowMs
      for (let slot = 0; slot < 3; slot++) {
        const p = foragePoint(stage, slot, now)
        assert.deepEqual(islandTarget(p, stage), p)
        assert.ok(nearbySite(stage, 4 + slot, p, now))
      }
    }
    const cfg = getStageCulinary(stage)
    for (const {
      mapPosition: [x, z],
    } of cfg.spots) {
      const [a, b] = islandTarget([x, z + 0.64], stage)
      assert.ok(Math.hypot(a - x, b - z) < 0.92)
    }
  }
})

test('default expansion leaves doorways clear and new placements respect the thresholds', () => {
  const h = newHome()
  renovate(h, { type: 'expand' }, [])
  const plan = positions(h)
  for (const s of plan) assert.equal(conflict(s, plan, true), undefined)
  const lamp = { item: 'lamp', room: 'living', x: 7.1, z: 0, turn: 0 }
  assert.match(conflict(lamp, [], true), /방문/)
  assert.match(conflict({ ...lamp, x: 0, z: 2.8 }, [], true), /현관/)
})
