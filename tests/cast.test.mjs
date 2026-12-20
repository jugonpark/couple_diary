import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { Group } from 'three'
import { defaultProfile, defaultProfiles, species, validProfile } from '../src/pair.ts'
import { createSockets, figureHeights, spriteKey, isNewAnimal } from '../src/characters/cast.ts'
import { sceneAt } from '../src/moments.ts'
import { embraces } from '../src/characters/affection.ts'
import { dialogue } from '../src/day.ts'
import { createPairService } from '../server/pair.ts'

test('four species have valid profiles, stage and focus dialogue, and packaged pose frames', () => {
  assert.equal(species.length, 4)
  for (const [i, id] of species.entries()) {
    assert.ok(validProfile(defaultProfile(id)))
    for (const stage of [0, 1, 2])
      for (const focus of [false, true]) {
        assert.ok(dialogue(stage, i, 'day', focus, 1, 0))
      }
    assert.ok(existsSync('public/characters/' + id + '.png'))
    const poses = [
      'walk0',
      'walk1',
      'walk2',
      'walk3',
      'run0',
      'run1',
      'run2',
      'sleep',
      'read',
      'sit',
      'jump',
      'land',
      'crouch',
      'laugh',
      'wave',
      'inward',
      'raise',
      'clap',
      'dance',
      'heart',
      'gift',
      'stretch',
    ]
    if (isNewAnimal(id)) poses.push('reach')
    for (const pose of poses) {
      const path = 'public/characters/motion/' + spriteKey(id, pose) + '.webp'
      assert.ok(existsSync(path), path)
    }
  }
})
test('six attachment points follow the actor, flip sides and free busy hands', () => {
  for (const id of species) {
    const root = new Group()
    const { slots, update } = createSockets(root)
    assert.equal(root.children.length, 6)
    const h = figureHeights[id]
    update(id, h, 1, 'idle', false)
    assert.ok(slots.hat.position.y > slots.face.position.y && slots.face.position.y > slots.neck.position.y)
    assert.ok(slots.hat.position.y < h)
    assert.ok(slots.back.position.z < 0)
    const left = slots.leftHand.position.x
    update(id, h, -1, 'walk', false)
    assert.equal(slots.rightHand.position.x, left)
    update(id, h, 1, 'read', false)
    assert.ok(!slots.leftHand.visible && !slots.rightHand.visible && slots.hat.visible)
    update(id, h, 1, 'idle', true)
    assert.ok(Object.values(slots).every((s) => !s.visible))
    update(id, h, 1, 'idle', false)
    assert.ok(Object.values(slots).every((s) => s.visible))
  }
})
test('each hug has a matching illustration and keeps the same partners when reversed', () => {
  const seen = new Set()
  for (const a of species)
    for (const b of species) {
      const profiles = defaultProfiles(a, b)
      const hug = sceneAt('hug', 2.3, 0, profiles, 1)
      if (hug.frame) {
        assert.equal(hug.frame, 'hug2')
        continue
      }
      assert.equal(hug.left, 0)
      const { embrace, mirrored } = hug.affection
      assert.equal(embrace, mirrored ? b + '-' + a : a + '-' + b)
      seen.add(embrace)
      assert.equal(sceneAt('hug', 1.2, 0, profiles, 1).affection.embrace, '')
      assert.equal(sceneAt('hug', 4.7, 0, profiles, 1).affection.embrace, '')
      const hold = sceneAt('hold', 2.3, 0, profiles, 1)
      const kiss = sceneAt('kiss', 2.3, 0, profiles, 1)
      assert.deepEqual(hold.affection.poses, ['hand', 'hand'])
      assert.deepEqual(kiss.affection.poses, ['peck', 'blush'])
      assert.ok(hug.target(1)[0] < kiss.target(1)[0] && kiss.target(1)[0] < hold.target(1)[0])
    }
  assert.deepEqual(seen, new Set(embraces))
})
test('all sixteen species combinations preserve both identities during contact', () => {
  for (const a of species)
    for (const b of species)
      for (const name of ['talk', 'hug', 'kiss', 'hold', 'gift']) {
        const scene = sceneAt(name, 2.3, 0, defaultProfiles(a, b), 1)
        assert.equal(Boolean(scene.frame), [a, b].includes('bear') && [a, b].includes('raccoon'))
        assert.ok(scene.target(scene.left)[0] < 0)
      }
})
test('new animal choices do not become extra member IDs or consume invitations on invalid requests', () => {
  const service = createPairService(':memory:')
  try {
    const run = (token, action = 'sync', args = {}) => service.execute({ token, action, ...args })
    const owner = run(null, 'create', { role: 0, profile: defaultProfile('rabbit') }).token
    const code = run(owner).invite
    assert.throws(() => run(null, 'join', { code, profile: { ...defaultProfile('cat'), species: 'other' } }))
    const partner = run(null, 'join', { code, profile: defaultProfile('cat') }).token
    assert.deepEqual(run(owner).profiles, defaultProfiles('rabbit', 'cat'))
    assert.equal(run(partner).role, 1)
    run(partner, 'profile', { role: 0, profile: { ...defaultProfile('cat'), species: 'bear' } })
    assert.equal(run(owner).profiles[0].species, 'rabbit')
    assert.equal(run(owner).profiles[1].personality, '차분한')
  } finally {
    service.close()
  }
})

test('each animal alternates distinct side steps and has both directional sprint sheets', () => {
  for (const id of species) {
    for (const action of ['walk', 'run']) {
      assert.notEqual(spriteKey(id, action + '0'), spriteKey(id, action + '1'), id + ' ' + action)
    }
  }
  for (const view of ['front', 'back']) {
    assert.ok(existsSync('public/characters/motion/run-' + view + '.png'))
  }
})
