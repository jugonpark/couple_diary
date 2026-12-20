import { test } from 'node:test'
import assert from 'node:assert/strict'
import { strideRig, upperMotion, views, landmarks, paws } from '../src/characters/handStride.ts'
import { species } from '../src/pair.ts'

test('head anticipates the chest and the chest settles after the head at any refresh rate', () => {
  for (const fps of [30, 60, 120]) {
    const advance = upperMotion()
    for (let i = 0; i < fps; i++) advance(1 / fps, 1, false)
    let pose
    for (let i = 0; i < fps / 20; i++) pose = advance(1 / fps, -1, false)
    assert.ok(pose.look < 0 && pose.chest > 0)
    for (let i = 0; i < fps; i++) advance(1 / fps, -1, false)
    for (let i = 0; i < fps / 10; i++) pose = advance(1 / fps, 0, false)
    assert.ok(Math.abs(pose.look) < 0.05 && pose.chest < -0.4)
    for (let i = 0; i < fps; i++) pose = advance(1 / fps, 0, false)
    assert.ok(Math.abs(pose.chest) < 0.001)
    assert.deepEqual(advance(1 / fps, 1, true), { look: 0, chest: 0 })
  }
})

test('painted wrists retain a common reach in every view while the free arm swings', () => {
  for (const id of species)
    for (const view of views) {
      const rig = strideRig(id, view)
      const { position, uv } = rig.geometry.attributes
      const [a, b, y] = paws[view][id]
      const [, , split, , sole] = landmarks[view][id]
      const center = view === 'side' && id === 'rabbit' ? 188 : split
      const h = { side: 334, front: 324, back: 322 }[view]
      const wrists = [a, b].map((x) => {
        for (let i = 8; i < uv.count; i++)
          if (Math.abs(362 * uv.getX(i) - x) < 0.001 && Math.abs(362 * (1 - uv.getY(i)) - y) < 0.001) return i
        assert.fail('missing paw landmark')
      })
      for (const facing of [-1, 1])
        for (const held of [-1, 1]) {
          const index = held * facing < 0 ? 0 : 1
          const wrist = wrists[index],
            free = wrists[1 - index]
          const arc = []
          for (const phase of [Math.PI / 2, Math.PI * 1.5]) {
            rig.advance(
              { phase, heading: facing, depth: 0, walking: true },
              0.2,
              facing,
              { look: facing, chest: 0.6 },
              held * facing,
            )
            const x = (facing * ((position.getX(wrist) + 0.5) * 362 - center)) / h
            const height = (position.getY(wrist) * 362 - 362 + sole) / h
            assert.ok(Math.abs(x - held * 0.325) < 1e-5 && Math.abs(height - 0.33) < 1e-5)
            arc.push(position.getY(free))
          }
          assert.ok(Math.abs(arc[0] - arc[1]) > 0.04)
        }
      const solo = []
      for (const phase of [Math.PI / 2, Math.PI * 1.5]) {
        rig.advance({ phase, heading: 1, depth: 0, walking: true }, 0.25, 1)
        solo.push(wrists.map((i) => position.getY(i)))
      }
      assert.ok(solo[0][0] > solo[1][0] && solo[0][1] < solo[1][1])
      rig.geometry.dispose()
    }
})
