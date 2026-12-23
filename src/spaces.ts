import { newHome, pieces, themes, type Home } from './home/home.ts'
import { conflict, type Spot } from './shop/interior.ts'
import type { Role } from './pair.ts'

import {
  publicYardProps,
  sanitizeIslandTier,
  yardLayout,
  type IslandTier,
  type PublicYardProp,
} from './home/yard.ts'
export const keepsakes = ['압화 카드', '별빛 쿠키', '조개 목걸이'] as const
export type Postcard = { text: string; gift: number; sent: number }
export const decor = ['봄꽃 화분', '빨간 우체통', '나무 벤치', '정원 랜턴']
export const partIds = [
  ['coral-shell', 'sea-glass', 'star-sand'],
  ['pearl-ribbon', 'cork-letter', 'mini-lighthouse'],
]
export const picks = [
  ['가리비 껍데기', '바다유리', '별모래'],
  ['진주 리본', '코르크 편지', '미니 등대'],
]
export const bottles = [
  '진주 산호 유리병',
  '노을 산호 편지병',
  '산호 등대 스노우볼',
  '에메랄드 진주병',
  '바다유리 비밀 편지병',
  '바다유리 등대병',
  '별빛 진주 소원병',
  '별모래 타임캡슐',
  '밤바다 별빛 등대병',
]
export type Bottle = [number | null, number | null]
export const validPick = (i: unknown): i is number =>
  typeof i === 'number' && Number.isInteger(i) && i >= 0 && i < 3
export function bottleName([a, b]: Bottle) {
  return validPick(a) && validPick(b) ? bottles[a * 3 + b] : null
}
export type RoomView = Pick<
  Home,
  'theme' | 'layout' | 'places' | 'expanded' | 'yard' | 'yardSpots' | 'islandTier'
> & {
  yardProps?: PublicYardProp[]
}
export const moods = ['커피 중', '잘 준비', '보고 싶어', '일하는 중'] as const
export const traces = {
  mail: '편지가 도착했어요',
  greet: '집에 들러 인사를 남겼어요',
  water: '정원에 물을 주었어요',
  bottle: '바닷가에서 기념품을 골랐어요',
  diary: '우리 달력에 일기를 남겼어요',
}
export type Trace = { id: number; kind: keyof typeof traces; sent: number; seen: number }
export type SpaceState = {
  mood?: number
  partnerMood?: number
  arrivals?: Trace[]
  published: boolean
  guestRoom: RoomView | null
  greeting: number
  mail?: Postcard[]
  bottle: Bottle
}
export type SpaceAction =
  | { kind: 'mood'; value: number }
  | { kind: 'seen'; through: number }
  | { kind: 'mail'; text: string; gift: number }
  | { kind: 'publish'; view: RoomView }
  | { kind: 'hide' | 'greet' | 'visit' }
// Construct a public copy field by field, including each nested furniture record.
export function publicRoom(h: RoomView, serverTier?: IslandTier): RoomView {
  if (
    !h ||
    !Object.hasOwn(themes, h.theme) ||
    typeof h.theme !== 'string' ||
    !Array.isArray(h.layout) ||
    h.layout.length !== 6 ||
    !pieces.every((x) => h.layout.includes(x))
  )
    throw Error('집 배치를 확인해 주세요.')
  const places: Spot[] = []
  if (h.places) {
    if (!Array.isArray(h.places) || h.places.length > 40) throw Error('가구 목록을 확인해 주세요.')
    for (const s of h.places) {
      if (conflict(s, places, !!h.expanded) || places.some((p) => p.item === s.item))
        throw Error('가구 위치를 확인해 주세요.')
      const { item, room, x, z, turn } = s
      places.push({ item, room, x, z, turn })
    }
    if (!pieces.every((x) => places.some((s) => s.item === x))) throw Error('기본 가구를 확인해 주세요.')
  }
  const cleanYard = (h.yard ?? 3) & 15
  const cleanYardSpots = h.yardSpots ? yardLayout(h.yardSpots, cleanYard) : undefined
  const tier = serverTier !== undefined ? sanitizeIslandTier(serverTier) : sanitizeIslandTier(h.islandTier)
  const cleanYardProps =
    h.yardProps !== undefined ? publicYardProps(h.yardProps, tier, cleanYardSpots, cleanYard) : undefined
  const view: RoomView = {
    layout: [...h.layout],
    theme: h.theme,
    expanded: !!h.expanded,
    places: h.places ? places : undefined,
    yardSpots: cleanYardSpots,
    yard: cleanYard,
  }
  if (serverTier !== undefined || h.islandTier !== undefined) view.islandTier = tier
  if (cleanYardProps !== undefined) view.yardProps = cleanYardProps
  return view
}
export const guestHome = (v: RoomView): Home => {
  const clean = publicRoom(v)
  const { yardProps, ...rest } = clean
  return {
    ...newHome(),
    ...rest,
    ...(yardProps ? { yardProps: yardProps.map((p) => ({ ...p, owner: 'personal' as const })) } : {}),
  }
}
export function choosePart(old: Bottle, role: Role, value: number): Bottle {
  if (!validPick(value) || (old[role] !== null && old[role] !== value))
    throw Error('이미 고른 재료이거나 잘못된 선택이에요.')
  const result: Bottle = [...old]
  result[role] = value
  return result
}
