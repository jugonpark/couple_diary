import { test } from 'node:test'
import assert from 'node:assert/strict'
import { OrthographicCamera, Texture, Vector3 } from 'three'
import { createPaper } from '../src/characters/paper.ts'
import { landmarks } from '../src/characters/handStride.ts'
import { handGait } from '../src/characters/handWalk.ts'
import { figureHeights } from '../src/characters/cast.ts'
import { ground } from '../src/travel/scenery.ts'

const camera = new OrthographicCamera()
camera.position.set(14, 14, 14)
camera.lookAt(0, 0, 0)
const map = new Texture()
function actor(id) {
  function sheet(src) {
    const view = src.split('-').pop()
    const row = landmarks[view]?.[id]
    return {
      src,
      kind: 'paper',
      map,
      bounds: {
        u: 0.5,
        center: row ? row[2] / 362 : 0.5,
        v: row ? 1 - row[4] / 362 : 0,
        aspect: 1,
        visibleWidth: 1,
        visibleHeight: row ? { front: 324, back: 322, side: 334 }[view] / 362 : 1,
      },
    }
  }
  return createPaper(sheet(id), figureHeights[id], camera, map, id, { get: sheet, contact: sheet })
}
// Read the painted sole midway across each leg, interpolating the triangles at the sole UV.
// This measures the rendered vertices after billboard scaling, lean and bob, not the controller's target.
function soles(paper, frame, id) {
  const view = frame.art.pose.slice(7)
  const v = 1 - landmarks[view][id][4] / 362
  const { position: p, uv } = paper.mesh.geometry.attributes
  return [0, 4].map((i) => {
    const f = 1 - v / uv.getY(i)
    return new Vector3()
      .fromBufferAttribute(p, i + 2)
      .multiplyScalar(1 - f)
      .addScaledVector(new Vector3().fromBufferAttribute(p, i + 1), 0.5)
      .addScaledVector(new Vector3().fromBufferAttribute(p, i + 3), f - 0.5)
      .applyMatrix4(paper.mesh.matrixWorld)
  })
}
const base = { dt: 1 / 60, time: 0, heading: 0, scale: 1, jump: 0, focus: false, greeting: -1 }
for (const pair of [false, true])
  for (const speed of [1.62, 2.55]) {
    test('Han River contact ' + (pair ? 'pair ' : 'solo ') + speed, () => {
      let worstSlip = 0,
        worstHeight = 0,
        segments = 0
      for (const id of Object.keys(figureHeights)) {
        const paper = actor(id)
        let anchor,
          foot,
          progress = 0
        for (let i = 0; i < 44; i++) {
          progress += speed / 60
          const u = -0.4,
            v = -0.5 + progress
          const [x, z] = ground(u, v)
          const frame = paper.update({
            ...base,
            time: i / 60,
            speed,
            moving: !pair,
            depth: speed,
            travel: { x, z, stage: 1, moving: true },
            ...(pair ? handGait({ stride: progress, heading: 0, depth: 1, moving: true }) : {}),
          })
          paper.root.position.set(x, frame.lift, z)
          paper.mesh.updateWorldMatrix(true, false)
          const pts = soles(paper, frame, id)
          const index = pts[0].y <= pts[1].y ? 0 : 1
          const point = pts[index]
          if (index !== foot) {
            anchor = point
            foot = index
            segments++
          }
          worstSlip = Math.max(worstSlip, Math.hypot(point.x - anchor.x, point.z - anchor.z))
          worstHeight = Math.max(worstHeight, Math.abs(point.y - 0.043))
        }
        paper.dispose()
      }
      console.log({ pair, speed, worstSlip, worstHeight, segments })
      assert.ok(segments >= 8)
      assert.ok(worstSlip < 0.001 && worstHeight < 0.001)
    })
  }

