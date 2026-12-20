import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { footfalls, meadow } from '../src/characters/footfall.ts'

test('steps follow actual travel for both walkers, skip jumps and clear when resting or motion is reduced', () => {
  const scene = new T.Scene()
  const fx = footfalls(scene)
  const dust = scene.children[0]
  for (const i of [0, 1]) {
    for (let j = 0; j <= 4; j++) fx.track(i, j * 0.15, 0.13, i * 6, 0.05, true)
  }
  fx.update(0.05, true)
  assert.equal(dust.count, 5)
  fx.track(0, 4, 0.13, 0, 0.05, true)
  fx.track(1, 0.6, 0.13, 6, 0.05, false)
  fx.update(0.5, true)
  assert.equal(dust.count, 0)
  fx.track(0, 4.6, 0.13, 0, 0.05, true)
  fx.update(0.01, false)
  assert.equal(dust.visible, false)
})

test('only nearby stems bend and recover their exact starting matrix', () => {
  const m = meadow()
  const mesh = new T.InstancedMesh(new T.SphereGeometry(), new T.MeshBasicMaterial(), 2)
  const base = [1, 6].map((x, i) => {
    const matrix = new T.Matrix4().makeTranslation(x, 0, 5)
    mesh.setMatrixAt(i, matrix)
    m.add(x, 5, i, i + 1)
    return [matrix, new T.Color()]
  })
  const start = mesh.instanceMatrix.array.slice()
  const feet = [{ x: 0.5, z: 5, dx: 1, dz: 0, speed: 1 }]
  m.update(mesh, base, feet, 0.05, true)
  assert.notDeepEqual(mesh.instanceMatrix.array.slice(0, 16), start.slice(0, 16))
  assert.deepEqual(mesh.instanceMatrix.array.slice(16), start.slice(16))
  for (let i = 0; i < 120; i++) m.update(mesh, base, [], 1 / 60, true)
  assert.deepEqual(mesh.instanceMatrix.array, start)
  m.update(mesh, base, feet, 0.05, true)
  m.update(mesh, base, feet, 0.05, false)
  assert.deepEqual(mesh.instanceMatrix.array, start)
})
