import { nearbySite, fishing, allSites } from '../src/travel/trails.ts'
export class AlmostReady extends Error {
  delay: number
  constructor(delay: number) {
    super('서버에서 완료 시간을 확인하고 있어요.')
    this.delay = delay
  }
}
function waitFor(delay: number) {
  if (delay > 0 && delay <= 2000) throw new AlmostReady(delay)
}
import { changeHome, newHome, type Home, type HomeChange } from '../src/home/home.ts'
import { gardenDay } from '../src/garden/gardenLife.ts'
import { starRewards, focusMillis, paidTasks, type Activity } from '../src/starWallet.ts'

export type Verification = {
  tasks: string[]
  day?: string
  count?: number
  timer?: { key: string; since: number | null; left: number }
  home?: Home
}
export function invalid(): never {
  throw Error('서버에서 활동 완료를 확인할 수 없어요. 별 조각은 지급되지 않았어요.')
}
export function validateActivity(raw: unknown) {
  const e = raw as Activity
  if (!e || typeof e.id !== 'string' || !/^[a-zA-Z0-9_-]{16,80}$/.test(e.id) || typeof e.kind !== 'string')
    invalid()
  return e
}
// Called only under the account wallet lock. No client amounts, clocks or game saves.
export function advance(s: Verification, e: Activity, now: number, consume: (key: string) => void) {
  const fields = (...names: string[]) => {
    if (Object.keys(e).some((k) => !['id', 'kind', ...names].includes(k))) invalid()
  }
  if (e.kind === 'home') {
    fields('change', 'point')
    const c = e.change
    if (!c || typeof c !== 'object') invalid()
    const home = s.home ?? newHome()
    if (c.type === 'cast' || c.type === 'collect' || c.type === 'angle') {
      const p = e.point
      const site = c.type === 'collect' ? c.site : fishing
      if (
        !Number.isInteger(site) ||
        site < 0 ||
        site >= allSites.length ||
        !Number.isInteger(c.stage) ||
        c.stage < 0 ||
        c.stage > 2 ||
        !Array.isArray(p) ||
        p.length !== 2 ||
        !p.every(Number.isFinite) ||
        !nearbySite(c.stage, site, p)
      )
        invalid()
    }
    let change: HomeChange
    switch (c.type) {
      case 'cook':
        if (home.cooking && now >= home.cooking.end) home.cooking = null
        change = { type: 'cook', recipe: c.recipe }
        break
      case 'serve':
        if (home.cooking) waitFor(home.cooking.end - now)
        change = { type: 'serve', start: home.cooking?.start ?? -1 }
        break
      case 'cast':
        change = { type: 'cast', stage: c.stage }
        break
      case 'collect':
        change = { type: 'collect', stage: c.stage, site: c.site, retry: c.retry === true }
        break
      case 'angle':
        if (c.mode !== 'cast' && c.mode !== 'catch') invalid()
        change = { type: 'angle', stage: c.stage, mode: c.mode, round: home.fishingState?.lines?.[0]?.at }
        break
      default:
        invalid()
    }
    const result = changeHome(home, change, 0, now)
    s.home = result.home
    return result.stars ? starRewards.discover : 0
  }
  fields('key')
  const key = e.key
  if (typeof key !== 'string' || !/^([012]|[a-zA-Z0-9_-]{16,80})$/.test(key)) invalid()
  switch (e.kind) {
    case 'add':
      if (key.length < 16 || s.tasks.length >= 200) invalid()
      consume('task:' + key)
      s.tasks.push(key)
      return 0
    case 'remove':
    case 'check': {
      const index = s.tasks.indexOf(key)
      if (index < 0) invalid()
      s.tasks.splice(index, 1)
      if (e.kind === 'remove') return 0
      const day = gardenDay(now)
      if (day !== s.day) {
        s.day = day
        s.count = 0
      }
      s.count = (s.count ?? 0) + 1
      return s.count <= paidTasks ? starRewards.check : 0
    }
    case 'start':
      if (key.length < 16) invalid()
      consume('timer:' + key)
      s.timer = { key, since: now, left: focusMillis }
      return 0
    case 'reset':
    case 'pause':
    case 'resume':
    case 'finish': {
      const t = s.timer
      if (!t || t.key !== key) invalid()
      if (e.kind === 'reset') {
        delete s.timer
        return 0
      }
      if (e.kind === 'resume') {
        if (t.since !== null) invalid()
        t.since = now
        return 0
      }
      if (t.since === null) invalid()
      t.left -= Math.max(0, now - t.since)
      if (e.kind === 'pause') {
        t.since = null
        return 0
      }
      // Accepted sessions stay pending until the full server interval elapses.
      if (t.left > 0) throw new AlmostReady(t.left)
      delete s.timer
      return starRewards.focus
    }
    default:
      invalid()
  }
}
