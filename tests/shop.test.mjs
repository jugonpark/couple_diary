import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, update, wallet } from '../src/game.ts'
import { createPairService } from '../server/pair.ts'
test('local purchase is idempotent, unowned wardrobe cannot equip, and equipment survives a new day', () => {
  const now = Date.now()
  const g = initial(now)
  const buy = (s) => update(s, { type: 'buyBeret' }, now)
  const equip = (s, wear) => update(s, { type: 'wearBeret', role: 1, wear }, now)
  assert.equal(buy(g), g)
  assert.equal(equip(g, true), g)
  const paid = buy({ ...g, stars: 80 })
  assert.equal(paid.stars, 30)
  assert.equal(wallet(paid).earned, 80)
  assert.equal(buy(paid), paid)
  const next = update(equip(paid, true), { type: 'tick' }, now + 86400000)
  assert.deepEqual(next.wardrobe.wearing, [false, true])
  assert.equal(next.stars, 30)
})
test('server imports lifetime totals once, validates ownership and keeps each member’s balance private', () => {
  const db = createPairService(':memory:')
  try {
    const run = (token, action = 'sync', args = {}) => db.execute({ token, action, ...args })
    const owner = run(null, 'create', { role: 0 }).token
    const guest = run(null, 'join', { code: run(owner).invite }).token
    const sync = (earned, owned = false) =>
      run(owner, 'sync', { wallet: { earned, owned, wearing: [false, false] } })
    assert.throws(() => sync(-1))
    sync(40)
    assert.throws(() => run(owner, 'buyBeret', { wallet: { earned: 500 } }))
    assert.throws(() => run(owner, 'wearBeret', { wear: true }))
    assert.equal(sync(40).wallet.earned, 40)
    sync(80)
    const bought = run(owner, 'buyBeret').wallet
    assert.deepEqual(bought, { earned: 80, owned: true })
    assert.deepEqual(run(owner, 'buyBeret').wallet, bought)
    assert.deepEqual(sync(0).wallet, bought)
    run(owner, 'wearBeret', { role: 1, wear: true })
    assert.deepEqual(run(guest).hats, [true, false])
    assert.equal(run(guest).wallet, null)
    assert.throws(() => run(guest, 'wearBeret', { role: 0, wear: false }))
    run(guest, 'sync', { wallet: { earned: 60, owned: true, wearing: [false, true] } })
    assert.deepEqual(run(owner).hats, [true, true])
    assert.deepEqual(run(owner, 'wearBeret', { wear: false }).hats, [false, true])
  } finally {
    db.close()
  }
})
