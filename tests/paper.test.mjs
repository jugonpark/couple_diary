import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createPaper, groundShadow, measurePaper } from '../src/characters/paper.ts'
import { duration, sceneAt } from '../src/moments.ts'
import { defaultProfiles } from '../src/pair.ts'

function fixture() {
  const pixels = new Uint8ClampedArray(10 * 20 * 4)
  for (let y = 2; y <= 17; y++) {
    for (let x = 1; x <= (y === 10 ? 9 : 6); x++) pixels[4 * (10 * y + x) + 3] = 255
  }
  const bounds = measurePaper(10, 20, pixels)
  const camera = new T.OrthographicCamera(-5, 5, 5, -5, 0.1, 100)
  camera.position.set(14, 14, 14)
  camera.lookAt(0, 0, 0)
  const doll = createPaper({ map: new T.Texture(), bounds }, 2, camera, new T.Texture())
  return { doll, camera, bounds }
}
const rest = {
  dt: 1 / 60,
  time: 0,
  moving: false,
  heading: 0,
  focus: false,
  jump: 0,
  scale: 1,
  greeting: -1,
}
test('paper pivots at opaque soles, not the tail or transparent padding', () => {
  const { doll, camera, bounds } = fixture()
  assert.equal(bounds.u, 0.4)
  assert.ok(Math.abs(bounds.v - 0.1) < 1e-6)
  assert.equal(doll.mesh.material.alphaTest, 0.5)
  assert.ok(doll.mesh.material.transparent && !doll.mesh.material.toneMapped)
  const normal = new T.Vector3(0, 0, 1).applyQuaternion(doll.root.quaternion)
  assert.ok(normal.dot(camera.position.clone().setY(0).normalize()) > 0.999)
  const floor = new T.Vector3()
  // Interpolate the base corner with the true PNG coordinates.
  const points = doll.mesh.geometry.attributes.position
  floor.set(points.getX(2) + 0.4 * 1.25, points.getY(2) + 0.1 * 2.5, 0)
  doll.update({ ...rest, scale: 1.016 })
  assert.ok(doll.mesh.localToWorld(floor).length() < 1e-6)
  doll.dispose()
})
test('walking turns the artwork, hops and leans without changing the other member', () => {
  const { doll } = fixture()
  const { doll: other } = fixture()
  for (let n = 0; n < 12; n++) doll.update({ ...rest, moving: true, heading: -1 })
  assert.equal(doll.mesh.scale.x, -1)
  assert.equal(other.mesh.scale.x, 1)
  assert.ok(doll.root.position.y > 0)
  assert.ok(Math.abs(doll.mesh.parent.rotation.z) > 0.01)
  for (let n = 0; n < 12; n++) doll.update({ ...rest, moving: true, heading: 1 })
  assert.equal(doll.mesh.scale.x, 1)
  doll.dispose()
  other.dispose()
})
test('pauses, focus, single-frame corrections and drift never reset the last deliberate turn', () => {
  const { doll } = fixture()
  const face = (change) => doll.update({ ...rest, ...change }).art.turnScale
  for (let i = 0; i < 15; i++) face({ moving: true, heading: -1 })
  for (let i = 0; i < 120; i++) assert.equal(face({}), -1)
  for (const change of [{ focus: true }, { pose: 'sleep' }, { greeting: 0.3 }, { jump: 1 }]) {
    assert.equal(face(change), -1)
  }
  assert.equal(face({ moving: true, heading: 3, dt: 0.1 }), -1)
  for (let i = 0; i < 120; i++) assert.equal(face({ moving: true, heading: i % 2 ? 1 : -1 }), -1)
  for (let i = 0; i < 60; i++) assert.equal(face({ moving: true, heading: 0.12 }), -1)
  for (let i = 0; i < 8; i++) assert.equal(face({ moving: true, heading: 0.23 }), -1)
  for (let i = 0; i < 12; i++) face({ moving: true, heading: 1 })
  assert.equal(face({}), 1)
  doll.dispose()
})
test('each lap has just two full-width turns on all three routes at 30, 60 and 120 fps', () => {
  const profiles = defaultProfiles()
  for (const fps of [30, 60, 120])
    for (const stage of [0, 1, 2])
      for (const name of ['walk', 'run']) {
        const { doll } = fixture()
        let last = 1,
          turns = 0,
          prev = -0.95
        for (let n = 0; n <= fps * duration[name]; n++) {
          const cue = sceneAt(name, n / fps, stage, profiles, 0)
          const x = T.MathUtils.lerp(-0.95, cue.target(0)[0], cue.approach * (1 - cue.release))
          const speed = (x - prev) * fps
          prev = x
          const { art } = doll.update({
            ...rest,
            dt: 1 / fps,
            moving: true,
            running: name === 'run',
            heading: cue.steering ? speed : 0,
          })
          assert.equal(Math.abs(art.turnScale), 1)
          if (art.turnScale !== last) turns++
          last = art.turnScale
        }
        assert.equal(turns, name === 'walk' ? 2 : 4, [fps, stage, name].join('/'))
        assert.equal(last, 1)
        doll.dispose()
      }
})
test('greeting and reward jumps shrink and soften contact shadows, reading shows the book', () => {
  const { doll } = fixture()
  for (const m of [{ greeting: 0.345 }, { jump: 1 }]) {
    const { lift, motion } = doll.update({ ...rest, ...m })
    assert.equal(motion, 'jump')
    assert.ok(lift > 0.5)
    assert.ok(groundShadow(lift).opacity < groundShadow(0).opacity)
    assert.ok(groundShadow(lift).radius < groundShadow(0).radius)
  }
  for (let n = 0; n < 30; n++) doll.update({ ...rest, focus: true })
  assert.ok(doll.book.visible)
  for (let n = 0; n < 30; n++) doll.update(rest)
  assert.equal(doll.root.position.y, 0)
  assert.ok(!doll.book.visible)
  doll.dispose()
})
