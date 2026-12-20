import test from 'node:test'
import assert from 'node:assert/strict'
import { coastRadius, bridgeV } from '../src/travel/travelCoast.ts'
import { islandRoute, islandTarget } from '../src/travel/islandWalk.ts'
import { limit } from '../src/pair.ts'
import { sites } from '../src/travel/trails.ts'
import { groves } from '../src/travel/scenery.ts'

for (const [stage, kind] of ['park', 'river', 'beach'].entries()) {
  test(kind + ' reaches every coast sector alone and hand in hand without stamps', () => {
    for (const width of [0, 0.66]) {
      for (let n = 0; n < 32; n++) {
        const a = (n * Math.PI) / 16
        const target = [20 * Math.cos(a), 20 * Math.sin(a)]
        const route = islandRoute([0, 0.45], target, stage, width)
        const end = route.at(-1)
        assert.deepEqual(end, islandTarget(target, stage, width))
        assert.ok(Math.hypot(...end) > coastRadius(kind, a) - 1.6)
        for (let k = 1; k < route.length; k++) {
          const [x, z] = route[k - 1],
            [u, v] = route[k]
          for (let i = 0; i <= 100; i++)
            for (const side of width ? [-0.51, 0.51] : [0]) {
              const p = [x + ((u - x) * i) / 100 + side, z + ((v - z) * i) / 100]
              assert.deepEqual(limit(p, stage), p)
            }
        }
      }
    }
  })
  test(kind + ' keeps unlocked walking edges, quest sites and tree roots on land', () => {
    const clearance = ([u, v]) => coastRadius(kind, Math.atan2(v, u)) - Math.hypot(u, v)
    for (const count of [0, 1, 3])
      for (let i = -5; i <= 240; i++)
        for (const u of [-14, 14]) {
          const p = limit([u, i / 20], stage, count)
          assert.ok(clearance(p) > 0.38, kind + ' ' + p)
        }
    for (const { point, need } of sites) {
      assert.deepEqual(limit(point, stage, need), point)
      assert.ok(clearance(point) > 1)
    }
    for (const p of groves[stage]) assert.ok(clearance(p) > 0.75)
  })
}
test('the bridge stays offshore and the lighthouse path clears the water', () => {
  for (let i = 0; i < 720; i++) {
    const a = (i * Math.PI) / 360
    assert.ok(coastRadius('river', a) * Math.sin(a) > bridgeV + 1.5)
    assert.ok(coastRadius('beacon', a) > 7.7)
  }
})
