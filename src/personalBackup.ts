import { deviceKey } from './account.ts'
import { destinations, key, type Game } from './game.ts'
import { validEntry, type Entry } from './pair.ts'

type Photo = Game['photos'][number]
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export type Backup = { version: 1; entries: Entry[]; photos: Photo[] }
export const maxBytes = 8 * 1024 * 1024
const keys = () => [deviceKey('our-trip-notes'), deviceKey(key), deviceKey('personal-restore-v1')]
function check(ok: unknown): asserts ok {
  if (!ok) throw Error('지원하지 않는 형식이거나 손상된 기록이에요.')
}
function webp(image: string) {
  check(
    typeof image === 'string' &&
      image.length <= 1500000 &&
      /^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+={0,2}$/.test(image),
  )
  const bytes = atob(image.slice(23))
  check(
    bytes.length >= 20 &&
      bytes.slice(8, 12) === 'WEBP' &&
      new DataView(Uint8Array.from(bytes.slice(4, 8), (c) => c.charCodeAt(0)).buffer).getUint32(0, true) ===
        bytes.length - 8,
  )
}
function note(e: Entry): Entry {
  check(
    validEntry(e) &&
      typeof e.id === 'string' &&
      /^[\w:.-]{1,160}$/.test(e.id) &&
      (e.author === 0 || e.author === 1) &&
      e.visibility !== 'shared',
  )
  const { id, kind, text, day, time, author, mood, image } = e
  if (kind === '사진') webp(image!)
  return { id, kind, text, day, time, author, ...(mood ? { mood } : {}), ...(image ? { image } : {}) }
}
function shot(p: Photo): Photo {
  const { id, day, reason, stage, tasks, sessions, seconds, image } = p
  check(
    Number.isSafeInteger(id) &&
      id !== 0 &&
      Number.isInteger(stage) &&
      destinations[stage] &&
      ['여행지 도착', '일일 목표 달성'].includes(reason) &&
      Array.isArray(tasks) &&
      tasks.every((t) => typeof t === 'string' && t.length <= 1800) &&
      [sessions, seconds].every((n) => Number.isSafeInteger(n) && n >= 0) &&
      validEntry({ id: 'day', day, kind: '일기', text: reason, time: '', author: 0 }),
  )
  webp(image)
  return { id, day, reason, stage, tasks, sessions, seconds, image }
}
function normalize(data: Backup): Backup {
  check(data?.version === 1 && Array.isArray(data.entries) && Array.isArray(data.photos))
  for (const list of [data.entries, data.photos])
    check(new Set(list.map((item) => item.id)).size === list.length)
  return { version: 1, entries: data.entries.map(note), photos: data.photos.map(shot) }
}
export function parseBackup(raw: string) {
  check(new Blob([raw]).size <= maxBytes)
  return normalize(JSON.parse(raw))
}
function read(store: Store) {
  const [n, g] = keys()
  const journal = JSON.parse(store.getItem(n) ?? '[]')
  const game: Game = JSON.parse(store.getItem(g) ?? 'null')
  check(game && Array.isArray(game.queue) && Array.isArray(game.todos) && destinations[game.stage])
  return { book: Array.isArray(journal) ? { entries: journal } : journal, game }
}
export function snapshot(store: Store) {
  const { book, game } = read(store)
  return normalize({ version: 1, entries: book.entries, photos: game.photos })
}
export function preview(base: Backup, data: Backup, copy = false) {
  let conflicts = 0,
    duplicates = 0,
    added = 0
  function merge<T extends Entry | Photo>(existing: T[], incoming: T[]) {
    const byId = new Map(existing.map((v) => [v.id, v]))
    const reserved = new Set(incoming.map((v) => v.id))
    const content = ({ id, ...rest }: T) => JSON.stringify(rest)
    const copies = new Set(
      existing
        .filter((e) => (typeof e.id === 'number' ? e.id < 0 : e.id.startsWith('restored-')))
        .map(content),
    )
    const pending: T[] = []
    let next = -1
    for (const item of incoming) {
      const prior = byId.get(item.id)
      if (!prior) {
        pending.push(item)
        added++
        continue
      }
      if (content(prior) === content(item) || copies.has(content(item))) {
        duplicates++
        continue
      }
      conflicts++
      if (!copy) continue
      while (byId.has(next) || reserved.has(next)) next--
      pending.push({ ...item, id: typeof item.id === 'number' ? next-- : 'restored-' + crypto.randomUUID() })
    }
    return pending
  }
  const entries = merge(base.entries, data.entries),
    photos = merge(base.photos, data.photos)
  return { entries, photos, added, conflicts, duplicates }
}
// The recovery record exists only while a two-key import is incomplete.
export function recoverBackup(store: Store) {
  const [n, g, pending] = keys()
  const raw = store.getItem(pending)
  if (raw === null) return
  const old = JSON.parse(raw)
  check(Array.isArray(old) && old.length === 2 && old.every((v) => v === null || typeof v === 'string'))
  for (const [i, k] of [n, g].entries())
    if (store.getItem(k) !== old[i]) {
      if (old[i] === null) store.removeItem(k)
      else store.setItem(k, old[i])
    }
  store.removeItem(pending)
}
export function applyBackup(store: Store, data: Backup, base: Backup, copy: boolean) {
  const [n, g, pending] = keys()
  check(store.getItem(pending) === null)
  if (JSON.stringify(snapshot(store)) !== JSON.stringify(base))
    throw Error('저장한 기록이 바뀌었어요. 파일을 다시 선택해 주세요.')
  const { entries, photos } = preview(base, normalize(data), copy)
  const { book, game } = read(store)
  if (photos.some((photo) => game.queue.some((queued) => queued.id === photo.id)))
    throw Error('저장한 사진을 준비하고 있어요. 잠시 후 파일을 다시 선택해 주세요.')
  book.entries = [...entries, ...book.entries]
  game.photos = [...photos, ...game.photos]
  const both = entries.length && photos.length
  if (both) store.setItem(pending, JSON.stringify([store.getItem(n), store.getItem(g)]))
  try {
    if (entries.length) store.setItem(n, JSON.stringify(book))
    if (photos.length) store.setItem(g, JSON.stringify(game))
    if (both) store.removeItem(pending)
  } catch (error) {
    if (both) recoverBackup(store)
    throw error
  }
  return { game, count: entries.length + photos.length }
}
