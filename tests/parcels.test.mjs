import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { unlinkSync } from 'node:fs'
import { createPairService } from '../server/pair.ts'
import { wardrobe, spent } from '../src/shop/wardrobe.ts'
import { initial, wallet } from '../src/game.ts'

test('gift debit, ownership, privacy and replay survive SQLite restart', () => {
  const file = join(tmpdir(), randomUUID() + '.sqlite')
  let service = createPairService(file)
  const run = (token, action = 'sync', data = {}) => service.execute({ token, action, ...data })
  const sync = (t, earned, mask = 0) => run(t, 'sync', { wallet: { ...wardrobe(mask), earned } })
  const stars = (p) => p.wallet.earned - spent(p.inventory) - p.giftCost
  const wrap = { paper: 'sky', ribbon: 'honey', letter: '마음에 들면 좋겠다' }
  try {
    const a = run(null, 'create', { role: 1 }).token
    const send = (item = 'beret', w = wrap) => run(a, 'sendParcel', { item, wrap: w })
    const b = run(null, 'join', { code: sync(a, 80).invite }).token
    assert.throws(() => send())
    sync(b, 0)
    assert.throws(() => send('crown'))
    assert.throws(() => send('beret', { ...wrap, paper: 'toString' }))
    assert.throws(() => send('beret', { ...wrap, letter: 'x'.repeat(301) }))
    const sent = send()
    const { id } = sent.parcels[0]
    assert.equal(stars(sent), 30)
    assert.equal(stars(send()), 30)
    assert.equal(send().parcels.length, 1)
    assert.equal(stars(sync(a, 80)), 30)
    assert.throws(() => run(a, 'buy', { item: 'round' }))
    assert.throws(() => run(a, 'openParcel', { id }))
    assert.throws(() => run(b, 'buy', { item: 'beret' }))
    assert.equal(run(b).parcels[0].letter, '')
    service.close()
    service = createPairService(file)
    const stranger = run(null, 'create', { role: 0 }).token
    sync(stranger, 50)
    assert.throws(() => run(stranger, 'openParcel', { id }))
    for (let i = 0; i < 2; i++) {
      const p = run(b, 'openParcel', { id })
      assert.equal(p.parcels[0].letter, wrap.letter)
      assert.equal(stars(p), 0)
      assert.equal(p.inventory, 1)
      const g = { ...initial(Date.now()), giftCost: p.giftCost, wardrobe: wardrobe(p.inventory) }
      assert.equal(wallet(g).earned, 0)
      assert.equal(stars(run(b, 'sync', { wallet: wallet(g) })), 0)
    }
    assert.throws(() => run(b, 'buy', { item: 'round' }))
    assert.equal(run(b, 'wear', { item: 'beret', wear: true }).outfits[0], 1)
    sync(b, 50, 1)
    run(b, 'buy', { item: 'round' })
    sync(a, 200)
    assert.throws(() => send('round'))
    assert.equal(stars(run(a)), 150)
  } finally {
    service.close()
    unlinkSync(file)
  }
})
