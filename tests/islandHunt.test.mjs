import test from 'node:test'
import assert from 'node:assert/strict'
import { changeHome, newHome } from '../src/home/home.ts'
import { limit } from '../src/pair.ts'
import { allSites, trailOpen, journey, biteDelay, biteEnd } from '../src/travel/trails.ts'
import { createPairService } from '../server/pair.ts'
import { initial, wallet } from '../src/game.ts'

test('solo discovery timing, unlock and save preserve all three original quest titles', () => {
  for (const stage of [0, 1, 2]) {
    let h = newHome()
    const claim = (site, now = 0) => changeHome(h, { type: 'collect', site, stage }, 0, now)
    for (const i of [3, 4, 5, 6, 7])
      assert.deepEqual(limit(allSites[i].point, stage, i === 7 ? 3 : 0), allSites[i].point)
    assert.throws(() => claim(7))
    assert.throws(() => claim(3))
    h = changeHome(h, { type: 'cast', stage }, 0, 0).home
    assert.throws(() => claim(3, biteDelay - 1))
    assert.throws(() => claim(3, biteEnd))
    h = claim(3, biteDelay).home
    for (const i of [4, 5, 6]) {
      h = claim(i).home
      assert.throws(() => claim(i))
    }
    assert.ok(trailOpen(JSON.parse(JSON.stringify(h)), stage))
    assert.ok(claim(7).entry.text.includes(allSites[7].finds[stage]))
    assert.equal(journey(h, stage).progress, 0)
  }
})
test('paired explorers split clues, share a hidden spot and cannot claim at a distance', (t) => {
  const s = createPairService(':memory:')
  try {
    const run = (token, action = 'sync', data = {}) => s.execute({ token, action, ...data })
    const sync = (u) => run(u, 'sync', { walking: true, wallet: wallet(initial(Date.now())) })
    const a = run(null, 'create', { role: 0 }).token,
      b = run(null, 'join', { code: sync(a).invite }).token
    sync(b)
    let now = Date.now()
    t.mock.method(Date, 'now', () => now)
    const move = (token, site) => run(token, 'move', { point: allSites[site].point, stage: 0 })
    const take = (token, site, type = 'collect') =>
      run(token, 'house', { houseChange: { stage: 0, site, type } })
    assert.throws(() => take(a, 3, 'cast'))
    move(a, 3)
    take(a, 3, 'cast')
    now += 3000
    take(a, 3)
    for (const i of [4, 5, 6]) {
      move(b, i)
      take(b, i)
    }
    assert.ok(trailOpen(sync(a).house, 0))
    assert.throws(() => take(a, 7))
    move(a, 7)
    take(a, 7)
    move(b, 7)
    take(b, 7)
    assert.equal(sync(a).house.marks['0-7'], 3)
    assert.equal(sync(b).entries.length, 6)
    assert.throws(() => take(b, 7))
  } finally {
    s.close()
  }
})
