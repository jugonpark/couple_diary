import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, update, traveler, wallet } from '../src/game.ts'
import { grow } from '../src/growth.ts'
import { defaultProfiles } from '../src/pair.ts'

test('restored travel XP advances independently without minting currency', () => {
  const now = Date.now()
  const fresh = { ...initial(now), travelXp: 145 }
  assert.deepEqual(traveler(fresh), { level: 3, progress: 45 })
  assert.equal(wallet(fresh).earned, 0)
  const earned = update(fresh, { type: 'lifeReward', stars: 10 }, now)
  assert.deepEqual(traveler(earned), { level: 4, progress: 5 })
  assert.equal(wallet(earned).earned, 10)
  assert.deepEqual(traveler({ ...fresh, stars: 180 }), { level: 3, progress: 45 })
  const rich={...fresh,stars:180}
  const bought=update(rich,{type:'buy',item:'beret'},now)
  assert.equal(bought.stars,130)
  assert.equal(bought.travelXp,145)
  assert.equal(update(bought,{type:'lifeReward',stars:20},now).travelXp,155)
})
test('restored memory points stack with new care and do not double-count restored entries', () => {
  const p = defaultProfiles()[0]
  assert.equal(grow(p, [], '2026.12.20', 3, [], 12).points, 15)
  assert.equal(
    grow(p, [{ kind: '일기', day: '2026.12.20', text: '기억' }], '2026.12.20', 4, [], 12).points,
    16,
  )
})
