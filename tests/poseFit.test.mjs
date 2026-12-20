import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import * as T from 'three'
import { headFor, grips } from '../src/characters/poseFit.ts'
import { fitted, createAccessories } from '../src/characters/accessories.ts'
import { catalog, itemById } from '../src/shop/wardrobe.ts'
import { createPaper } from '../src/characters/paper.ts'

test('every motion painting has calibrated head points for each visible character', () => {
  const files = readdirSync('public/characters/motion').filter((name) => name.endsWith('.webp'))
  assert.ok(files.length >= 91) // 22 per classic actor, 15 per new actor, 17 shared drawings
  for (const file of files) {
    const [name, pose] = file.slice(0, -5).split('-')
    const key = pose || name
    for (const id of pose ? [name] : ['bear', 'raccoon']) {
      const head = headFor(id, key)
      assert.ok(head, file + ' ' + id)
      const art = { height: 1, center: 0, pose: key, turnScale: 1 }
      const eyeY = head[3] / (key === 'sleep' ? 70 : 100)
      for (const item of catalog.filter((p) => p.slot === 'hat')) {
        const hat = fitted(id, item, art)
        assert.ok(hat.y - hat.h * 0.46 > eyeY, file + ' ' + item.id)
        assert.ok(hat.y - hat.h * 0.32 < 1, file + ' ' + item.id)
        if (!pose) assert.equal(Math.sign(hat.x), id === 'bear' ? -1 : 1)
      }
    }
  }
})

test('the tip of the balloon string meets the left paw at every stride', () => {
  for (const [id, poses] of Object.entries(grips)) {
    for (const [pose, [, , x, y]] of Object.entries(poses)) {
      const b = fitted(id, itemById('balloon'), { height: 1, center: 0, pose, turnScale: 1 })
      const d = b.h * (722 / 730 - 0.5)
      assert.ok(Math.abs(b.x + d * Math.sin(b.angle) - x / 100) < 1e-6)
      assert.ok(Math.abs(b.y - d * Math.cos(b.angle) - y / 100) < 1e-6)
    }
  }
})

test('hat stays attached to painted crown through turns, jumps, joint artwork and sleep', (t) => {
  t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture({ width: 128, height: 128 }))
  const camera = new T.OrthographicCamera()
  camera.position.set(14, 14, 14)
  camera.lookAt(0, 0, 0)
  const scene = new T.Scene()
  const sheets = {
    get: (name) => ({
      bounds: { u: 0.5, center: 0.5, v: 0, visibleHeight: 1, visibleWidth: 1, aspect: 1 },
      kind: 'paper',
      src: name + '.webp',
      map: new T.Texture(),
    }),
  }
  const paper = (id) => createPaper(sheets.get(id), 2, camera, new T.Texture(), id, sheets)
  const doll = paper('bear'),
    partner = paper('raccoon')
  scene.add(doll.root, partner.root)
  const accessories = createAccessories(scene, new T.Texture())
  const gear = accessories.actor()
  gear.set(itemById('beret').flag | itemById('coffee').flag)
  const button = { dataset: {} }
  const base = {
    dt: 1 / 60,
    time: 0,
    moving: false,
    heading: 0,
    focus: false,
    jump: 0,
    scale: 1,
    greeting: -1,
  }
  function step(change) {
    const { art, motion } = doll.update({ ...base, ...change })
    const host = change.joint ? partner : doll
    doll.root.visible = !change.joint
    gear.animate(doll, host.cutout, 'bear', art, motion, -1, 0, 0, 0xffffff, button)
    const hat = host.cutout.getObjectByName('beret')
    assert.ok(hat?.visible)
    const fit = fitted('bear', itemById('beret'), art)
    const expected = host.cutout.localToWorld(new T.Vector3(fit.x * art.turnScale, fit.y, 0))
    assert.ok(hat.getWorldPosition(new T.Vector3()).distanceTo(expected) < 1e-6)
    assert.equal(Math.abs(art.turnScale), 1)
    return art
  }
  const turn = Array.from({ length: 14 }, () => step({ moving: true, heading: -1, scale: 1.1, lean: 0.12 }))
  assert.equal(turn[0].turnScale, 1)
  assert.ok(turn[0].headOffset < 0, 'head leads left before the feet turn')
  const vertex = doll.mesh.geometry.attributes.position
  assert.ok(vertex.getX(0) > -0.5, 'head offset is in local sprite coordinates after turning')
  assert.equal(vertex.getX(vertex.count - 2), -0.5, 'ankles stay planted')
  assert.equal(turn.find((art) => art.turnScale === -1)?.pose, '')
  assert.match(turn.at(-1).pose, /^walk/)
  const vertical = step({ moving: true, straight: true })
  assert.equal(vertical.pose, '')
  assert.equal(vertical.turnScale, -1)
  assert.equal(step({ jump: 0.9, scale: 1.08 }).turnScale, -1)
  assert.equal(step({ focus: true }).turnScale, -1)
  assert.equal(step({ joint: sheets.get('hug2') }).turnScale, 1)
  assert.equal(button.dataset.resting, 'coffee')
  assert.equal(step({ pose: 'sleep' }).turnScale, -1)
  assert.equal(button.dataset.hat, 'beret')
  assert.equal(button.dataset.resting, 'coffee')
  step({})
  assert.equal(button.dataset.resting, '')
  assert.ok(doll.cutout.getObjectByName('coffee').visible)
  gear.clear()
  accessories.dispose()
  doll.dispose()
  partner.dispose()
})
