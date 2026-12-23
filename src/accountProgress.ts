import { species, validProfile, type Profiles } from './pair.ts'
import { species as wildlife } from './travel/wildlife.ts'
import { allSites } from './travel/trails.ts'
import { insects, readMuseum } from './travel/insects.ts'
import { hybrids } from './garden/flowerCatalog.ts'
import type { GardenLife } from './garden/gardenLife.ts'
import type { Home } from './home/home.ts'
import type { Game } from './game.ts'

type Counts = Record<string, number>
export type Collection = { marks: Counts; rare: Counts; seen: number[]; unlocked: string[] }
export type Progress = Collection & { cast: Profiles; xp: number; points: Counts; friends: Game['friends'] }
const keys = species.flatMap((s) => ['0-' + s, '1-' + s])
const sites = [0, 1, 2].flatMap((stage) => allSites.map((_, i) => stage + '-' + i))
const rares = wildlife.filter((s) => s.rare).map((s) => s.id)
const flowers = hybrids.map((f) => f.id)
const care = ['pet', 'snack', 'hello', 'journal']

function check(ok: unknown): asserts ok {
  if (!ok) throw Error('진행도 형식을 확인해 주세요.')
}
function count(n: number) {
  check(Number.isSafeInteger(n) && n >= 0 && n <= 1_000_000_000)
  return n
}
function counts(map: Counts, allowed: string[], mask = false) {
  check(map && typeof map === 'object' && !Array.isArray(map))
  for (const [k, n] of Object.entries(map)) check(allowed.includes(k) && count(n) > 0 && (!mask || n <= 3))
  return { ...map }
}
export function cleanCast(cast: Profiles) {
  check(Array.isArray(cast) && cast.length === 2 && cast.every(validProfile))
  return cast.map(({ species, nickname, personality }) => ({ species, nickname, personality })) as Profiles
}
export function cleanProgress(p: Progress): Progress {
  check(Array.isArray(p.seen) && p.seen.length === insects.length && p.seen.every((n) => count(n) <= 3))
  check(Array.isArray(p.unlocked) && p.unlocked.every((id) => flowers.includes(id)))
  check(p.friends && typeof p.friends === 'object' && !Array.isArray(p.friends))
  const friends: Progress['friends'] = {}
  for (const [k, { day, done, total }] of Object.entries(p.friends)) {
    check(keys.includes(k) && typeof day === 'string' && /^\d{4}\.\d{2}\.\d{2}$/.test(day))
    check(Array.isArray(done) && done.every((d) => care.includes(d)) && new Set(done).size === done.length)
    check(count(total) >= done.length)
    friends[k] = { day, done, total }
  }
  return {
    cast: cleanCast(p.cast),
    xp: count(p.xp),
    points: counts(p.points, keys),
    friends,
    marks: counts(p.marks, sites, true),
    rare: counts(p.rare, rares, true),
    seen: p.seen,
    unlocked: flowers.filter((id) => p.unlocked.includes(id)),
  }
}

export function collectionOf(home: Home, life: GardenLife): Collection {
  return {
    marks: home.marks ?? {},
    rare: home.rare ?? {},
    seen: readMuseum(life.museum).seen,
    unlocked: life.unlocked,
  }
}
function combine(a: Counts, b: Counts, fn: (x: number, y: number) => number) {
  const result = { ...a }
  for (const [k, n] of Object.entries(b)) result[k] = fn(a[k] ?? 0, n)
  return result
}
export function mergeCollection(a: Collection, b: Collection): Collection {
  const union = (x: number, y: number) => x | y
  return {
    marks: combine(a.marks, b.marks, union),
    rare: combine(a.rare, b.rare, union),
    seen: a.seen.map((v, i) => v | b.seen[i]),
    unlocked: flowers.filter((id) => a.unlocked.includes(id) || b.unlocked.includes(id)),
  }
}
// Keep the first cast unless the writer explicitly edited that exact revision.
export function mergeProgress(a: Progress, b: Progress): Progress {
  const friends = { ...a.friends }
  for (const [key, next] of Object.entries(b.friends)) {
    const prev = friends[key]
    if (!prev) friends[key] = next
    else if (prev.day === next.day) {
      const done = [...new Set([...prev.done, ...next.done])]
      friends[key] = {
        day: prev.day,
        done,
        total: Math.max(prev.total - prev.done.length, next.total - next.done.length) + done.length,
      }
    } else friends[key] = { ...(prev.day > next.day ? prev : next), total: Math.max(prev.total, next.total) }
  }
  return {
    cast: a.cast,
    xp: Math.max(a.xp, b.xp),
    points: combine(a.points, b.points, Math.max),
    friends,
    ...mergeCollection(a, b),
  }
}
