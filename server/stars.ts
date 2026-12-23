import { randomUUID } from 'node:crypto'
import type { GameDB } from './database/postgres.ts'
import type { Edition } from '../src/content.ts'
import type { Role } from '../src/pair.ts'
import { giftCost, type Parcel } from '../src/parcels.ts'
import { good, paidItems, gardenSpent } from '../src/shop/gardenShop.ts'
import { product, furnitureOwned, furnitureSpent } from '../src/shop/interior.ts'
import { spent, itemById, has, wearItem, beret, wardrobe } from '../src/shop/wardrobe.ts'
import { advance, invalid, validateActivity, type Verification } from './starActivities.ts'
import { type StarWallet } from '../src/starWallet.ts'

type Scope = 'account' | 'room'
type Row = { balance: number; revision: number; data: string }
type Owner = { id: string; member?: string | null }
type Input = {
  action?: unknown
  item?: unknown
  wear?: unknown
  role?: unknown
  contentVersion?: unknown
  event?: unknown
  existingOnly?: boolean
  legacy?: unknown
}
export function atomic<T>(db: GameDB, run: () => T): T {
  if (db.isTransaction) return run()
  db.exec('BEGIN IMMEDIATE')
  try {
    const out = run()
    db.exec('COMMIT')
    return out
  } catch (e) {
    if (db.isTransaction) db.exec('ROLLBACK')
    throw e
  }
}

