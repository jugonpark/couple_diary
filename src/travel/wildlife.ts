import type { Home } from '../home/home.ts'
import { discoveries, fishing } from './trails.ts'
import { seasons, seasonAt, type Season } from '../garden/gardenLife.ts'
import { weatherAt } from './weather.ts'

export const habitats = ['공원', '한강', '바닷가']
export const species = habitats.flatMap((_, stage) => {
  const make = (index: number, name: string, tint: number, rare = false) => ({
    id: stage + '-' + (index + fishing) + (rare ? '-rare' : ''),
    stage,
    site: index + fishing,
    name,
    tint,
    season: undefined as Season | undefined,
    legendary: false,
    rare,
    fish: index === 0,
    hint: discoveries[index].labels[stage],
  })
  return [
    ...discoveries
      .slice(0, 4)
      .map((s, i) =>
        make(i, s.finds[stage], [[0xf6ab42, 0x88a9c7, 0x48bcb7][stage], 0xec9696, 0xa8bceb, 0xeab651][i]),
      ),
    make(
      0,
      ['동자개', '은어', '볼락'][stage],
      [0xb49963, 0x86b2a1, 0xb78675][stage],
      true,
    ),
    make(2, ['황금 도토리', '금빛 종이배', '진주조개'][stage], 0xb594e1, true),
    ...seasons.map((season, i) => ({
      ...make(
        0,
        [
          ['송사리', '미꾸라지', '각시붕어', '빙어'],
          ['피라미', '누치', '강준치', '황어'],
          ['참돔', '날치', '고등어', '대구'],
        ][stage][i],
        [0xd6ad91, 0x82988a, 0x84a5be, 0xafc5d3][i],
        true,
      ),
      id: stage + '-season-' + i,
      season,
    })),
    {
      ...make(
        0,
        ['잉어', '메기', '참다랑어'][stage],
        [0xc9a361, 0x897568, 0x487bab][stage],
        true,
      ),
      id: stage + '-legend',
      legendary: true,
    },
  ]
})
export const seasonalFish = (stage: number, now: number) =>
  byId.get(stage + '-season-' + seasons.indexOf(seasonAt(now)))!
export const giantFish = (stage: number) => byId.get(stage + '-legend')!
export const ornaments = ['비우기', '수초', '산호', '진주조개'] as const
export type Species = (typeof species)[number]
export const byId = new Map(species.map((s) => [s.id, s]))
export function found(home: Home, s: Species) {
  return (s.rare ? home.rare : home.marks)?.[s.id] ?? 0
}
export function aquaticCollection(home:Home) {
 return species.filter(s=>found(home,s))
}
export function conditions(now: number) {
  const hour = new Date(now + 9 * 3600000).getUTCHours()
  const weather = weatherAt(now, seasonAt(now))
  return { night: hour >= 20 || hour < 6, weather }
}
export function rareAt(stage: number, site: number, now: number) {
  const s = species.find((s) => s.rare && !s.season && !s.legendary && s.stage === stage && s.site === site)
  if (!s) return
  const c = conditions(now)
  return (s.fish ? c.night : c.weather !== '맑음') ? s : undefined
}
export function available(home: Home, stage: number, site: number, role: number, now: number) {
  const s = rareAt(stage, site, now)
  return s && !(found(home, s) & (1 << role)) ? s : undefined
}
export function fedToday(home: Home, day: string, role: number, shared: boolean) {
  const f = home.fish
  return f?.fed === day && (!shared || !f.by || !!(f.by & (1 << role)))
}
