import { randomUUID } from 'node:crypto'
import { digest, HttpError, type Account } from './accounts.ts'
import { validEntry, validEntryFields, type Entry } from '../src/pair.ts'
import type { GameDB } from './database/postgres.ts'
import type { PhotoStorage } from './database/photoStorage.ts'
import { saveOnce } from './database/saveOnce.ts'
import { finishRemoval, stageRemoval } from './database/privateCleanup.ts'
import { interior, yardPlan, type Interior, type Yard } from '../src/home/personalLayout.ts'
import { initialYard, sanitizeIslandTier, type IslandTier, type YardInventoryItem } from '../src/home/yard.ts'
import { ISLAND_EXPAND_COST, yardCatalogItem } from '../src/shop/yardCatalog.ts'
import type { starStore } from './stars.ts'

import { characterSlot } from './personalCharacter.ts'
import { cleanProgress, mergeProgress, type Progress } from '../src/accountProgress.ts'

// The original API and the visitor DTO only handle the legacy/public fields.
const slot = '__personalLayoutV1'
const progressSlot = '__personalProgressV1'
export const islandSlot = '__personalIslandTierV1'
function publicFields(raw: string) {
  const value = JSON.parse(raw)
  delete value[slot]
  delete value[progressSlot]
  delete value[characterSlot]
  delete value[islandSlot]
  return value
}
function updatePublic(raw: string, input: unknown) {
  if (!input || typeof input !== 'object') return raw
  const saved = JSON.parse(raw)
  if (Array.isArray(input)) throw new HttpError('공간 정보를 확인해 주세요.')
  return JSON.stringify({
    ...input,
    [slot]: saved[slot],
    [progressSlot]: saved[progressSlot],
    [characterSlot]: saved[characterSlot],
    [islandSlot]: saved[islandSlot],
  })
}

type SpaceRow = {
  owner_id: string
  home_data: string
  yard_data: string
  visit_consent: number
  updated_at: number
}

