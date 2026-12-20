import assert from 'node:assert/strict'
import test from 'node:test'
import { defaultProfiles, species } from '../src/pair.ts'
import { idleTogether } from '../src/characters/idleTogether.ts'

const poses = { get() {}, preload() {} }
const starts = [[-1, 0.45], [1, 0.45]]

test('all ordered pairs approach, tease and nap facing their partner', () => {
  for (const a of species) for (const b of species) {
    const idle = idleTogether('travel')
    const at = dt => idle(dt, true, poses, defaultProfiles(a,b), starts)
    const close = at(2.8)
    assert.equal(close(0).action, 'nestle')
    assert.ok(close(0).x < close(1).x && close(1).x - close(0).x < 1.1)
    assert.equal(at(3.3), undefined)
    const joke = at(1.8)
    assert.ok(joke(1).motion.extraLift > 0)
    assert.equal(joke(0).motion.dialogue, 'surprise')
    assert.equal(at(4.3), undefined)
    const nap = at(2.8)
    assert.equal(nap(0).motion.pose, 'sleep')
    assert.equal(nap(0).motion.inward, true)
    assert.ok(nap(1).motion.delivery.bow > 0)
  }
})

test('manual control cancels an approach and requires a fresh idle interval', () => {
  for (const place of ['garden', 'living']) {
    const idle = idleTogether(place)
    const at = (dt, allowed = true) => idle(dt, allowed, poses, defaultProfiles(), starts)
    assert.equal(at(6), undefined)
    assert.equal(at(1.5)(0).action, 'nestle')
    assert.equal(at(0.01, false), undefined)
    assert.equal(at(6.9), undefined)
    assert.equal(at(0.2)(0).action, 'nestle')
  }
})
