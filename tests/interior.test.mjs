import test from 'node:test'
import assert from 'node:assert/strict'
import { createPairService } from '../server/pair.ts'
import {collectPinkStars} from './pinkFixtures.mjs'
import { initial, update, wallet } from '../src/game.ts'
import { newHome, changeHome } from '../src/home/home.ts'
import { catalog, positions, conflict, suggestSpot } from '../src/shop/interior.ts'
test('가구 구매는 별 조각을 한 번만 사용하고 다른 상점과 잔액 공유', () => {
  const now = Date.now()
  const g = { ...initial(now), stars: 50 }
  const paid = update(g, { type: 'buyFurniture', item: 'aquarium' }, now)
  assert.equal(paid.stars, 0)
  assert.equal(wallet(paid).earned, 50)
  for (const action of [
    { type: 'buyFurniture', item: 'aquarium' },
    { type: 'buyDecor', item: 'duck' },
    { type: 'buyBeret' },
  ])
    assert.equal(update(paid, action, now), paid)
})
test('기존 가구 유지, 회전 폭, 벽, 충돌, 이전 편집, 보관 검증', () => {
  let h = changeHome(newHome(), { type: 'expand' }, 0, 0).home
  assert.equal(positions(h).length, 6)
  for (const p of catalog)
    assert.equal(conflict(suggestSpot(p.id, 'living', h), positions(h), true), undefined)
  const spot = { item: 'drawer', room: 'kitchen', turn: 1, x: 7.7, z: 0 }
  const change = { type: 'place', spot, revision: 1 }
  assert.throws(() => changeHome(h, change, 0, 0))
  for (const s of [
    { ...spot, turn: 0 },
    { ...spot, z: NaN },
    { ...spot, turn: 4 },
    { ...spot, x: 0, z: 1.62 },
  ])
    assert.ok(conflict(s, positions(h), true))
  h = changeHome(h, change, 0, 0, ['drawer']).home
  assert.throws(() => changeHome(h, change, 0, 0, ['drawer']))
  h = changeHome(h, { type: 'remove', spot, revision: 2 }, 0, 0, ['drawer']).home
  assert.equal(positions(h).length, 6)
})
test('공동 상점 중복 결제 방지, 동시 참여 시에만 함께 본 TV와 비 구경 기록', () => {
  const service = createPairService(':memory:')
  try {
    const run = (token, action = 'sync', extra = {}) => service.execute({ token, action, ...extra })
    const a = run(null, 'create', { role: 0 }).token,
      b = run(null, 'join', { code: run(a).invite }).token
    const buy = (t) => run(t, 'buyFurniture', { item: 'lamp', sharedHouse: true })
    const act = (t, houseChange) => run(t, 'house', { houseChange })
    for (const p of [a, b])
      run(p, 'sync', { atHome: true, wallet: wallet({ ...initial(Date.now()), stars: 10 }) })
    collectPinkStars(run,a,b)
    assert.deepEqual(buy(a).sharedFurniture, ['lamp'])
    assert.deepEqual(buy(b).furniture, [])
    assert.equal(run(b).pinkStars,40)
    assert.deepEqual(run(a, 'buyDecor', { item: 'pinwheel' }).gardenItems,['pinwheel'])
    act(b, { type: 'place', spot: suggestSpot('lamp', 'living', newHome()), revision: 0 })
    assert.equal(positions(run(a).house).length, 7)
    for (const value of ['tv', 'rain']) {
      const change = { type: 'leisure', value }
      const before = run(a).entries.length
      assert.equal(act(a, change).entries.length, before)
      assert.equal(act(b, change).entries.length, before + 1)
      assert.equal(act(a, change).entries.length, before + 1)
    }
  } finally {
    service.close()
  }
})
