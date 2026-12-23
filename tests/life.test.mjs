import assert from 'node:assert/strict'
import test from 'node:test'
import { changeHome, newHome } from '../src/home/home.ts'
import { createPairService } from '../server/pair.ts'
import { limit } from '../src/pair.ts'
import { sites, stamps, journey } from '../src/travel/trails.ts'
import { initial, wallet, traveler } from '../src/game.ts'
import { walkTo } from '../src/home/houseWalk.ts'
import { positions, size } from '../src/shop/interior.ts'
import { outings, yardPoint, yardStop } from '../src/home/yard.ts'
test('island paths pass the gate, stay on land, and reach every stop both ways', () => {
  const home = newHome()
  for (const p of outings) {
    const target = { type: 'step', room: 'living', x: p.x, z: p.z }
    const moved = changeHome(home, target, 0, 0).home
    const step = moved.steps[0]
    assert.equal(yardStop(step.x, step.z), outings.indexOf(p))
    for (const reverse of [false, true]) {
      // homeZone isolates outdoor (z > 3.25) from indoor (z <= 3.25); test full yard round-trip from the outdoor gate doorstep.
      const doorstep = [0, 3.5]
      const start = reverse ? [p.x, p.z] : doorstep
      const goal = reverse ? { x: doorstep[0], z: doorstep[1] } : step
      const route = walkTo(
        positions(home),
        { ...goal, room: 'living', item: 'table', turn: 0 },
        start,
        0,
        true,
        'outdoor',
      )
      assert.deepEqual(route.at(-1), [goal.x, goal.z])
      let [x, z] = start
      for (const [tx, tz] of route) {
        const count = Math.ceil(Math.hypot(tx - x, tz - z) * 4)
        for (let j = 0; j < count; j++)
          assert.ok(yardPoint(x + ((tx - x) * j) / count, z + ((tz - z) * j) / count))
        x = tx
        z = tz
      }
    }
  }
  for (const [x, z] of [
    [5, 4],
    [2.5, 16.5],
    [14.6, 11.4],
    [16.5, 11],
    [0, 21],
    [50, 0],
  ])
    assert.throws(() => changeHome(home, { type: 'step', room: 'living', x, z }, 0, 0))
})

