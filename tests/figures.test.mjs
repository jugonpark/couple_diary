import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import validator from 'gltf-validator'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createFigure } from '../tools/legacy/figures.ts'

const neutral = {
  x: 0,
  z: 0,
  dx: 0,
  dz: 0,
  dt: 1 / 60,
  moving: false,
  focus: false,
  face: 0,
  scale: 1,
  jump: 0,
  greeting: -1,
}
for (const [i, name] of ['bear', 'raccoon'].entries()) {
  test(name + ' is a valid, grounded GLB with independent moving parts and crossfades', async () => {
    const bytes = await readFile('tools/legacy/' + name + '.glb')
    const report = await validator.validateBytes(bytes)
    assert.equal(report.issues.numErrors + report.issues.numWarnings, 0)
    const data = await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
      '',
    )
    const head = data.scene.getObjectByName('HeadSurface')
    assert.equal(head.material.metalness, 0)
    assert.ok(head.material.roughness >= 0.88 && head.material.roughness <= 0.95)
    const crown = new T.Box3().setFromObject(head, true)
    const soles = new T.Box3().setFromObject(data.scene, true).min.y
    const proportion = (crown.max.y - crown.min.y) / (crown.min.y - soles)
    assert.ok(Math.abs(proportion - 1) < 0.12, 'head and visible body height should be similar')
    // Measure the central eye stripe on both sides, excluding the projecting cream muzzle.
    const { position: p, color: c } = head.geometry.attributes
    for (const side of [-1, 1]) {
      let ink = 0
      for (let k = 0; k < p.count; k++) {
        const x = side * p.getX(k),
          y = p.getY(k),
          z = p.getZ(k)
        if (x < 0.18 || x > 0.35 || y < -0.03 || y > 0.108 || z < 0.32) continue
        const skinZ = 0.55 * Math.sqrt(1 - (x / (i ? 0.704 : 0.678)) ** 2 - (y / (i ? 0.506 : 0.514)) ** 2)
        assert.ok(z - skinZ < 0.01, 'eye geometry should hug the cheek')
        if (c.getX(k) < 0.18) ink++
      }
      assert.ok(ink > 0, 'eye must be present')
    }
    const figure = createFigure(data, i)
    const bounds = new T.Box3().setFromObject(figure.root, true)
    assert.ok(Math.abs(bounds.min.y) < 1e-6)
    assert.ok(Math.abs(bounds.max.y - (i ? 2.1 : 2.22)) < 1e-5)
    data.scene.traverse((o) => {
      if (o.isMesh) {
        assert.ok(o.castShadow && o.receiveShadow)
        assert.equal(o.material.roughness, 0.94)
        assert.equal(o.material.metalness, 0)
      }
    })
    const action = (name) => figure.mixer.existingAction(data.animations.find((a) => a.name === name))
    for (let j = 0; j < 30; j++) figure.update(neutral)
    const moving = { ...neutral, moving: true, dx: -1 }
    const initial = figure.root.quaternion.clone()
    figure.update(moving)
    assert.ok(
      initial.angleTo(figure.root.quaternion) > 0 && initial.angleTo(figure.root.quaternion) < Math.PI / 2,
    )
    for (let j = 0; j < 5; j++) figure.update(moving)
    for (const clip of ['Idle', 'Walk']) {
      const weight = action(clip).getEffectiveWeight()
      assert.ok(weight > 0 && weight < 1)
    }
    for (let j = 0; j < 50; j++) figure.update(moving)
    assert.ok(new T.Vector3(0, 0, 1).applyQuaternion(figure.root.quaternion).x < -0.99)
    assert.equal(action('Walk').getEffectiveWeight(), 1)
    for (let j = 0; j < 20; j++) figure.update({ ...neutral, focus: true })
    assert.equal(action('Read').getEffectiveWeight(), 1)
    figure.root.traverse((o) => {
      if (!o.isMesh) return
      assert.equal(o.material.roughness, 0.94)
      assert.equal(o.material.metalness, 0)
    })
    figure.dispose()
  })
}
test('off-centre static mesh is scaled and grounded, bounces, turns and returns to rest', () => {
  const scene = new T.Group()
  const mesh = new T.Mesh(new T.BoxGeometry(2, 15, 3), new T.MeshStandardMaterial({ roughness: 0.05 }))
  mesh.position.set(7, -22, 19)
  scene.add(mesh)
  const f = createFigure({ scene, animations: [] }, 0)
  const b = new T.Box3().setFromObject(f.root, true)
  const center = b.getCenter(new T.Vector3())
  assert.ok(Math.abs(b.min.y) + Math.abs(center.x) + Math.abs(center.z) < 0.00001)
  assert.ok(!f.mixer)
  for (let i = 0; i < 9; i++) f.update({ ...neutral, moving: true, dz: 1 })
  assert.ok(f.root.position.y > 0.06)
  assert.ok(Math.abs(f.root.children[0].rotation.z) > 0.03)
  f.update({ ...neutral, greeting: 0.41 })
  assert.ok(f.root.position.y > 0.5)
  assert.ok(Math.abs(f.root.children[0].rotation.y) > 3)
  f.update({ ...neutral, jump: 1 })
  assert.ok(f.root.position.y > 0.7)
  for (let j = 0; j < 80; j++) f.update(neutral)
  assert.ok(f.root.position.y < 0.0001)
  f.dispose()
})
test('empty scenes trigger the fallback path', () => {
  assert.throws(() => createFigure({ scene: new T.Group(), animations: [] }, 0))
})
