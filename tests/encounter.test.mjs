import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createPairService } from '../server/pair.ts'
import { defaultProfiles, species } from '../src/pair.ts'
import { encounterSeconds } from '../src/characters/affection.ts'
import { positions } from '../src/shop/interior.ts'
import { newHome } from '../src/home/home.ts'
import { createEncounter } from '../src/encounterScene.ts'

test('shared invitations require matching presence and partner consent, expire and cancel on exit', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1800000000000 })
  const service = createPairService(':memory:')
  const run = (token, action = 'sync', data = {}) => service.execute({ token, action, ...data })
  try {
    const a = run(null, 'create', { role: 0 }).token
    const b = run(null, 'join', { code: run(a).invite }).token
    for (const place of ['living', 'garden']) {
      const key = place === 'garden' ? 'gardening' : 'atHome'
      const sync = (token) => run(token, 'sync', { [key]: true })
      const invite = () => run(a, 'encounter', { place, moment: 'hug' }).encounter
      sync(a)
      assert.throws(invite)
      sync(b)
      assert.throws(() => run(a, 'encounter', { place, moment: 'dance' }))
      const proposal = invite()
      const id = proposal.id
      assert.throws(() => run(a, 'joinEncounter', { id }))
      assert.throws(() => run(b, 'joinEncounter', { id: 'old' }))
      assert.equal(sync(b).encounter.start, null)
      const event = run(b, 'joinEncounter', { id }).encounter
      assert.equal(event.start, Date.now())
      assert.deepEqual(sync(a).encounter, event)
      assert.throws(invite)
      t.mock.timers.tick(4200)
      sync(a)
      sync(b)
      t.mock.timers.tick(4200)
      assert.equal(sync(a).encounter, undefined)
      assert.equal(sync(b).bond.total, 1)
      run(b, 'endEncounter', { id: invite().id })
      assert.equal(sync(a).encounter, undefined)
      invite()
      run(b, 'sync', { [key]: false })
      assert.equal(sync(a).encounter, undefined)
      run(a, 'sync', { [key]: false })
    }
  } finally {
    service.close()
  }
})
test('all 16 casts meet on the same baseline and return to their own positions in the house and garden', () => {
  for (const first of species)
    for (const second of species)
      for (const place of ['living', 'garden'])
        for (const name of ['hold', 'kiss', 'hug']) {
          const profiles = defaultProfiles(first, second)
          const play = createEncounter()
          const poses = { preload() {}, get: (k) => k, contact: (k) => k }
          const start = 10000
          const event = { place, name, start, id: 'event', until: start + encounterSeconds * 1000 }
          const from = [
            [-2, 0],
            [2, 0],
          ]
          const sample = (ms) => play(event, start + ms, poses, profiles, from, positions(newHome()), [])
          const initial = sample(0)
          const contact = sample(4100)
          const end = sample(8199)
          assert.equal(contact(0).z, contact(1).z)
          assert.equal(contact(0).action, name)
          for (const i of [0, 1]) {
            const f = contact(i)
            assert.ok(f.motion.gesture || f.motion.joint)
            assert.ok(Math.abs(initial(i).x - end(i).x) < 0.001)
            assert.ok(Math.abs(initial(i).z - end(i).z) < 0.001)
          }
          assert.equal(sample(8200), undefined)
        }
})