test('floor movement routes around objects and releases on interaction', () => {
  const home = newHome()
  const step = { type: 'step', room: 'living', x: -3, z: 1.6 }
  const next = changeHome(home, step, 0, 0).home
  assert.equal(next.steps[0].x, -3)
  assert.throws(() => changeHome(home, { ...step, room: 'bedroom' }, 0, 0))
  assert.throws(() => changeHome(home, { ...step, x: NaN }, 0, 0))
  const route = walkTo(positions(home), { ...step, item: 'table', turn: 0 }, [1, 0], 0, true)
  for (const [x, z] of route)
    for (const spot of positions(home)) {
      const [w, d] = size(spot)
      assert.ok(Math.abs(x - spot.x) >= w / 2 + 0.14 || Math.abs(z - spot.z) >= d / 2 + 0.12)
    }
  assert.equal(changeHome(next, { type: 'act', value: 'bed' }, 0, 0).home.steps[0], undefined)
})
test('solo trail expansion and daily meal can be earned without a partner', () => {
  let h = newHome()
  assert.throws(() => changeHome(h, { type: 'collect', stage: 2, site: 2 }, 0, 0))
  for (const [stage, site] of [
    [2, 0],
    [2, 1],
    [1, 0],
    [2, 2],
  ]) {
    const change = { type: 'collect', stage, site }
    assert.deepEqual(limit(sites[site].point, stage, stamps(h)), sites[site].point)
    const result = changeHome(h, change, 0, 0)
    h = result.home
    assert.equal(result.stars, 10)
    assert.throws(() => changeHome(h, change, 0, 0))
  }
  for (const start of [10000, 30000]) {
    h = changeHome(h, { type: 'cook', recipe: 'gambas' }, 0, start).home
    const meal = changeHome(h, { type: 'serve', start }, 0, start + 10000)
    assert.equal(meal.stars, start === 10000 ? 10 : 0)
    h = meal.home
  }
})
test('couple chat, steps, shared stamps, bonus and room isolation', (t) => {
  const service = createPairService(':memory:')
  const run = (token, action = 'sync', data = {}) => service.execute({ token, action, ...data })
  const house = (u, houseChange) => run(u, 'house', { houseChange })
  const sync = (u) => run(u, 'sync', { walking: true, wallet: wallet(initial(Date.now())) })
  try {
    const a = run(null, 'create', { role: 0 }).token
    const b = run(null, 'join', { code: sync(a).invite }).token
    const c = run(null, 'create', { role: 0 }).token
    sync(b)
    house(a, { type: 'message', text: '점심 먹었어?', author: 1 })
    assert.equal(sync(b).house.messages[0].author, 0)
    assert.equal(sync(c).house.messages, undefined)
    assert.throws(() => house(b, { type: 'message', text: ' '.repeat(4) }))
    house(b, { type: 'step', room: 'living', x: 1, z: 0 })
    assert.equal(sync(a).house.steps[1].x, 1)
    house(b, { type: 'step', room: 'living', x: 0.5, z: 19.5 })
    assert.equal(sync(a).house.steps[1].z, 19.5)
    assert.equal(sync(c).house.steps?.[1], undefined)
    const claim = { type: 'collect', stage: 0, site: 0 }
    assert.throws(() => house(a, claim))
    for (const u of [a, b]) {
      run(u, 'move', { point: sites[0].point, stage: 0 })
      house(u, claim)
      assert.throws(() => house(u, claim))
      assert.equal(sync(u).wallet.earned, 0)
      assert.equal(sync(u).pinkStars,u===a?10:20)
    }
    assert.equal(stamps(sync(a).house), 3)
    assert.equal(sync(b).entries.length, 2)
    assert.equal(sync(c).entries.length, 0)
    assert.equal(run(a, 'trip', { destination: 2 }).stage, 2)
    assert.equal(sync(b).stage, 2)
    const start = Date.now()
    t.mock.method(Date, 'now', () => start)
    house(a, { type: 'cook', recipe: 'gambas' })
    house(b, { type: 'join', start })
    t.mock.method(Date, 'now', () => start + 6500)
    house(b, { type: 'serve', start })
    assert.equal(sync(a).pinkStars, 40)
    assert.equal(sync(b).pinkStars, 40)
    assert.equal(sync(c).pinkStars,0)
    assert.equal(sync(c).wallet.earned, 0)
    assert.throws(() => house(a, { type: 'serve', start }))
  } finally {
    service.close()
  }
})

test('여행 퀘스트는 저장된 도장을 인정하고 개인별 칭호와 다음 목표를 구분한다', () => {
  const home = newHome()
  assert.equal(journey(home, 2).objective, '소라 줍기')
  home.marks = { '2-0': 1, '2-1': 1 }
  assert.equal(journey(home, 2).locked, true)
  home.marks['0-0'] = 1
  assert.equal(journey(home, 2).objective, '등대에 소원 빌기')
  home.marks['2-2'] = 3
  assert.equal(journey(home, 2, 0).complete, true)
  assert.equal(journey(home, 2, 1).progress, 1)
  assert.equal(journey(home, 2, 1).complete, false)
  assert.equal(journey(home, 0).progress, 1)
})
test('여행 레벨은 별 조각 적립과 지출에 관계없이 여행 XP를 따른다', () => {
  const game = initial(0)
  assert.equal(traveler(game).level, 1)
  game.stars = 52
  assert.deepEqual(traveler(game), { level: 1, progress: 0 })
  game.travelXp = 52
  assert.deepEqual(traveler(game), { level: 2, progress: 2 })
  game.giftCost = 30
  game.stars -= 30
  assert.deepEqual(traveler(game), { level: 2, progress: 2 })
})
