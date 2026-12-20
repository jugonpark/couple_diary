import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createPaper, measurePaper } from '../src/characters/paper.ts'
import { briefBlink, jointTalkEyes, talkPose } from '../src/characters/talkGaze.ts'
import { acting, sceneAt } from '../src/moments.ts'
import { defaultProfiles, species } from '../src/pair.ts'
import { fitted } from '../src/characters/accessories.ts'
import { itemById } from '../src/shop/wardrobe.ts'
import { dialogueFace, expressions } from '../src/characters/dialogueArt.ts'

function fixture(src = '/characters/bear.png') {
  const pixels = new Uint8ClampedArray(20 * 20 * 4)
  for (let y = 2; y <= 17; y++) {
    for (let x = 2; x <= 17; x++) pixels[4 * (20 * y + x) + 3] = 255
  }
  const bounds = measurePaper(20, 20, pixels)
  const camera = new T.OrthographicCamera(-5, 5, 5, -5, 0.1, 100)
  camera.position.set(14, 14, 14)
  camera.lookAt(0, 0, 0)
  const sheet = { map: new T.Texture(), src, kind: 'paper', bounds }
  const doll = createPaper(sheet, 1.4, camera, new T.Texture(), 'bear')
  return { doll, sheet, bounds }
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

test('talkPose turns both partners toward each other with natural drift and returns to idle when inactive', () => {
  const samples = []
  for (let i = 0; i <= 40; i++) {
    const beat = 0.5 + i * 0.12
    const cue = {
      active: true,
      beat,
      span: 7.25,
      turn: Math.min(2, Math.floor(beat / 2.4)),
      speaker: Math.min(2, Math.floor(beat / 2.4)) % 2,
      left: 0,
      time: 10 + beat,
      reduced: false,
    }
    const left = talkPose(cue, 0)
    const right = talkPose(cue, 1)
    assert.ok(left.look > 0.5 && left.look <= 1, 'left character should look right toward partner')
    assert.ok(right.look < -0.5 && right.look >= -1, 'right character should look left toward partner')
    assert.ok(left.headTurn > 0 && right.headTurn < 0)
    samples.push(left.look)
  }
  const spread = Math.max(...samples) - Math.min(...samples)
  assert.ok(spread > 0.05 && spread < 0.45, 'gaze should vary softly without looking locked or erratic')

  const ended = talkPose(
    { active: false, beat: 0, span: 7.25, turn: 0, speaker: -1, left: 0, time: 20, reduced: false },
    0,
  )
  assert.deepEqual(ended, { look: 0, headTurn: 0, nod: 0, blink: 0, role: 'idle' })
})

test('listener gives a single light nod per turn while speaker never nods', () => {
  for (const turn of [0, 1, 2]) {
    const speaker = turn % 2
    const listener = 1 - speaker
    let listenerPeaks = 0
    let inNod = false
    let maxListenerNod = 0
    let maxSpeakerNod = 0
    for (let step = 0; step < 240; step++) {
      const beat = turn * 2.4 + step * 0.01
      const cue = {
        active: true,
        beat,
        span: 7.25,
        turn,
        speaker,
        left: 0,
        time: 5 + beat,
        reduced: false,
      }
      const s = talkPose(cue, speaker)
      const l = talkPose(cue, listener)
      maxSpeakerNod = Math.max(maxSpeakerNod, s.nod)
      maxListenerNod = Math.max(maxListenerNod, l.nod)
      if (!inNod && l.nod > 0.2) {
        inNod = true
        listenerPeaks++
      } else if (inNod && l.nod < 0.05) {
        inNod = false
      }
    }
    assert.equal(maxSpeakerNod, 0, 'speaker should not nod on turn ' + turn)
    assert.equal(listenerPeaks, 1, 'listener should nod once on turn ' + turn)
    assert.ok(maxListenerNod > 0.85 && maxListenerNod <= 1, 'listener nod should peak cleanly')
  }
})

test('briefBlink occurs occasionally, briefly, and out of sync between partners', () => {
  const events = [0, 1].map((slot) => {
    const starts = []
    let active = false
    let activeSteps = 0
    for (let step = 0; step < 2000; step++) {
      const t = step * 0.01
      const b = briefBlink(t, slot, false)
      if (b > 0.1) activeSteps++
      if (!active && b > 0.2) {
        active = true
        starts.push(t)
      } else if (active && b < 0.05) {
        active = false
      }
    }
    return { starts, avgDuration: (activeSteps * 0.01) / starts.length }
  })
  for (const e of events) {
    assert.ok(e.starts.length >= 4 && e.starts.length <= 6, 'expected occasional blinks over 20s')
    assert.ok(e.avgDuration > 0.1 && e.avgDuration < 0.25, 'blinks should stay brief')
    for (let i = 1; i < e.starts.length; i++) {
      assert.ok(e.starts[i] - e.starts[i - 1] >= 3.0, 'blinks should not repeat too rapidly')
    }
  }
  assert.ok(Math.abs(events[0].starts[0] - events[1].starts[0]) > 0.5, 'partners should not blink in lockstep')
})

test('reduced motion disables blink, nod, and gaze drift while keeping gentle static facing', () => {
  const a = talkPose(
    { active: true, beat: 1.0, span: 7.25, turn: 0, speaker: 0, left: 0, time: 1.35, reduced: true },
    1,
  )
  const b = talkPose(
    { active: true, beat: 1.5, span: 7.25, turn: 0, speaker: 0, left: 0, time: 4.95, reduced: true },
    1,
  )
  assert.equal(a.nod, 0)
  assert.equal(a.blink, 0)
  assert.equal(b.nod, 0)
  assert.equal(b.blink, 0)
  assert.equal(a.look, b.look)
  assert.ok(a.look < -0.5)
  assert.equal(briefBlink(1.35, 0, true), 0)
})

test('createPaper deforms talk0 heads without lifting soles and resets cleanly on exit or walk', () => {
  const { doll, sheet } = fixture()
  const jointSheet = { ...sheet, src: '/characters/motion/talk0.webp' }
  assert.ok(jointTalkEyes.talk0 && jointTalkEyes.kiss0)

  const speak = { look: 0.85, headTurn: 0.014, nod: 0, blink: 0, role: 'speak' }
  const listen = { look: -0.82, headTurn: -0.01, nod: 0.9, blink: 0.8, role: 'listen' }
  let out
  for (let i = 0; i < 20; i++) {
    out = doll.update({ ...rest, joint: jointSheet, talk: speak, partnerTalk: listen, time: 2 + i / 60 })
  }
  assert.ok(out.expression.look > 0.7)
  assert.ok(out.expression.partnerLook < -0.7)
  assert.ok(out.expression.partnerNod > 0.7)
  assert.equal(out.expression.partnerBlink, 0.8)

  // Bottom row vertices (soles, uv.y === 0) must stay fixed while upper right vertices nod downward.
  const pos = doll.mesh.geometry.attributes.position
  const uv = doll.mesh.geometry.attributes.uv
  let rightCrownDeltaY = 0
  let leftCrownDeltaY = 0
  for (let j = 0; j < pos.count; j++) {
    const ux = uv.getX(j)
    const uy = uv.getY(j)
    if (uy === 0) {
      assert.ok(Math.abs(pos.getY(j) - uy) < 1e-6, 'soles must stay grounded during talk nod')
    }
    if (uy > 0.85 && ux > 0.6) rightCrownDeltaY = Math.min(rightCrownDeltaY, pos.getY(j) - uy)
    if (uy > 0.85 && ux < 0.4) leftCrownDeltaY = Math.min(leftCrownDeltaY, pos.getY(j) - uy)
  }
  assert.ok(rightCrownDeltaY < -0.005, 'listener head should dip slightly on nod')
  assert.ok(Math.abs(leftCrownDeltaY) < 1e-6, 'speaker head should stay steady while partner nods')

  // Ending talk or transitioning to walking returns expression cleanly to neutral.
  for (let i = 0; i < 45; i++) {
    out = doll.update({ ...rest, moving: true, heading: 1, time: 3 + i / 60 })
  }
  assert.equal(out.expression.look, 0)
  assert.equal(out.expression.nod, 0)
  assert.equal(out.expression.partnerLook, 0)
  assert.equal(out.expression.partnerNod, 0)
  assert.equal(out.expression.partnerBlink, 0)

  // Reduced motion suppresses idle blink and talk blink in createPaper.
  const quiet = doll.update({ ...rest, joint: jointSheet, talk: speak, partnerTalk: listen, reduced: true })
  assert.equal(quiet.expression.nod, 0)
  assert.equal(quiet.expression.partnerNod, 0)
  assert.equal(quiet.expression.blink, 0)
  assert.equal(quiet.expression.partnerBlink, 0)
  doll.dispose()
})

test('both partners retain calibrated eyes on all three turns in every cast order', () => {
  for (const a of species) for (const b of species) {
    const cast = defaultProfiles(a, b)
    for (const age of [2, 4, 7]) {
      const cue = sceneAt('talk', age, 1, cast, 0)
      for (const i of [0, 1]) {
        assert.equal(acting(cue, i).pose, '')
        const state = talkPose({ ...cue, active: true, reduced: true, span: 7.25, time: age }, i)
        assert.equal(Math.sign(state.look), i === cue.left ? 1 : -1)
      }
    }
  }
})

test('mirrored listener turns inward, wears hat through nod and resets on the first non-talk frame', () => {
  const { doll, sheet } = fixture()
  const listen = { look: -0.82, headTurn: -0.01, nod: 1, blink: 0.8, role: 'listen' }
  const hat = itemById('beret')
  const out = doll.update({ ...rest, inward: true, talk: listen })
  const plain = fitted('bear', hat, { ...out.art, headOffset: 0, nodOffset: 0 })
  const worn = fitted('bear', hat, out.art)
  assert.ok((worn.x - plain.x) * out.art.turnScale < 0)
  assert.ok(worn.y < plain.y)
  assert.ok(Math.abs(worn.y - plain.y - out.art.nodOffset) < 1e-6)
  const joint = { ...sheet, src: '/characters/motion/kiss0.webp' }
  const right = doll.update({ ...rest, joint, rightInPair: true, talk: { ...listen, role: 'speak' }, partnerTalk: listen })
  assert.ok(right.art.nodOffset < 0)
  const kiss = doll.update({ ...rest, joint })
  assert.equal(kiss.expression.partnerNod, 0)
  assert.equal(kiss.expression.look, 0)
  assert.equal(kiss.art.nodOffset, 0)
  doll.dispose()
})

test('dialogue responds to the line, with delayed listener reactions and stable reduced motion', () => {
  const line = '주머니에 손 넣어 봐.'
  assert.equal(dialogueFace(line, true, 0.2, false), 'laugh')
  assert.equal(dialogueFace(line, false, 0.2, false), 'neutral')
  assert.equal(dialogueFace(line, false, 0.6, false), 'shy')
  assert.equal(dialogueFace(line, false, 2.3, false), 'neutral')
  assert.equal(dialogueFace('와, 손난로 챙겨 왔어?', true, 0.6, false), 'surprise')
  assert.equal(dialogueFace('새 대사', false, 1, false), 'neutral')
  for (const t of [0, 0.6, 2.3]) assert.equal(dialogueFace(line, false, t, true), 'shy')
})

test('caps stay above the eyes and track the head for every dialogue illustration', () => {
  for (const id of species) for (const face of expressions) {
    const art = { pose: 'dialogue-' + face, height: 1, center: 0, turnScale: 1 }
    const glasses = fitted(id, itemById('round'), art)
    assert.ok(glasses.x > 0.04)
    for (const name of ['beret','beanie','straw']) {
      const hat = fitted(id, itemById(name), art)
      assert.equal(hat.y, fitted(id, itemById(name), {...art, pose:'dialogue-neutral'}).y)
      assert.ok(hat.y - hat.h / 2 > glasses.y)
      const moved = fitted(id, itemById(name), {...art, headOffset: 0.01, nodOffset: -0.024})
      assert.ok(Math.abs(moved.x - hat.x - 0.01) < 1e-6)
      assert.ok(Math.abs(moved.y - hat.y + 0.024) < 1e-6)
    }
  }
})
