import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { circuit, swim, tentFabric, duckWake, butterflyFlight } from '../src/travel/islandMotion.ts'
import { coastRadius, bridgeV } from '../src/travel/travelCoast.ts'

test('ducks keep clear of sand, bridge and each other while facing their direction of travel', () => {
  for (let d = -2; d < circuit; d += 0.01) {
    const { u, v, angle } = swim(d)
    const next = swim(d + 0.001)
    assert.ok(v > bridgeV + 0.52)
    assert.ok(Math.hypot(u, v) - coastRadius('river', Math.atan2(v, u)) > 0.8)
    assert.ok((next.u - u) * Math.cos(angle) - (next.v - v) * Math.sin(angle) > 0.00099)
    for (const offset of [0.94, 1.88]) {
      const other = swim(d - offset)
      assert.ok(Math.hypot(other.u - u, other.v - v) > 0.5)
    }
  }
})

test('wake expands in place as the swimmer leaves and vanishes with reduced motion', () => {
  const scene = new T.Group(),
    duck = new T.Group()
  const wake = duckWake(scene, [duck])
  const rings = scene.getObjectByName('duck-wake')
  const a = new T.Matrix4(),
    b = new T.Matrix4()
  wake.update(0.2, false)
  const start = duck.position.clone()
  rings.getMatrixAt(0, a)
  wake.update(0.7, false)
  rings.getMatrixAt(0, b)
  assert.ok(start.distanceTo(duck.position) > 0.2)
  assert.deepEqual(a.elements.slice(12), b.elements.slice(12))
  const radius = (m) => new T.Vector3().setFromMatrixColumn(m, 0).length()
  assert.ok(radius(a) < radius(b))
  wake.update(0, true)
  assert.equal(rings.visible, false)
  wake.dispose()
})

test('fabric ripples between fixed edges and returns to its rest shape', () => {
  for (const side of [-1, 1]) {
    const panel = tentFabric(side)
    const pos = panel.geometry.attributes.position,
      initial = pos.array.slice()
    panel.update(1, 1)
    assert.notDeepEqual(pos.array, initial)
    for (let i = 0; i < pos.count; i++)
      if (Math.abs(pos.getX(i)) === 0.5 || Math.abs(pos.getZ(i)) === 0.5)
        assert.equal(pos.getY(i), initial[i * 3 + 1])
    panel.update(0, 0)
    assert.deepEqual(pos.array, initial)
    panel.geometry.dispose()
  }
})

test('butterflies perch on separate flowers and lift between them with mirrored wings', () => {
  const flowers = Array.from({ length: 13 }, (_, i) => new T.Vector3(i, 0.39, 0))
  const body = new T.Group(),
    wings = [new T.Group(), new T.Group()]
  const perchedX = []
  // 9.2s cycle with 0.34 perch pause and 3.7-cycle stagger between butterflies:
  // i=0 perches at t=0 (clock=0.0) and lifts at t=6 (clock=0.652);
  // i=1 perches at t=2.8 (clock=4.004) and lifts at t=0 (clock=3.7).
  const timings = [
    { perch: 0, flight: 6 },
    { perch: 2.8, flight: 0 },
  ]
  for (let i = 0; i < 2; i++) {
    butterflyFlight(timings[i].perch, i, flowers, body, wings)
    perchedX.push(body.position.x)
    const height = body.position.y
    butterflyFlight(timings[i].flight, i, flowers, body, wings)
    assert.ok(body.position.y > height + 0.32)
    assert.equal(wings[0].rotation.y, -wings[1].rotation.y)
  }
  assert.notEqual(perchedX[0], perchedX[1])
})
