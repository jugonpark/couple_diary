import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sceneAt, acting, duration, nextMoment } from '../src/moments.ts'
import { defaultProfiles, limit } from '../src/pair.ts'
import { createPairService } from '../server/pair.ts'

const sample = (name, age, profiles = defaultProfiles()) => sceneAt(name, age, 0, profiles, 0)
test('hug opens and releases, talk alternates speakers, same species keep their own cutouts', () => {
  assert.deepEqual(
    [0.5, 1.3, 1.8, 2.5, 4.5, 5.5].map((t) => sample('hug', t).frame),
    ['', 'hug0', 'hug1', 'hug2', 'hug3', ''],
  )
  const talk = [2, 4, 7].map((t) => sample('talk', t))
  assert.deepEqual(
    talk.map((s) => s.speaker),
    [0, 1, 0],
  )
  assert.equal(new Set(talk.map((s) => s.line)).size, 3)
  const profiles = defaultProfiles().reverse()
  assert.equal(sample('talk', 2, profiles).speaker, 1)
  profiles[1].species = profiles[0].species
  const hug = sample('hug', 3, profiles)
  assert.equal(hug.frame, '')
  assert.equal(acting(hug, 1).pose, 'heart')
})
test('rest starts sitting and ends with a staggered stretch', () => {
  assert.equal(nextMoment(1, true), 'sleep')
  assert.deepEqual(
    [1.3, 2, 9.8, 10.6, 11.9].map((t) => acting(sample('sleep', t), 0).pose),
    ['sit', 'sleep', 'sit', 'stretch', ''],
  )
  assert.equal(acting(sample('sleep', 1.3), 1).pose, '')
})
test('walk and run stay on dry, walkable ground in each stage', () => {
  for (const action of ['walk', 'run']) {
    for (const stage of [0, 1, 2])
      for (let t = 0; t <= duration[action]; t += 0.025) {
        const cue = sceneAt(action, t, stage, defaultProfiles(), 0)
        for (const i of [0, 1]) {
          const pt = cue.target(i)
          assert.deepEqual(pt, limit(pt, stage))
        }
      }
  }
})
test('shared interactions are validated, synchronized, and cancelled by movement and travel', () => {
  const service = createPairService(':memory:')
  try {
    const run = (token, action = 'sync', data = {}) => service.execute({ token, action, stage: 0, ...data })
    const a = run(null, 'create', { role: 0 }).token
    const b = run(null, 'join', { code: run(a).invite }).token
    for (const token of [a, b]) run(token, 'sync', { walking: true })
    for (const moment of ['__proto__', 'bad', null]) assert.throws(() => run(a, 'moment', { moment }))
    const invite = run(a, 'moment', { moment: 'talk' })
    assert.equal(invite.moment, null)
    const scene = run(b, 'accept', { id: invite.proposal.id }).moment
    const received = run(b).moment
    assert.equal(scene.id, received.id)
    assert.equal(received.name, 'talk')
    assert.ok(received.age >= scene.age)
    run(b, 'move', { point: [1.2, 1.4] })
    assert.equal(run(a).moment, null)
    const hug = run(b, 'moment', { moment: 'hug' }).proposal
    run(a, 'accept', { id: hug.id })
    run(a, 'trip')
    assert.equal(run(b).moment, null)
    assert.equal(run(b, 'moment', { moment: 'sleep' }).moment, null)
  } finally {
    service.close()
  }
})