export function personalSpace(
  db: GameDB,
  photos: PhotoStorage,
  roomFor: ReturnType<GameDB['prepare']>,
  starsBank?: ReturnType<typeof starStore>,
) {
  const accountById = db.prepare('SELECT id, name, member FROM accounts WHERE id=?')
  const readSpace = db.prepare(
    'SELECT owner_id,home_data,yard_data,visit_consent,updated_at FROM user_spaces WHERE owner_id=?',
  )
  const upsertSpace = db.prepare(
    'INSERT INTO user_spaces(owner_id,home_data,yard_data,visit_consent,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(owner_id) DO UPDATE SET home_data=excluded.home_data,yard_data=excluded.yard_data,visit_consent=excluded.visit_consent,updated_at=excluded.updated_at',
  )

  function ensureSpace(ownerId: string): SpaceRow {
    const existing = readSpace.get(ownerId) as SpaceRow | undefined
    if (existing) return existing
    const now = Date.now()
    upsertSpace.run(ownerId, '{}', '{}', 0, now)
    return { owner_id: ownerId, home_data: '{}', yard_data: '{}', visit_consent: 0, updated_at: now }
  }

  function canVisitSpace(viewer: Account, targetOwnerId: string): { allowed: boolean; targetName: string } {
    if (viewer.id === targetOwnerId) return { allowed: true, targetName: viewer.name }
    const target = accountById.get(targetOwnerId) as
      { id: string; name: string; member: string | null } | undefined
    if (!target) return { allowed: false, targetName: '' }
    // Currently 1:1 pair membership; structured via helper so future multi-friend permissions table can plug in here.
    if (!viewer.member || !target.member) return { allowed: false, targetName: target.name }
    const viewerRoom = roomFor.get(viewer.member, viewer.member) as
      { id: string; first: string; second: string | null } | undefined
    const targetRoom = roomFor.get(target.member, target.member) as
      { id: string; first: string; second: string | null } | undefined
    const sameActiveRoom =
      !!viewerRoom &&
      !!targetRoom &&
      viewerRoom.id === targetRoom.id &&
      !viewerRoom.first.startsWith('left:') &&
      !viewerRoom.second?.startsWith('left:')
    return { allowed: sameActiveRoom, targetName: target.name }
  }

  function handleSpace(user: Account, input: Record<string, unknown>) {
    const action = input.action
    const currentRoom = user.member
      ? ((roomFor.get(user.member, user.member) as { id: string } | undefined)?.id ?? null)
      : null

    if (action === 'readProgress' || action === 'saveProgress') {
      if (input.userId !== user.id) throw new HttpError('계정을 다시 확인해 주세요.',401)
      const raw = (readSpace.get(user.id) as SpaceRow | undefined)?.home_data ?? '{}'
      const fields = JSON.parse(raw)
      if (!fields || typeof fields !== 'object' || Array.isArray(fields))
        throw new HttpError('이전 공간 정보를 먼저 확인해 주세요.',409)
      const previous = fields[progressSlot]
      if (action === 'readProgress') return {...(previous ?? {value:null,version:0}),lastCharacter:fields[characterSlot]}
      let value:Progress
      try { value=cleanProgress(input.value as Progress) }
      catch { throw new HttpError('개인 진행도를 확인해 주세요.') }
      let version=previous?.version ?? 0
      if (previous) {
        const merged=mergeProgress(previous.value,value)
        if (input.version===version) merged.cast=value.cast
        value=merged
        if (JSON.stringify(previous.value)===JSON.stringify(value)) return previous
      }
      if (!previous || JSON.stringify(previous.value.cast)!==JSON.stringify(value.cast)) version++
      const next={value,version}
      const encoded=JSON.stringify({...fields,[progressSlot]:next})
      db.prepare('INSERT INTO user_spaces(owner_id) VALUES(?) ON CONFLICT(owner_id) DO NOTHING').run(user.id)
      if (!db.prepare('UPDATE user_spaces SET home_data=? WHERE owner_id=? AND home_data=?')
        .run(encoded,user.id,raw).changes) throw new HttpError('진행도를 다시 확인해 주세요.',409)
      return next
    }

    if (action === 'readLayouts' || action === 'saveLayout') {
      if (input.userId !== user.id) throw new HttpError('계정을 다시 확인해 주세요.',401)
      const prev = readSpace.get(user.id) as SpaceRow | undefined
      if (action === 'readLayouts') {
        const yardFields = JSON.parse(prev?.yard_data ?? '{}')
        return {
          home: JSON.parse(prev?.home_data ?? '{}')[slot] ?? null,
          yard: yardFields[slot] ?? null,
          islandTier: sanitizeIslandTier(yardFields[islandSlot]),
        }
      }
      const {part,version} = input
      if ((part !== 'home' && part !== 'yard') || typeof version !== 'number' ||
          !Number.isSafeInteger(version) || version < 0) throw new HttpError('배치 버전을 확인해 주세요.')
      const column = part === 'home' ? 'home_data' : 'yard_data'
      const raw = prev?.[column] ?? '{}'
      const fields = JSON.parse(raw)
      if (!fields || typeof fields !== 'object' || Array.isArray(fields))
        throw new HttpError('이전 공간 정보를 먼저 확인해 주세요.',409)
      const previous = fields[slot]
      const serverTier = sanitizeIslandTier(fields[islandSlot])
      let yardInput = input.value as Yard
      if (part === 'yard' && yardInput && typeof yardInput === 'object' && !Array.isArray(yardInput)) {
        // Legacy clients omit yardProps/yardInventory; preserve existing server records so legacy saves never wipe them.
        if (yardInput.yardProps === undefined && previous?.value?.yardProps !== undefined) {
          yardInput = { ...yardInput, yardProps: previous.value.yardProps }
        }
        if (yardInput.yardInventory === undefined && previous?.value?.yardInventory !== undefined) {
          yardInput = { ...yardInput, yardInventory: previous.value.yardInventory }
        }
      }
      const value = part === 'home' ? interior(input.value as Interior) : yardPlan(yardInput, serverTier)
      if (part === 'yard') {
        // Enforce server-issued ownership: clients cannot mint new IDs, mutate item types, or drop owned items via saveLayout.
        const ownedMap = new Map<string, string>()
        for (const p of previous?.value?.yardProps ?? []) ownedMap.set(p.id, p.item)
        for (const s of previous?.value?.yardInventory ?? []) ownedMap.set(s.id, s.item)
        const nextYard = value as Yard
        const nextIds = new Set<string>()
        for (const p of nextYard.yardProps ?? []) {
          if (ownedMap.get(p.id) !== p.item)
            throw new HttpError('서버에서 발급된 보유 소품만 배치할 수 있어요.', 400)
          nextIds.add(p.id)
        }
        for (const s of nextYard.yardInventory ?? []) {
          if (ownedMap.get(s.id) !== s.item)
            throw new HttpError('서버에서 발급된 보유 소품만 보관할 수 있어요.', 400)
          nextIds.add(s.id)
        }
        for (const id of ownedMap.keys()) {
          if (!nextIds.has(id))
            throw new HttpError('보유 중인 마당 소품은 삭제하지 말고 보관함에 남겨 주세요.', 400)
        }
      }
      const conflict = new HttpError('다른 기기에서 배치가 바뀌었어요. 기기 편집본은 그대로예요. 계정 배치를 다시 확인해 주세요.',409)
      if (version !== (previous?.version ?? 0)) {
        if (previous?.version === version + 1 && JSON.stringify(previous.value) === JSON.stringify(value))
          return previous
        throw conflict
      }
      const next = {version:version+1,value}
      const encoded = JSON.stringify({...fields,[slot]:next})
      db.prepare('INSERT INTO user_spaces(owner_id) VALUES(?) ON CONFLICT(owner_id) DO NOTHING').run(user.id)
      // Compare only the selected column. A simultaneous yard save cannot erase the house.
      if (!db.prepare('UPDATE user_spaces SET ' + column + '=? WHERE owner_id=? AND ' + column + '=?')
        .run(encoded,user.id,raw).changes) throw conflict
      return next
    }

    if (action === 'expandIsland') {
      if (input.userId !== user.id) throw new HttpError('계정을 다시 확인해 주세요.', 401)
      if (!starsBank) throw new HttpError('별 조각 지갑을 확인할 수 없어요.', 500)
      const reqId = input.requestId
      if (typeof reqId !== 'string' || reqId.length < 4 || reqId.length > 80)
        throw new HttpError('요청 식별자를 확인해 주세요.', 400)
      const targetTier = input.targetTier
      if (targetTier !== undefined && targetTier !== 2 && targetTier !== 3)
        throw new HttpError('확장 단계를 확인해 주세요.', 400)
      starsBank.account(user)
      const key = 'island:personal:expand:' + reqId
      let resultTier: IslandTier = 1
      starsBank.change('account', user.id, (w) => {
        const prev = readSpace.get(user.id) as SpaceRow | undefined
        const raw = prev?.yard_data ?? '{}'
        const fields = JSON.parse(raw)
        if (!fields || typeof fields !== 'object' || Array.isArray(fields))
          throw new HttpError('이전 공간 정보를 먼저 확인해 주세요.', 409)
        const currentTier = sanitizeIslandTier(fields[islandSlot])
        const prior = db
          .prepare("SELECT reason FROM star_entries WHERE scope='account' AND owner=? AND receipt=?")
          .get(user.id, key) as { reason: string } | undefined
        if (prior) {
          if (targetTier !== undefined && prior.reason !== 'island:expand:' + targetTier)
            throw new HttpError('같은 요청 번호로 다른 단계를 확장할 수 없어요.', 409)
          resultTier = currentTier
          return
        }
        if (currentTier >= 3) throw new HttpError('이미 최대 단계까지 확장된 섬이에요.', 400)
        const nextTier = (currentTier + 1) as 2 | 3
        if (targetTier !== undefined && targetTier !== nextTier) {
          if (currentTier >= targetTier)
            throw new HttpError('이미 해당 단계까지 확장된 섬이에요.', 409)
          throw new HttpError('이전 단계를 먼저 확장해 주세요.', 400)
        }
        const cost = ISLAND_EXPAND_COST[nextTier]
        if (w.stars < cost) throw new HttpError('별 조각이 부족해요.', 400)
        const encoded = JSON.stringify({ ...fields, [islandSlot]: nextTier })
        db.prepare('INSERT INTO user_spaces(owner_id) VALUES(?) ON CONFLICT(owner_id) DO NOTHING').run(user.id)
        if (!db.prepare('UPDATE user_spaces SET yard_data=? WHERE owner_id=? AND yard_data=?').run(encoded, user.id, raw).changes)
          throw new HttpError('공간 정보를 다시 확인해 주세요.', 409)
        resultTier = nextTier
        return { reason: 'island:expand:' + nextTier, amount: -cost, key }
      })
      return { islandTier: resultTier, stars: starsBank.account(user).stars }
    }

    if (action === 'buyYardProp') {
      if (input.userId !== user.id) throw new HttpError('계정을 다시 확인해 주세요.', 401)
      if (!starsBank) throw new HttpError('별 조각 지갑을 확인할 수 없어요.', 500)
      const reqId = input.requestId
      if (typeof reqId !== 'string' || reqId.length < 4 || reqId.length > 80)
        throw new HttpError('요청 식별자를 확인해 주세요.', 400)
      const catalog = yardCatalogItem(input.item)
      if (!catalog) throw new HttpError('등록되지 않은 마당 소품이에요.', 400)
      starsBank.account(user)
      const key = 'yardProp:personal:' + reqId
      const issuedId = 'yp-' + digest(user.id + ':' + reqId).slice(0, 12)
      let resultTier: IslandTier = 1
      let resultYard: { version: number; value: Yard } | null = null
      let issued: YardInventoryItem = { id: issuedId, item: catalog.id, owner: 'personal' }
      starsBank.change('account', user.id, (w) => {
        const prev = readSpace.get(user.id) as SpaceRow | undefined
        const raw = prev?.yard_data ?? '{}'
        const fields = JSON.parse(raw)
        if (!fields || typeof fields !== 'object' || Array.isArray(fields))
          throw new HttpError('이전 공간 정보를 먼저 확인해 주세요.', 409)
        const serverTier = sanitizeIslandTier(fields[islandSlot])
        resultTier = serverTier
        const prior = db
          .prepare("SELECT reason FROM star_entries WHERE scope='account' AND owner=? AND receipt=?")
          .get(user.id, key) as { reason: string } | undefined
        if (prior) {
          if (prior.reason !== 'yardProp:' + catalog.id)
            throw new HttpError('같은 요청 번호로 다른 상품을 구매할 수 없어요.', 409)
          resultYard = fields[slot] ?? null
          const existing =
            resultYard?.value.yardInventory?.find((s) => s.id === issuedId) ??
            resultYard?.value.yardProps?.find((p) => p.id === issuedId)
          if (existing) issued = { id: existing.id, item: existing.item, owner: 'personal' }
          return
        }
        if (catalog.tier > serverTier)
          throw new HttpError(`${catalog.tier}단계 섬 확장 후 구매할 수 있는 소품이에요.`, 400)
        if (w.stars < catalog.price) throw new HttpError('별 조각이 부족해요.', 400)
        const previous = fields[slot] as { version: number; value: Yard } | undefined
        const baseValue: Yard = previous?.value ?? { yard: 3, yardSpots: initialYard }
        const nextInv: YardInventoryItem[] = [...(baseValue.yardInventory ?? []), issued]
        const validated = yardPlan({ ...baseValue, yardInventory: nextInv }, serverTier)
        const nextSlot = { version: (previous?.version ?? 0) + 1, value: validated }
        const encoded = JSON.stringify({ ...fields, [slot]: nextSlot })
        db.prepare('INSERT INTO user_spaces(owner_id) VALUES(?) ON CONFLICT(owner_id) DO NOTHING').run(user.id)
        if (!db.prepare('UPDATE user_spaces SET yard_data=? WHERE owner_id=? AND yard_data=?').run(encoded, user.id, raw).changes)
          throw new HttpError('공간 정보를 다시 확인해 주세요.', 409)
        resultYard = nextSlot
        return { reason: 'yardProp:' + catalog.id, amount: -catalog.price, key }
      })
      return {
        item: issued,
        yard: resultYard,
        islandTier: resultTier,
        stars: starsBank.account(user).stars,
      }
    }

    if (action === 'getMine') {
      const space = ensureSpace(user.id)
      const privateEntries = db
        .prepare(
          "SELECT id,day,kind,time,author,text,CASE WHEN image IS NOT NULL THEN '/api/photo/'||id END AS image,mood,visibility,version FROM entries WHERE owner_id=? AND visibility='private' ORDER BY rowid DESC",
        )
        .all(user.id)
      return {
        space: {
          ownerId: space.owner_id,
          homeData: publicFields(space.home_data),
          yardData: publicFields(space.yard_data),
          visitConsent: space.visit_consent === 1,
          updatedAt: space.updated_at,
        },
        privateEntries,
      }
    }

    if (action === 'update') {
      if (input.ownerId !== undefined && input.ownerId !== user.id) {
        throw new HttpError('본인의 공간만 편집할 수 있어요.', 403)
      }
      const prev = ensureSpace(user.id)
      const homeData = updatePublic(prev.home_data, input.homeData)
      const yardData = updatePublic(prev.yard_data, input.yardData)
      const visitConsent =
        typeof input.visitConsent === 'boolean' ? (input.visitConsent ? 1 : 0) : prev.visit_consent
      const now = Date.now()
      upsertSpace.run(user.id, homeData, yardData, visitConsent, now)
      return {
        space: {
          ownerId: user.id,
          homeData: publicFields(homeData),
          yardData: publicFields(yardData),
          visitConsent: visitConsent === 1,
          updatedAt: now,
        },
      }
    }

    if (action === 'visit') {
      const targetOwnerId = typeof input.targetOwnerId === 'string' ? input.targetOwnerId : ''
      if (!targetOwnerId) throw new HttpError('방문할 공간을 확인해 주세요.', 400)
      const { allowed, targetName } = canVisitSpace(user, targetOwnerId)
      if (!allowed) throw new HttpError('방문할 수 없는 공간이에요.', 403)
      const space = ensureSpace(targetOwnerId)
      if (targetOwnerId !== user.id && space.visit_consent !== 1) {
        throw new HttpError('상대가 공간 방문 공개에 동의하지 않았어요.', 403)
      }
      // Strictly read-only DTO: personal diary entries are never included in visit responses.
      return {
        space: {
          ownerId: space.owner_id,
          ownerName: targetName,
          homeData: publicFields(space.home_data),
          yardData: publicFields(space.yard_data),
          visitConsent: space.visit_consent === 1,
          readOnly: targetOwnerId !== user.id,
          updatedAt: space.updated_at,
        },
      }
    }

    // A tab may still belong to the previous login. Never redirect its pending writes.
    if (['syncPrivate','createPrivate','updatePrivate','deletePrivate'].includes(String(action))) {
      if (input.userId !== user.id) throw new HttpError('로그인 계정이 바뀌었어요.', 401)
      if (action === 'syncPrivate') {
        // Unchanged polls need only identities and versions, never the body of each diary entry.
        const versions = db.prepare(
          "SELECT id,version FROM entries WHERE owner_id=? AND visibility='private' ORDER BY rowid DESC",
        ).all(user.id)
        const cursor = digest(JSON.stringify(versions.map(e => [e.id, e.version])))
        if (input.cursor === cursor) return { cursor }
        const entries = db.prepare(
          "SELECT id,day,kind,time,author,text,CASE WHEN image IS NOT NULL THEN '/api/photo/'||id END AS image,mood,visibility,version FROM entries WHERE owner_id=? AND visibility='private' ORDER BY rowid DESC",
        ).all(user.id)
        return { cursor, entries }
      }
      if (typeof input.requestId !== 'string') throw new HttpError('저장 요청 번호가 필요해요.')
    }

    if (action === 'updatePrivate' || action === 'deletePrivate') {
      const entry = input.entry as Entry
      if (!entry || typeof entry.id !== 'string' || !entry.id ||
        !Number.isSafeInteger(entry.version) || entry.version! < 0)
        throw new HttpError('기록 버전을 확인해 주세요.')
      if (action === 'updatePrivate' && (!validEntryFields(entry) ||
        (entry.kind === '사진' ? entry.image !== '/api/photo/' + entry.id : !!entry.image)))
        throw new HttpError('기록의 날짜와 내용을 확인해 주세요.')
      let removed: string | null = null
      const job = digest(JSON.stringify([user.id, input.requestId, entry.id]))
      saveOnce(db, photos, '', user.id, {
        action, entry, requestId: input.requestId as string, visibility:'private',
      }, () => {
        const where = "id=? AND owner_id=? AND visibility='private' AND version=?"
        const args = [entry.id, user.id, entry.version!]
        const changed = action === 'deletePrivate'
          ? db.prepare('DELETE FROM entries WHERE ' + where + ' RETURNING image').get(...args)
          : db.prepare('UPDATE entries SET text=?, time=?, mood=?, version=version+1 WHERE ' +
              where + ' AND kind=? AND day=? RETURNING image')
              .get(entry.text, entry.time, entry.mood ?? null, ...args, entry.kind, entry.day)
        if (!changed) throw new HttpError('다른 기기에서 바뀌었거나 삭제된 기록이에요. 다시 확인해 주세요.',409)
        if (action === 'deletePrivate') {
          removed = changed.image as string | null
          stageRemoval(photos, job, removed)
        }
      })
      const cleanupPending = action === 'deletePrivate' && finishRemoval(db, photos, job, removed)
      return { id:entry.id, cleanupPending }
    }

    if (action === 'writePrivateEntry' || action === 'createPrivate') {
      const room = action === 'createPrivate' ? null : currentRoom
      const entry = input.entry as Entry
      if (!validEntry(entry)) throw new HttpError('기록의 날짜와 내용을 확인해 주세요.', 400)
      const requestId = input.requestId as string | undefined
      const id = requestId ? 'private-' + digest(JSON.stringify([user.id, requestId])) : randomUUID()
      saveOnce(
        db,
        photos,
        room ?? '',
        user.id,
        { action, entry, requestId, visibility: 'private' },
        (save) => {
          db.prepare(
            'INSERT INTO entries(id,room,day,kind,time,author,text,image,mood,owner_id,visibility) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
          ).run(
            id,
            room,
            entry.day,
            entry.kind,
            entry.time,
            0,
            entry.text,
            save(entry.image),
            entry.mood ?? null,
            user.id,
            'private',
          )
          if (room) db.prepare('UPDATE rooms SET revision=revision+1 WHERE id=?').run(room)
        },
      )
      if (
        requestId &&
        !db
          .prepare("SELECT 1 FROM entries WHERE id=? AND owner_id=? AND visibility='private'")
          .get(id, user.id)
      )
        throw new HttpError('이미 삭제한 기록이에요.', 409)
      return { id, image: entry.image ? '/api/photo/' + id : null, visibility: 'private' }
    }

    if (action === 'listEntries') {
      const rows = db
        .prepare(
          "SELECT id,room,day,kind,time,author,owner_id,visibility,text,CASE WHEN image IS NOT NULL THEN '/api/photo/'||id END AS image,mood,reply,version FROM entries WHERE (owner_id=? AND visibility='private') OR (room=? AND visibility='shared') ORDER BY rowid DESC",
        )
        .all(user.id, currentRoom ?? null)
      return { entries: rows }
    }

    if (action === 'getEntry') {
      const id = typeof input.id === 'string' ? input.id : ''
      const row = db
        .prepare(
          "SELECT id,room,day,kind,time,author,owner_id,visibility,text,CASE WHEN image IS NOT NULL THEN '/api/photo/'||id END AS image,mood,reply,version FROM entries WHERE id=?",
        )
        .get(id) as
        { id: string; room: string | null; owner_id: string | null; visibility: string } | undefined
      if (!row) throw new HttpError('기록을 찾을 수 없어요.', 404)
      if (row.visibility === 'private' && row.owner_id !== user.id) {
        throw new HttpError('비공개 개인 일기는 작성자 본인만 볼 수 있어요.', 403)
      }
      if (row.visibility === 'shared' && (!currentRoom || row.room !== currentRoom)) {
        throw new HttpError('접근할 수 없는 기록이에요.', 403)
      }
      return { entry: row }
    }

    throw new HttpError('지원하지 않는 공간 요청이에요.', 400)
  }

  return handleSpace
}
