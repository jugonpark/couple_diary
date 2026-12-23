import test from 'node:test'
import assert from 'node:assert/strict'
import { createPairService } from '../server/pair.ts'
import {collectPinkStars} from './pinkFixtures.mjs'
import { initial, wallet } from '../src/game.ts'
import { newHome, changeHome, readHome, routine } from '../src/home/home.ts'
import { suggestSpot } from '../src/shop/interior.ts'
import { walkTo } from '../src/home/houseWalk.ts'
test('수족관 먹이는 서울 날짜별 한 번, 보관해도 성장 유지', () => {
  let h = newHome()
  const use = { type: 'use', value: 'aquarium' }
  const act = (change, now = 0) => (h = changeHome(h, change, 0, now, ['aquarium']).home)
  assert.throws(() => act(use))
  const spot = suggestSpot('aquarium', 'living', h)
  act({ type: 'place', spot, revision: 0 })
  act(use)
  assert.deepEqual(readHome(h), h)
  act({ type: 'feed' })
  assert.throws(() => act({ type: 'feed' }))
  act({ type: 'feed' }, 15 * 3600 * 1000)
  act({ type: 'remove', spot, revision: 1 })
  assert.equal(h.activities[0], 'auto')
  assert.equal(h.fish.meals, 2)
  assert.throws(() => act({ type: 'feed' }))
})
test('함께 거울 앞으로 이동한 뒤 유효한 사진만 공유', (t) => {
  process.env.DIARY_PHOTO_BUDGET_BYTES='42'
  t.after(()=>{delete process.env.DIARY_PHOTO_BUDGET_BYTES})
  const service = createPairService(':memory:')
  try {
    const run = (token, action = 'sync', extra = {}) => service.execute({ token, action, ...extra })
    const a = run(null, 'create', { role: 0 }).token,
      b = run(null, 'join', { code: run(a).invite }).token
    const act = (t, houseChange) => run(t, 'house', { houseChange })
    for (const p of [a, b])
      run(p, 'sync', { atHome: true, wallet: wallet({ ...initial(Date.now()), stars: 100 }) })
    collectPinkStars(run,a,b)
    run(a, 'buyFurniture', { item: 'mirror', sharedHouse: true })
    act(b, { type: 'place', spot: suggestSpot('mirror', 'living', newHome()), revision: 0 })
    const join = { type: 'use', value: 'mirror' },
      photo = {
        type: 'portrait',
        image: 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA',
      }
    act(a, join)
    assert.throws(() => act(a, photo))
    act(b, join)
    assert.throws(() => act(a, { ...photo, image: 'invalid' }))
    act(a, photo)
    assert.throws(()=>act(a, photo),{status:413})
    assert.equal(run(b).entries[0].image, photo.image)
  } finally {
    service.close()
  }
})
test('기분과 종별 취향에 맞춰 배치된 가구만 선택', () => {
  const cat = { species: 'cat' }
  assert.equal(routine(cat, 'bright', 0, null, ['speaker', 'aquarium']), 'speaker')
  assert.equal(routine(cat, 'bright', 2, null, ['speaker', 'aquarium']), 'aquarium')
  assert.equal(routine(cat, 'sleepy', 0, null, ['speaker']), 'bed')
})
test('회전한 가구를 피해 거울 앞 빈 자리로 이동', () => {
  const goal = { item: 'mirror', room: 'living', x: 2, z: 0, turn: 0 }
  const route = walkTo([goal, { item: 'bed', room: 'living', x: 0, z: 0, turn: 1 }], goal, [-3, 0], 1)
  assert.ok(route.some(([, z]) => Math.abs(z) > 1.43))
  assert.ok(route.at(-1)[0] > 2)
})