import { Group, Matrix4 } from 'three'
import { groundEffects } from '../src/travel/groundEffects.ts'
test('shore prints coincide with planted sole on touchdown, stop, reverse and leave the rig', () => {
  for (const pair of [false, true]) {
    const paper = actor('bear')
    const land = new Group()
    const fx = groundEffects(land, 'sand', 2)
    const marks = land.getObjectByName('paw-tracks')
    let v = 0,
      t = 0,
      distance = 0,
      prints = 0,
      held,
      heldIndex
    for (const direction of [1, 0, -1, 0]) {
      held = undefined
      for (let i = 0; i < 20; i++) {
        t += base.dt
        v += direction * 0.032
        distance += Math.abs(direction * 0.032)
        const [x, z] = ground(0.3, v)
        const moving = !!direction
        const frame = paper.update({
          ...base,
          time: t,
          moving: !pair && moving,
          depth: direction,
          travel: { x, z, stage: 2, moving },
          ...(pair
            ? handGait({ stride: distance, heading: 0, depth: direction || Math.sign(v - 0.32), moving })
            : {}),
        })
        fx.begin(t, false, false)
        if (!frame.support) {
          assert.ok(!moving && frame.art.pose === '')
          continue
        }
        const { stance, point, landed, dirX, dirZ } = frame.support
        const pts = soles(paper, frame, 'bear')
        assert.ok(pts[stance].distanceTo(point) < 1e-5)
        if (held && heldIndex === stance) assert.ok(held.distanceTo(pts[stance]) < 1e-5)
        held = pts[stance]
        heldIndex = stance
        if (landed) {
          assert.ok(moving && i > 0)
          fx.stamp(point.x, point.z, dirX, dirZ)
          assert.equal(marks.count, ++prints)
          const matrix = new Matrix4()
          marks.getMatrixAt(prints - 1, matrix)
          assert.ok(Math.abs(matrix.elements[12] - held.x) < 1e-5)
          assert.ok(Math.abs(matrix.elements[14] - held.z) < 1e-5)
        }
      }
    }
    assert.ok(prints >= 2)
    const plain = paper.update({ ...base, pose: 'sleep', travel: { x: 0, z: 0, stage: 1, moving: false } })
    assert.equal(plain.support, undefined)
    assert.ok(paper.mesh.geometry.attributes.position.array.every((v, i) => i % 3 !== 2 || v === 0))
    const garden = paper.update({ ...base, depth: 1, moving: true })
    assert.equal(garden.support, undefined)
    assert.ok(paper.mesh.geometry.attributes.position.array.every((v, i) => i % 3 !== 2 || v === 0))
    paper.dispose()
    fx.dispose()
  }
})

test('Han River stop and reversal keep the new support steady after changing view', () => {
  for (const corrected of [false, true]) {
    let stopSlip = 0,
      turnSlip = 0,
      heightError = 0
    for (const id of Object.keys(figureHeights))
      for (const pair of [false, true])
        for (const speed of [1.62, 2.55]) {
          const paper = actor(id)
          let v = 0,
            distance = 0,
            start,
            foot
          for (let i = 0; i < 35; i++) {
            const sign = i < 14 ? 1 : i < 24 ? 0 : -1
            v += (sign * speed) / 60
            distance += (Math.abs(sign) * speed) / 60
            const [x, z] = ground(0, v)
            const frame = paper.update({
              ...base,
              time: i / 60,
              speed: sign ? speed : 0,
              depth: sign * speed,
              moving: !pair && !!sign,
              travel: corrected ? { x, z, stage: 1, moving: !!sign } : undefined,
              ...(pair ? handGait({ stride: distance, heading: 0, depth: sign || 1, moving: !!sign }) : {}),
            })
            paper.root.position.set(x, frame.lift, z)
            paper.mesh.updateWorldMatrix(true, false)
            if (i < 13) continue
            const pts = soles(paper, frame, id)
            const index = frame.support?.stance ?? (pts[0].y <= pts[1].y ? 0 : 1)
            if (i === 13 || i === 24 || (i > 24 && index !== foot)) {
              foot = index
              start = pts[foot]
            }
            const point = pts[foot]
            const slip = Math.hypot(point.x - start.x, point.z - start.z)
            if (i < 24) stopSlip = Math.max(stopSlip, slip)
            else turnSlip = Math.max(turnSlip, slip)
            heightError = Math.max(heightError, Math.abs(point.y - 0.043))
          }
          paper.dispose()
        }
    console.log({ corrected, stopSlip, turnSlip, heightError })
    if (corrected) assert.ok(Math.max(stopSlip, turnSlip, heightError) < 0.001)
  }
})

