import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deliveryAt, dialogueShift } from '../src/characters/dialogueArt.ts'
import { fit } from '../src/characters/cast.ts'
import { fitted } from '../src/characters/accessories.ts'
import { itemById } from '../src/shop/wardrobe.ts'

test('speech follows syllables, rests on punctuation and stops on handoff or reduced motion', () => {
  const line = '와, 손난로 챙겨 왔어?'
  const at = (i) => 0.09 + ((i + 0.5) * 1.88) / line.length
  assert.ok(deliveryAt(line, true, at(0), false).mouth > 0.6)
  for (const i of [1, 2, line.length - 1]) assert.equal(deliveryAt(line, true, at(i), false).mouth, 0)
  assert.equal(deliveryAt(line, false, at(0), false).mouth, 0)
  assert.equal(deliveryAt(line, true, 2.4, false), undefined)
  assert.equal(deliveryAt(line, true, 1, true), undefined)
})

test('a shy reply draws both partners in without moving their soles, and laughter lifts the shoulders twice', () => {
  const line = '주머니에 손 넣어 봐.'
  const listen = deliveryAt(line, false, 1, false)
  const speak = deliveryAt(line, true, 1, false)
  assert.ok(listen.bow > 0 && speak.bow === 0 && listen.lean > 0 && speak.lean > 0)
  assert.equal(deliveryAt(line, false, 0.3, false).lean, 0)
  assert.equal(deliveryAt(line, true, 2.2, false).shoulder, 0)
  const lift = (t) => deliveryAt(line, true, t, false).shoulder
  assert.ok(lift(0.64) > lift(0.86) && lift(1.09) > lift(0.86))
  for (const [id, { neck }] of Object.entries(fit)) {
    for (const motion of [speak, listen]) {
      const foot = dialogueShift(-0.1, 0, neck, motion)
      assert.ok(foot.x === 0 && foot.y === 0)
    }
    const art = { pose: 'dialogue-shy', center: 0, height: 1, turnScale: 1 }
    for (const item of ['beret', 'round', 'scarf']) {
      const base = fitted(id, itemById(item), art)
      const moved = fitted(id, itemById(item), { ...art, delivery: listen })
      const delta = dialogueShift(base.x, base.y, neck, listen)
      assert.equal(moved.x, base.x + delta.x)
      assert.equal(moved.y, base.y + delta.y)
      assert.equal(moved.angle, base.angle + delta.angle)
      assert.ok(moved.x > base.x)
    }
  }
})

import { dialogueFace, shyGlance } from '../src/characters/dialogueArt.ts'
import { sceneAt } from '../src/moments.ts'
import { defaultProfiles, species } from '../src/pair.ts'

test('the listener smiles after the speaker and glances away only briefly on a shy line', () => {
  const joke = '나 벌써 웃음이 나는데!'
  assert.equal(dialogueFace(joke, true, 0.25, false), 'laugh')
  assert.equal(dialogueFace(joke, false, 0.25, false), 'neutral')
  assert.equal(dialogueFace(joke, false, 0.75, false), 'laugh')
  const line = '주머니에 손 넣어 봐.'
  assert.deepEqual(
    [0.4, 0.9, 1.4].map((t) => shyGlance(line, false, t, false)),
    [0, 1, 0],
  )
  assert.equal(shyGlance(line, false, 0.9, true), 0)
  assert.equal(shyGlance(line, true, 0.9, false), 0)
  assert.equal(dialogueFace(line, false, 1.65, false), 'laugh')
  assert.equal(dialogueFace(line, false, 1.65, true), 'shy')
  assert.equal(deliveryAt(line, false, 1.65, false).mouth, 0)
})

test('all casts clasp after warm lines only, with continuous spacing and no extra moment', () => {
  for (const a of species)
    for (const b of species) {
      const cast = defaultProfiles(a, b)
      const at = (t) => sceneAt('talk', t, 1, cast, 0, '겨울')
      const hold = at(7.9)
      assert.equal(hold.name, 'talk')
      assert.equal(hold.speaker, -1)
      assert.equal(hold.line, '')
      assert.equal(hold.frame, '')
      assert.deepEqual(hold.affection.poses, ['hand', 'hand'])
      assert.equal(hold.target(hold.left)[0], -hold.affection.distance / 2)
      assert.equal(hold.target(1 - hold.left)[0], hold.affection.distance / 2)
      assert.equal(sceneAt('talk', 7.9, 1, cast, 0, '여름').clasp, false)
      assert.equal(at(8.6).clasp, false)
      assert.equal(new Set([2, 4, 6].map((t) => at(t).line)).size, 3)
      for (const t of [7.3, 8.4])
        assert.ok(Math.abs(at(t - 0.001).target(0)[0] - at(t + 0.001).target(0)[0]) < 0.001)
    }
})