export function starStore(db: GameDB) {
  const query = 'SELECT balance,revision,data FROM star_wallets WHERE scope=? AND owner=?'
  const select = db.prepare(query)
  const lock = db.prepare(query + ('postgres' in db ? ' FOR UPDATE' : ''))
  const insert = db.prepare(
    'INSERT INTO star_wallets(scope,owner,balance,data) VALUES(?,?,?,?) ON CONFLICT DO NOTHING',
  )
  const receipt = db.prepare(
    'INSERT INTO star_entries(scope,owner,receipt,reason,amount,created) VALUES(?,?,?,?,?,?) ON CONFLICT DO NOTHING',
  )
  const save = db.prepare(
    'UPDATE star_wallets SET balance=?,data=?,revision=revision+1 WHERE scope=? AND owner=? AND revision=?',
  )
  function decode(row: Row): StarWallet {
    const { verification, ...fields } = JSON.parse(row.data)
    return { ...fields, canImport: false, stars: Number(row.balance), revision: Number(row.revision) }
  }
  function account(user: Owner): StarWallet {
    const cached = select.get('account', user.id) as Row | undefined
    if (cached) return decode(cached)
    return atomic(db, () => {
      const room = user.member
        ? db
            .prepare('SELECT id,first,role FROM rooms WHERE first=? OR second=?')
            .get(user.member, user.member)
        : undefined
      const role = (room?.first === user.member ? Number(room?.role) : 1 - Number(room?.role)) as Role
      const id = String(room?.id)
      const old = room
        ? db.prepare('SELECT earned,owned,wearing FROM wardrobes WHERE room=? AND member=?').get(id, role)
        : undefined
      const inventory = Number(old?.owned ?? 0)
      const furniture = old
        ? furnitureOwned(
            db
              .prepare('SELECT item FROM furniture_goods WHERE room=? AND member=?')
              .all(id, role)
              .map((r) => r.item),
          )
        : []
      const gardenItems = old
        ? paidItems(
            db
              .prepare('SELECT item FROM garden_goods WHERE room=? AND member=?')
              .all(id, role)
              .map((r) => r.item),
          )
        : []
      const gifts = old
        ? giftCost(
            db.prepare('SELECT sender,item,price,opened FROM parcels WHERE room=?').all(id) as Parcel[],
            role,
          )
        : 0
      const purchaseOffset = old
        ? Number(
            db.prepare('SELECT delta FROM purchase_offsets WHERE room=? AND member=?').get(id, role)?.delta ??
              0,
          )
        : 0
      const earned = Number(old?.earned ?? 0)
      const saved = old && db.prepare('SELECT home_data FROM user_spaces WHERE owner_id=?').get(user.id)
      const progress = saved && JSON.parse(String(saved.home_data))?.__personalProgressV1?.value
      const legacyXp = Number.isSafeInteger(progress?.xp) ? 0 : earned
      const stars =
        earned -
        spent(inventory) -
        gardenSpent(gardenItems) -
        furnitureSpent(furniture) -
        gifts -
        purchaseOffset
      if (!Number.isSafeInteger(stars) || stars < 0) throw Error('기존 별 조각 내역을 확인해 주세요.')
      const outfits = [0, 0]
      if (old) outfits[role] = Number(old.wearing)
      if (
        insert.run(
          'account',
          user.id,
          stars,
          JSON.stringify({
            inventory,
            outfits,
            furniture,
            gardenItems,
            purchaseOffset,
            giftCost: gifts,
            legacyXp,
            canImport: false,
          }),
        ).changes &&
        old
      )
        receipt.run('account', user.id, 'legacy', 'legacy', stars, Date.now())
      return decode(select.get('account', user.id) as Row)
    })
  }
  function pink(room: string) {
    return Number(select.get('room', room)?.balance ?? 0)
  }
  // Serialize before checking inventory. Receipts and balance changes commit together.
  function change(
    scope: Scope,
    id: string,
    run: (w: StarWallet) => { reason: string; amount: number; key?: string } | void,
  ) {
    return atomic(db, () => {
      if (scope === 'room') insert.run(scope, id, 0, '{}')
      const row = lock.get(scope, id) as Row | undefined
      if (!row) throw Error('별 조각을 먼저 동기화해 주세요.')
      const w = decode(row)
      const event = run(w)
      if (!event) return
      const { amount, reason, key = randomUUID() } = event
      if (!receipt.run(scope, id, key, reason, amount, Date.now()).changes) return
      const { revision, stars, ...data } = w
      if (!Number.isSafeInteger(stars + amount) || stars + amount < 0)
        throw Error((scope === 'room' ? '핑크별' : '별 조각') + '이 부족해요.')
      if (
        !save.run(
          stars + amount,
          JSON.stringify({ ...data, verification: JSON.parse(row.data).verification }),
          scope,
          id,
          revision,
        ).changes
      )
        throw Error('지갑을 다시 확인해 주세요.')
    })
  }
  function reward(scope: Scope, id: string, amount: number, reason: string, key?: string) {
    change(scope, id, () => ({ amount, reason, key }))
  }
  function purchase(id: string, input: Input, edition: Edition, role: Role) {
    const { action, item } = input
    const price = (kind: string, p: { id: string; price: number }) => {
      if ((input.contentVersion ?? 0) !== edition.version) throw Error('가격을 다시 확인해 주세요.')
      return Number(edition.values[kind + '.' + p.id + '.price'] ?? p.price)
    }
    change('account', id, (w) => {
      const decor = action === 'buyDecor'
      const furniture = action === 'buyFurniture'
      const p = decor
        ? good(item)
        : furniture
          ? product(item)
          : action === 'buyBeret' || action === 'wearBeret'
            ? beret
            : itemById(item)
      if (!p?.price) throw Error('상품을 확인해 주세요.')
      const kind = decor ? 'garden' : furniture ? 'home' : 'wear'
      if ('flag' in p) {
        if (action === 'wear' || action === 'wearBeret') {
          if (!has(w.inventory, p) || typeof input.wear !== 'boolean')
            throw Error('착용할 소품을 확인해 주세요.')
          const next = wearItem(w.outfits[role], p, input.wear)
          if (next === w.outfits[role]) return
          w.outfits[role] = next
          return { reason: 'wear:' + p.id, amount: 0 }
        }
        if (has(w.inventory, p)) return
        w.inventory |= p.flag
      } else if ('w' in p) {
        if (w.furniture.includes(p.id)) return
        w.furniture.push(p.id)
      } else {
        if (w.gardenItems.includes(p.id)) return
        w.gardenItems.push(p.id)
      }
      const amount = price(kind, p)
      w.purchaseOffset += amount - p.price
      return { reason: kind + ':' + p.id, amount: -amount }
    })
  }
  function handle(user: Owner, input: Input, edition: () => Edition) {
    const current = account(user)
    if (input.action === 'importLegacyStars') {
      // Unsigned local data can corroborate an existing account record, never create one.
      const expected = {
        ...wardrobe(current.inventory, current.outfits),
        stars: current.stars,
        furniture: current.furniture,
        gardenItems: current.gardenItems,
        purchaseOffset: current.purchaseOffset,
        giftCost: current.giftCost,
      }
      const raw = input.legacy as Record<string, unknown>
      if (
        !raw ||
        Object.keys(raw).length !== Object.keys(expected).length ||
        Object.entries(expected).some(([k, v]) => JSON.stringify(raw[k]) !== JSON.stringify(v))
      )
        throw Error('계정 내역과 일치하지 않아 적립하지 않았어요. 기기 원본은 그대로예요.')
      return current
    } else if (input.action === 'starEvents') {
      invalid()
    } else if (input.action === 'starActivity') {
      const e = validateActivity(input.event)
      atomic(db, () => {
        const row = lock.get('account', user.id) as Row
        const data = JSON.parse(row.data)
        const state: Verification = data.verification ?? { tasks: ['0', '1', '2'] }
        const now = Date.now()
        const key = 'command:' + e.id
        if (
          db
            .prepare("SELECT 1 FROM star_entries WHERE scope='account' AND owner=? AND receipt=?")
            .get(user.id, key)
        )
          return
        // A locally completed timer may have lost the start acknowledgement.
        // Never open a new timer for that replay.
        if (input.existingOnly && e.kind === 'start') invalid()
        const record = (k: string, amount = 0) => {
          if (!receipt.run('account', user.id, k, e.kind, amount, now).changes) invalid()
        }
        const amount = advance(state, e, now, record)
        record(key, amount)
        const balance = Number(row.balance) + amount
        if (
          !Number.isSafeInteger(balance) ||
          !save.run(
            balance,
            JSON.stringify({ ...data, verification: state }),
            'account',
            user.id,
            row.revision,
          ).changes
        )
          invalid()
      })
    } else if (input.action !== 'readStars') {
      if (user.member || (input.role !== 0 && input.role !== 1)) throw Error('개인 상점을 다시 열어 주세요.')
      purchase(user.id, input, edition(), input.role)
    }
    return account(user)
  }
  return { account, pink, change, purchase, reward, handle }
}
