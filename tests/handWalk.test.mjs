import { test } from 'node:test'
import { OrthographicCamera, Texture } from 'three'
import { createPaper } from '../src/characters/paper.ts'
import { figureHeights } from '../src/characters/cast.ts'
import assert from 'node:assert/strict'
import { createPairService } from '../server/pair.ts'
import { species, defaultProfiles, limit } from '../src/pair.ts'
import { createEncounter } from '../src/encounterScene.ts'
import { positions } from '../src/shop/interior.ts'
import { newHome } from '../src/home/home.ts'
import {
  beginWalk,
  firstStroll,
  startHolding,
  steer,
  sampleWalk,
  handPositions,
  handGait,
} from '../src/characters/handWalk.ts'
import { strideRig, walkView } from '../src/characters/handStride.ts'
import { sceneAt } from '../src/moments.ts'

test('all four dolls meet eyes, turn together, show backs uphill and faces downhill', () => {
  const camera = new OrthographicCamera()
  camera.position.set(14, 14, 14)
  camera.lookAt(0, 0, 0)
  const map = new Texture()
  const sheet = (src) => ({
    src,
    kind: 'paper',
    map,
    bounds: { u: 0.5, center: 0.5, v: 0, aspect: 1, visibleWidth: 1, visibleHeight: 1 },
  })
  const poses = { get: sheet, contact: sheet }
  const motion = {
    dt: 1 / 60,
    time: 0,
    heading: 0,
    moving: false,
    scale: 1,
    jump: 0,
    focus: false,
    greeting: -1,
  }
  for (const id of species)
    for (const inward of [false, true]) {
      const doll = createPaper(sheet(id), figureHeights[id], camera, map, id, poses)
      function face(heading, depth, walking = true) {
        return doll.update({
          ...motion,
          inward,
          pose: 'heart',
          ...handGait({ stride: 1, heading, depth, moving: walking }),
        }).art
      }
      const initial = face(0, 0, false)
      assert.equal(initial.pose, 'stroll-side')
      assert.equal(initial.turnScale, inward ? -1 : 1)
      assert.equal(face(0, 1).pose, 'stroll-front')
      assert.equal(face(0, -1).pose, 'stroll-back')
      assert.equal(face(0, -1, false).pose, 'stroll-back')
      assert.equal(face(1, 0).turnScale, 1)
      assert.equal(face(-1, 0).pose, 'stroll-front')
      for (let i = 0; i < 8; i++) face(-1, 0)
      assert.equal(face(-1, 0).turnScale, -1)
      const solo = doll.update({ ...motion, moving: true, depth: -1 })
      assert.equal(solo.art.pose, 'stroll-back')
      assert.equal(solo.artHeight, figureHeights[id])
      assert.equal(doll.update(motion).art.pose, 'stroll-back')
      assert.equal(doll.update({ ...motion, moving: true, depth: 1 }).art.pose, 'stroll-front')
      doll.dispose()
    }
  map.dispose()
  assert.equal(walkView(1, -0.81, 'side'), 'side')
  assert.equal(walkView(1, -0.79, 'back'), 'back')
})

test('hands lead into a walk and steering mid-stride preserves the step phase', () => {
  for (const place of ['living', 'garden', 'travel']) {
    const space = { place, plan: positions(newHome()) }
    const route = firstStroll([0, 0], 2000, space)
    assert.deepEqual(sampleWalk(route, 1990).center, [0, 0])
    const mid = sampleWalk(route, 2350)
    assert.ok(mid.moving && mid.center[0] < 0)
    if (place === 'travel') assert.ok(mid.depth > 0.8)
    const redirected = steer(route, 2350, [1, 0], space)
    const next = sampleWalk(redirected, 2350)
    assert.ok(next.moving && next.heading > 0)
    assert.equal(handGait(mid).handStep.phase, handGait(next).handStep.phase)
    assert.equal(sampleWalk(redirected, 6000).moving, false)
  }
})

