import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, rmSync } from 'node:fs'
import { publish, history, current } from '../server/contentStore.ts'
import { applyEdition, fields, promotion, validate } from '../src/content.ts'
import { createPairService } from '../server/pair.ts'
import { wallet, initial, update } from '../src/game.ts'
import { flowers } from '../src/garden/flowerCatalog.ts'
import { recipes } from '../src/cooking/campDinner.ts'
import { arrivals } from '../src/seasonTalk.ts'
import { spent, beret } from '../src/shop/wardrobe.ts'
import { gardenSpent } from '../src/shop/gardenShop.ts'
import { furnitureSpent } from '../src/shop/interior.ts'

function folder(t, close) {
  const root = mkdtempSync(join(tmpdir(), 'trip-content-'))
  t.after(() => {
    close?.()
    rmSync(root, { recursive: true, force: true })
  })
  return root
}
test('only known content, valid dates, bounded prices and plain text can be published', () => {
  assert.equal(fields.length, new Set(fields.map((x) => x.key)).size)
  for (const bad of [
    { 'wear.beret.id': 'x' },
    { 'wear.beret.price': 0 },
    { 'wear.beret.price': '30' },
    { 'wear.beret.price': 1.5 },
    { 'event.quest': 501 },
    { 'event.start': '2026-02-29', 'event.end': '2026-03-01' },
    { 'event.end': '2027-01-01' },
    { 'event.start': '2027-02-01', 'event.end': '2027-01-01' },
    { 'wear.beret.name': '<img>' },
    { 'garden.lamp.price': 1 },
    JSON.parse('{"__proto__":0}'),
  ])
    assert.throws(() => validate(bad))
})
test('version conflicts, separate target, rollback and history limit', (t) => {
  const root = folder(t),
    other = folder(t)
  const edit = { version: 0, values: { 'wear.beret.name': '딸기 모자' } }
  publish(root, edit, 'test')
  assert.throws(() => publish(root, edit, 'stale'))
  assert.equal(current(other).version, 0)
  assert.equal(publish(root, { version: 1, restore: 0 }, 'test').version, 2)
  assert.deepEqual(current(root).values, {})
  for (let version = 2; version < 24; version++)
    publish(root, { version, values: { 'wear.beret.price': version } }, 'test')
  assert.equal(history(root).length, 20)
  assert.throws(() => publish(root, { version: 24, restore: 0 }, 'test'))
})
test('app text and local price overrides preserve original costs, previous purchases and lifetime earnings', (t) => {
  const now = Date.now(),
    game = { ...initial(now), stars: 200 }
  const old = update(game, { type: 'buy', item: 'beret' }, now)
  const flower = flowers[0],
    recipe = recipes[0],
    original = recipe.name
  const reset = () => applyEdition({ version: 0, values: {} })
  t.after(reset)
  applyEdition({
    version: 1,
    values: {
      'wear.beret.price': 32,
      'garden.pinwheel.price': 19,
      'home.lamp.price': 12,
      ['flower.' + flower.id + '.meaning']: '행복',
      ['recipe.2.' + recipe.id + '.name']: '여행의 맛',
      'arrival.여름.0': '여름이야!',
    },
  })
  assert.equal(flower.meaning, '행복')
  assert.equal(recipe.name, '여행의 맛')
  assert.equal(arrivals.여름[0], '여름이야!')
  assert.equal(wallet(old).earned, 200)
  assert.equal(old.stars, 150)
  let g = game
  for (const [type, item] of [
    ['buy', 'beret'],
    ['buyFurniture', 'lamp'],
    ['buyDecor', 'pinwheel'],
  ])
    g = update(g, { type, item }, now)
  assert.equal(g.stars, 137)
  assert.equal(wallet(g).earned, 200)
  reset()
  assert.equal(recipe.name, original)
  assert.equal(beret.price, 50)
  assert.equal(wallet(g).earned, 200)
  const service = createPairService(
    join(
      folder(t, () => service.close()),
      'pair.sqlite',
    ),
  )
  const token = service.execute({ action: 'create', role: 0 }).token
  const synced = service.execute({ action: 'sync', token, wallet: wallet(g) })
  assert.equal(synced.purchaseOffset, -7)
  assert.equal(synced.wallet.earned, 200)
})
test('purchases retain costs after repricing, server restart and rollback; claims remain idempotent', (t) => {
  const dir = folder(t, () => service.close()),
    file = join(dir, 'pair.sqlite')
  let service = createPairService(file)
  const run = (token, action = 'sync', args = {}) => service.execute({ token, action, ...args })
  const a = run(null, 'create', { role: 0 }).token
  const b = run(null, 'join', { code: run(a).invite }).token
  for (const token of [a, b]) run(token, 'sync', { wallet: wallet({ ...initial(Date.now()), stars: 200 }) })
  const balance = (p) =>
    p.wallet.earned -
    spent(p.inventory) -
    gardenSpent(p.gardenItems) -
    furnitureSpent(p.furniture) -
    p.giftCost -
    p.purchaseOffset
  assert.equal(balance(run(a, 'buy', { item: 'beret' })), 150)
  const day = run(a).daily.today.day
  const values = {
    'wear.beret.price': 20,
    'home.lamp.price': 23,
    'garden.pinwheel.price': 6,
    'event.start': day,
    'event.end': day,
    'event.attendance': 12,
  }
  publish(dir, { version: 0, values }, 'test')
  assert.equal(promotion('2000-01-01', values), null)
  assert.equal(balance(run(a)), 150)
  assert.throws(() => run(b, 'buy', { item: 'beret' }), /새로고침/)
  const purchase = () => run(b, 'buy', { item: 'beret', contentVersion: 1 })
  assert.equal(balance(purchase()), 180)
  assert.equal(balance(purchase()), 180)
  run(b, 'buyDecor', { item: 'pinwheel', contentVersion: 1 })
  assert.equal(balance(run(b, 'buyFurniture', { item: 'lamp', contentVersion: 1 })), 151)
  const claim = (version) =>
    run(b, 'claimPrize', { answerDay: day, prize: 'attendance', contentVersion: version })
  assert.equal(balance(claim(1)), 163)
  publish(dir, { version: 1, restore: 0 }, 'test')
  service.close()
  service = createPairService(file)
  assert.equal(balance(claim(2)), 163)
  assert.equal(balance(run(a)), 150)
})