test('solo lateral walking keeps foot contact, turns through front and settles before sitting', () => {
  for (const id of Object.keys(figureHeights)) {
    for (const fps of [30, 60, 120]) {
      const paper = actor(id)
      let u = 0, t = 0, support, last, sawFront = false, stamps = 0
      const sample = (heading) => {
        t += 1 / fps
        u += heading / fps
        const [x,z] = ground(u, 0.4)
        const frame = paper.update({ ...base, time:t, dt:1/fps, heading, depth:0, moving:!!heading,
          travel:{x,z,stage:1,moving:!!heading} })
        assert.ok(frame.support)
        const { stance, landed, point } = frame.support
        const sole = soles(paper, frame, id)[stance]
        assert.ok(sole.distanceTo(point) < 1e-5)
        if (last === frame.art.pose && !landed) assert.ok(sole.distanceTo(support) < 1e-5)
        if (landed) stamps++
        last = frame.art.pose
        support = sole
        return frame.art
      }
      for(let i=0;i<fps/2;i++) assert.equal(sample(2).pose,'stroll-side')
      // Reverse without a stop. The planted foot is reset when velocity reverses.
      last = undefined
      for(let i=0;i<fps/2;i++) {
        const art = sample(-2)
        if(art.pose === 'stroll-front') sawFront = true
        if(art.turnScale < 0) assert.ok(sawFront)
      }
      assert.ok(sawFront && stamps >= 2)
      assert.equal(sample(0).turnScale,-1)
      const sit = paper.update({...base, moving:false, pose:'sit'})
      assert.equal(sit.support,undefined)
      assert.equal(sit.lift,0)
      assert.equal(paper.cutout.rotation.z,0)
      paper.dispose()
    }
  }
})

test('reduced motion removes extra torso lean without changing stride or foot placement', () => {
  const normal = actor('cat')
  const reduced = actor('cat')
  for (let i=0; i<30; i++) {
    const [x,z] = ground(i/30, 0)
    const move = {...base, time:i/60, heading:2, moving:true, depth:0, travel:{x,z,stage:1,moving:true}}
    const a = normal.update(move)
    const b = reduced.update({...move, reduced:true})
    assert.equal(a.support.stance,b.support.stance)
    assert.equal(a.support.landed,b.support.landed)
    assert.ok(a.support.point.distanceTo(b.support.point)<1e-6)
  }
  assert.ok(normal.cutout.rotation.z < reduced.cutout.rotation.z - 0.02)
  normal.dispose()
  reduced.dispose()
})

test('each lateral touchdown passes the planted paw and swaps support in both directions', () => {
  for (const id of Object.keys(figureHeights)) for (const sign of [-1,1]) {
    const paper = actor(id)
    let previous, count = 0, lifted = false
    for (let tick=0; tick<130; tick++) {
      const [x,z] = ground(sign*tick/30,0)
      const frame = paper.update({...base, moving:true, heading:sign*2, depth:0, time:tick/60,
        travel:{x,z,stage:0,moving:true}})
      const {stance,targets,landed} = frame.support
      if (tick < 25) continue
      if (targets[1-stance].y > 0.055) lifted = true
      if (!landed) continue
      const a = targets[stance], b = targets[1-stance]
      if (previous !== undefined) {
        assert.notEqual(stance, previous)
        assert.ok(lifted)
        assert.ok(sign*((a.x-a.z)-(b.x-b.z))*Math.SQRT1_2 > 0.2)
      }
      previous = stance
      lifted = false
      count++
    }
    assert.ok(count >= 5)
    paper.dispose()
  }
})
