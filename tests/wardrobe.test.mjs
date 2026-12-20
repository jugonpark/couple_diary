import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { createPairService } from '../server/pair.ts'
import { catalog, has, itemById, slots, spent, validOutfit, wardrobe, wearItem } from '../src/shop/wardrobe.ts'
import { initial, restore, update, wallet } from '../src/game.ts'
test('20 unique products, each has artwork, one per category, no rebuy or refund on changes', () => {
  assert.equal(catalog.length, 20)
  assert.equal(new Set(catalog.map((p) => p.flag)).size, 20)
  assert.equal(new Set(catalog.map((p) => p.id)).size, 20)
  const now = Date.now()
  let g = { ...initial(now), stars: 3000 }
  for (const p of catalog) {
    assert.ok(existsSync('public' + p.url))
    const buy = { type: 'buy', item: p.id }
    const wear = { type: 'wear', item: p.id, role: 0, wear: true }
    assert.equal(update(g, wear, now), g)
    g = update(g, buy, now)
    assert.equal(update(g, buy, now), g)
    g = update(g, wear, now)
    const { outfits, inventory } = g.wardrobe
    assert.equal(outfits[1], 0)
    assert.ok(validOutfit(outfits[0], inventory))
    assert.ok(has(outfits[0], p))
    assert.equal(wallet(g).earned, 3000)
  }
  assert.equal(catalog.filter((p) => has(g.wardrobe.outfits[0], p)).length, slots.length)
  assert.equal(3000 - g.stars, spent(g.wardrobe.inventory))
  const crown = itemById('crown')
  assert.equal(wearItem(g.wardrobe.outfits[0], crown, false), g.wardrobe.outfits[0])
})
test('2A local beret save and existing SQLite member retain balance, ownership and wearing', () => {
  const now = Date.now()
  const prev = { ...initial(now), wardrobe: { owned: true, wearing: [true, false] }, stars: 75 }
  globalThis.localStorage = { getItem: () => JSON.stringify(prev) }
  assert.deepEqual(restore(now).wardrobe, wardrobe(1, [1, 0]))
  const file = join(tmpdir(), randomUUID() + '.sqlite')
  let s = createPairService(file)
  try {
    const token = s.execute({ action: 'create', role: 0 }).token
    s.close()
    const db = new DatabaseSync(file)
    db.exec('INSERT INTO wardrobes SELECT id,0,125,1,1 FROM rooms')
    db.close()
    s = createPairService(file)
    const run = (action, data = {}) => s.execute({ token, action, ...data })
    const original = run('sync', { wallet: wallet(restore(now)) })
    assert.deepEqual(original.outfits, [1, 0])
    assert.equal(original.inventory, 1)
    assert.equal(original.wallet.earned, 125)
    const bought = run('buy', { item: 'round' })
    assert.equal(bought.wallet.earned - spent(bought.inventory), 25)
    assert.throws(() => run('buy', { item: 'crown' }))
    assert.throws(() => run('wear', { item: 'straw', wear: true }))
  } finally {
    s.close()
    unlinkSync(file)
  }
})
test('server isolates inventories, accepts only valid outfits, sync cannot reset purchases', () => {
  const s = createPairService(':memory:')
  try {
    const run = (token, action = 'sync', data = {}) => s.execute({ action, token, ...data })
    const a = run(null, 'create', { role: 1 }).token
    const b = run(null, 'join', { code: run(a).invite }).token
    for (const w of [wardrobe(0, [0, 1]), wardrobe(3, [0, 3]), wardrobe(-1), wardrobe(2 ** 22)])
      assert.throws(() => run(a, 'sync', { wallet: { ...w, earned: 500 } }))
    const w = { ...wardrobe(1, [0, 1]), earned: 500 }
    run(a, 'sync', { wallet: w })
    for (const item of ['round', 'beanie', 'tulip']) {
      const first = run(a, 'buy', { item })
      assert.equal(run(a, 'buy', { item }).inventory, first.inventory)
      run(a, 'wear', { item, wear: true, role: 0 })
    }
    assert.throws(() => run(b, 'wear', { item: 'tulip', wear: true, role: 1 }))
    assert.throws(() => run(a, 'buy', { item: 'toString' }))
    const user = run(a, 'sync', { wallet: w })
    assert.ok(has(user.inventory, itemById('beret')))
    assert.equal(user.wallet.earned - spent(user.inventory), 270)
    assert.deepEqual(run(b).outfits, user.outfits)
    assert.equal(run(b).inventory, 0)
    assert.equal(user.outfits[0], 0)
    assert.ok(!has(user.outfits[1], itemById('beret')))
  } finally {
    s.close()
  }
})
