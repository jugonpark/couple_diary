import type { IslandTier } from '../home/yard.ts'

export type YardCatalogEntry = {
  readonly id: YardPropItemId
  readonly name: string
  readonly tier: IslandTier
  readonly category: '정원' | '텃밭·휴식' | '캠핑·해변'
  readonly w: number
  readonly d: number
  /** Provisional draft price (subject to 3C playtest & earn-rate calibration). */
  readonly price: number
  readonly summary: string
}

/** Provisional draft island expansion costs (personal: 별 조각, shared: 핑크별). */
export const ISLAND_EXPAND_COST: Record<2 | 3, number> = { 2: 60, 3: 120 }

export const yardCatalog = [
  {
    id: 'woodenBench',
    name: '원목 정원 벤치',
    tier: 1,
    category: '정원',
    w: 1.4,
    d: 0.65,
    price: 15,
    summary: '따뜻한 원목으로 만든 마당 벤치',
  },
  {
    id: 'stoneLantern',
    name: '따뜻한 정원등',
    tier: 1,
    category: '정원',
    w: 0.65,
    d: 0.65,
    price: 15,
    summary: '밤마다 은은하게 빛나는 돌등불',
  },
  {
    id: 'flowerArch',
    name: '작은 꽃 화단',
    tier: 1,
    category: '정원',
    w: 1.3,
    d: 0.8,
    price: 20,
    summary: '계절 꽃이 피어나는 나무 화단',
  },
  {
    id: 'herbPlanter',
    name: '허브 텃밭 상자',
    tier: 2,
    category: '텃밭·휴식',
    w: 1.3,
    d: 0.8,
    price: 25,
    summary: '향긋한 허브와 채소를 키우는 텃밭',
  },
  {
    id: 'parasolTable',
    name: '파라솔 티테이블',
    tier: 2,
    category: '텃밭·휴식',
    w: 1.6,
    d: 1.6,
    price: 30,
    summary: '햇살을 가려주는 아늑한 야외 테이블',
  },
  {
    id: 'gardenSwing',
    name: '나무 그네',
    tier: 2,
    category: '텃밭·휴식',
    w: 1.6,
    d: 0.9,
    price: 35,
    summary: '바람을 느끼며 쉬는 정원 그네',
  },
  {
    id: 'campTent',
    name: '포근한 캠핑 텐트',
    tier: 3,
    category: '캠핑·해변',
    w: 1.9,
    d: 1.9,
    price: 40,
    summary: '별빛 아래 머무는 감성 삼각 텐트',
  },
  {
    id: 'bbqGrill',
    name: '바비큐 그릴',
    tier: 3,
    category: '캠핑·해변',
    w: 0.9,
    d: 0.9,
    price: 45,
    summary: '노을 아래 함께 요리하는 야외 그릴',
  },
  {
    id: 'beachLounger',
    name: '해변 선베드',
    tier: 3,
    category: '캠핑·해변',
    w: 0.85,
    d: 1.45,
    price: 50,
    summary: '파도 소리를 들으며 쉬는 원목 선베드',
  },
] as const

export type YardPropItemId = (typeof yardCatalog)[number]['id']

export function yardCatalogItem(id: unknown) {
  return yardCatalog.find((entry) => entry.id === id)
}

export function yardPropSize(item: unknown, turn: number): [number, number] {
  const entry = yardCatalogItem(item)
  const w = entry ? entry.w : 0.9
  const d = entry ? entry.d : 0.9
  return Math.abs(turn) % 2 === 1 ? [d, w] : [w, d]
}