test('every hand illustration alternates raised feet with a grounded foot, then settles', () => {
  for (const id of species)
    for (const view of ['side', 'front', 'back']) {
      const rig = strideRig(id, view)
      const positions = rig.geometry.getAttribute('position')
      const sole = (i) => (positions.getY(i + 1) + positions.getY(i + 3)) / 2
      const base = Array.from({ length: 2 }, (_, i) => sole(i * 4))
      const upper = [0, 2, 4, 6].map(i => [positions.getX(i), positions.getY(i)])
      for (const direction of [-1, 1])
        for (const sign of [1, -1]) {
          const rise = rig.advance({ phase: (sign * Math.PI) / 2, heading: direction, walking: true }, 0.1, 1)
          assert.deepEqual([0, 2, 4, 6].map(i => [positions.getX(i), positions.getY(i)]), upper)
          base.forEach((y, i) => {
            const delta = sole(i * 4) + rise - y
            if ((i % 2 ? 1 : -1) === sign) assert.ok(delta > 0.04)
            else assert.ok(Math.abs(delta) < 0.001)
          })
        }
      rig.advance({ phase: 0, heading: 0, walking: false }, 1, 1)
      base.forEach((y, i) => assert.ok(Math.abs(sole(i * 4) - y) < 0.001))
      rig.geometry.dispose()
    }
})

test('16 ordered casts stay aligned and reverse in place past the old timeout', () => {
  const plan = positions(newHome())
  const poses = { preload() {}, get: (k) => k, contact: (k) => k }
  for (const a of species)
    for (const b of species) {
      const cast = defaultProfiles(a, b)
      for (const place of ['living', 'garden', 'kitchen', 'bedroom']) {
        const event = { id: 'test', start: 0, until: 8200, name: 'hold', place }
        const frame = createEncounter()
        event.walk = steer(startHolding(event, plan, []), 9000, [3, 0], { place, plan })
        const before = sampleWalk(event.walk, 9240)
        event.walk = steer(event.walk, 9240, [-3, 0], { place, plan })
        assert.deepEqual(sampleWalk(event.walk, 9240).center, before.center)
        for (let ms = 9240; ms < 11100; ms += 100) {
          const actor = frame(
            event,
            ms,
            poses,
            cast,
            [
              [-2, 0],
              [2, 0],
            ],
            plan,
            [],
          )
          const expected = handPositions(sampleWalk(event.walk, ms).center, cast)
          for (const i of [0, 1]) {
            assert.ok(Math.abs(actor(i).x - expected[i][0]) < 1e-6)
            assert.equal(actor(i).z, expected[i][1])
            assert.equal(actor(i).action, 'hold')
          }
          assert.deepEqual(actor(0).motion.handStep, actor(1).motion.handStep)
        }
      }
      for (const stage of [0, 1, 2]) {
        let walk = beginWalk([0, 0.62], 0)
        const cue = sceneAt('hold', 2.4, stage, cast, 0)
        for (const point of [
          [10, 0],
          [-10, 8],
          [10, 10],
        ]) {
          walk = steer(walk, walk.at + 9000, point, { place: 'travel', stage, stamps: 3 })
          for (let t = 0; t < 9000; t += 100) {
            const { center } = sampleWalk(walk, walk.at + t)
            handPositions(center, cast).forEach((p, i) => {
              assert.ok(Math.abs(center[0] + cue.target(i)[0] - p[0]) < 1e-6)
              assert.deepEqual(limit(p, stage, 3), p)
            })
          }
        }
      }
    }
})

test('shared travel accepts either partner steering, credits once and releases at current positions', (t) => {
  let now = 1800000000000
  t.mock.method(Date, 'now', () => now)
  const s = createPairService(':memory:')
  try {
    const run = (token, action = 'sync', data = {}) => s.execute({ token, stage: 0, action, ...data })
    const a = run(null, 'create', { role: 0 }).token
    const b = run(null, 'join', { code: run(a).invite }).token
    const sync = () => [a, b].map((token) => run(token, 'sync', { walking: true }))
    sync()
    const id = run(a, 'moment', { moment: 'hold' }).proposal.id
    const momentId = run(b, 'accept', { id }).moment.id
    for (const token of [a, b, a, b]) {
      now += 3200
      sync()
      const walk = run(token, 'handStep', { momentId, point: [token === a ? 2 : -2, 1] }).moment.walk
      assert.deepEqual(run(token === a ? b : a).moment.walk, walk)
    }
    now += 400
    const state = run(a)
    assert.equal(state.bond.total, 1)
    const center = sampleWalk(state.moment.walk, now).center
    run(b, 'stopMoment', { momentId })
    const stopped = run(a)
    assert.equal(stopped.moment, null)
    assert.equal((stopped.positions[0][0] + stopped.positions[1][0]) / 2, center[0])
    assert.throws(() => run(a, 'handStep', { momentId, point: [1, 0] }))
  } finally {
    s.close()
  }
})
