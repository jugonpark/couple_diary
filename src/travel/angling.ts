import type { Home } from '../home/home.ts'
import type { Role, Entry } from '../pair.ts'
import { gardenDay } from '../garden/gardenLife.ts'
import { biteDelay, biteEnd } from './trails.ts'
import { found, giantFish, habitats, seasonalFish } from './wildlife.ts'

export type Angling = {
  type: 'angle'
  stage: number
  mode: 'cast' | 'catch' | 'invite' | 'join' | 'pull'
  round?: number
}
export type Duel = { stage: number; at: number; host: Role; bite?: number; pull?: { role: Role; at: number } }
export type FishingState = { lines?: Partial<Record<Role, { id: string; at: number }>>; duel?: Duel }
export const pullWindow = 3000
export function deadline(d: Duel) {
  if (d.pull) return d.pull.at + pullWindow
  return d.bite === undefined ? d.at + 30000 : d.bite + 9000
}
export function angle(
  home: Home,
  action: Angling,
  role: Role,
  now: number,
  shared: boolean,
): { home: Home; entry?: Entry; stars?: number } {
  const { stage, mode, round } = action
  if (!Number.isInteger(stage) || !habitats[stage]) throw Error('여행지를 확인해 주세요.')
  const solo = mode === 'cast' || mode === 'catch'
  const fish = solo ? seasonalFish(stage, now) : giantFish(stage)
  if (found(home, fish) & (1 << role)) throw Error('이미 잡은 물고기예요.')
  const state = (home.fishingState ??= {})
  if (solo) {
    const lines = (state.lines ??= {})
    if (mode === 'cast') {
      lines[role] = { id: fish.id, at: now }
      return { home }
    }
    const line = lines[role]
    if (line?.id !== fish.id || line.at !== round || now - line.at < biteDelay || now - line.at >= biteEnd)
      throw Error('다시 던져서 입질을 기다려 주세요.')
    delete lines[role]
  } else {
    if (!shared) throw Error('둘이 함께 낚시터로 와 주세요.')
    const d = state.duel
    if (mode === 'invite') {
      if (d && deadline(d) > now && d.stage === stage) throw Error('진행 중인 낚시가 있어요.')
      state.duel = { stage, host: role, at: now }
      return { home }
    }
    if (!d || d.stage !== stage || d.at !== round || now >= deadline(d))
      throw Error('물고기가 달아났어요. 다시 시작해 주세요.')
    if (mode === 'join' && role !== d.host && d.bite === undefined) {
      d.bite = now + 3500
      return { home }
    }
    if (mode !== 'pull' || d.bite === undefined || now < d.bite || d.pull?.role === role)
      throw Error('입질이 오면 한 번씩 당겨 주세요.')
    if (!d.pull) {
      d.pull = { role, at: now }
      return { home }
    }
    delete state.duel
  }
  home.rare ??= {}
  home.rare[fish.id] = solo ? found(home, fish) | (1 << role) : 3
  return {
    home,
    stars: solo ? 10 : 30,
    entry: {
      author: role,
      id: '',
      day: gardenDay(now).replaceAll('-', '.'),
      time: '',
      kind: '일기',
      text:
        habitats[stage] +
        (solo ? ' · ' + fish.season + ' 낚시 · ' : ' · 둘이 함께 낚은 전설의 대어 · ') +
        fish.name,
    },
  }
}
