import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultProfiles, limit } from '../src/pair.ts'
import { islandRoute } from '../src/travel/islandWalk.ts'
import { groves, fireSite } from '../src/travel/scenery.ts'
import { sceneAt } from '../src/moments.ts'
import { dialogue } from '../src/day.ts'

test('fast movement between opposite edges clears travel trees and fire', () => {
  for (const [stage, trees] of groves.entries()) {
    for (let y = -1; y <= 6; y += 0.1) {
      const a = limit([-10, y], stage),
        b = limit([10, 5 - y], stage)
      const path = islandRoute(a, b, stage)
      assert.deepEqual(path.at(-1), b)
      for (let k = 1; k < path.length; k++)
        for (let p = 0; p <= 1; p += 0.01) {
          const [u, v] = path[k - 1].map((x, i) => x + (path[k][i] - x) * p)
          for (const [x, z] of trees) assert.ok(Math.hypot(u - x, v - z) >= 1.4)
          if (stage === 2) assert.ok(Math.hypot(u - fireSite[0], v - fireSite[1]) >= 1.3)
        }
    }
  }
})
test('four seasonal greetings and alternating conversations per destination', () => {
  const seasons = ['봄', '여름', '가을', '겨울']
  for (let stage = 0; stage < 3; stage++) {
    for (let actor = 0; actor < 4; actor++) {
      const greet = (season, n) => dialogue(stage, actor, 'day', false, n, 0, '차분한', season)
      assert.equal(new Set(seasons.map((s) => greet(s, 0))).size, 4)
      for (const season of seasons.slice(1))
        for (let n = 0; n < 12; n++) assert.doesNotMatch(greet(season, n), /벚꽃|꽃잎|분홍 눈/)
    }
    for (const seed of [0, 1]) {
      const scripts = seasons.map((season) =>
        [2, 4, 7].map((age) => sceneAt('talk', age, stage, defaultProfiles(), seed, season).line),
      )
      for (const script of scripts) assert.equal(new Set(script.filter(Boolean)).size, 3)
      assert.equal(new Set(scripts.map((s) => s.join(' '))).size, 4)
    }
  }
})
