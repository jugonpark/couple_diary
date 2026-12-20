import { basePrice } from '../pricing.ts'
import { plots } from '../garden/garden.ts'

export const goods = [
  { id: 'pinwheel', name: '무지개 바람개비', price: 10, r: 0.23 },
  { id: 'potted', name: '튤립 화분', price: 20, r: 0.32 },
  { id: 'duck', name: '아기 오리', price: 30, r: 0.32 },
  { id: 'mailbox', name: '하트 우체통', price: 40, r: 0.34 },
  { id: 'pine', name: '별빛 전나무', price: 50, r: 0.39 },
  { id: 'table', name: '둘만의 찻상', price: 60, r: 0.46 },
  { id: 'balloons', name: '소원 풍선', price: 70, r: 0.35 },
  { id: 'fountain', name: '조약돌 분수', price: 90, r: 0.51 },
  { id: 'mushroom', name: '버섯 가족', price: 0, r: 0.39 },
  { id: 'rabbit', name: '토끼 인형', price: 0, r: 0.31 },
  { id: 'house', name: '새집', price: 0, r: 0.32 },
  { id: 'lamp', name: '별 등불', price: 0, r: 0.26 },
] as const
export type Good = (typeof goods)[number]
export type GoodId = Good['id']
export const good = (id: unknown) => goods.find((g) => g.id === id)
export const paidItems = (ids: unknown): GoodId[] =>
  goods.filter((g) => g.price && Array.isArray(ids) && ids.includes(g.id)).map((g) => g.id)
export const gardenSpent = (ids: readonly string[]) =>
  goods.reduce((n, g) => n + (ids.includes(g.id) ? basePrice(g) : 0), 0)
export type Placement = { id: string; item: GoodId; u: number; v: number; turn: number }
export type Edit =
  { type: 'arrange'; piece: Placement; previous?: Placement } | { type: 'store'; previous: Placement }
export const maxPieces = 28

export function samePiece(a: Placement, b: Placement) {
  return a.id === b.id && a.item === b.item && a.u === b.u && a.v === b.v && a.turn === b.turn
}
export function blocked(p: Placement, others: Placement[]) {
  const g = good(p?.item)
  if (
    !g ||
    !Number.isFinite(p.u) ||
    !Number.isFinite(p.v) ||
    !Number.isInteger(p.turn) ||
    p.turn < 0 ||
    p.turn > 7
  )
    return '소품과 방향을 확인해 주세요.'
  const { u, v } = p
  const r = g.r
  if (Math.abs(u) + Math.abs(v) + r * Math.SQRT2 > 5.63 || v < -3.37) return '정원 안쪽을 골라 주세요.'
  if (plots.some(([x, y]) => Math.abs(x - u) < 0.88 + r && Math.abs(y - v) < 0.64 + r))
    return '화단 옆에 놓아 주세요.'
  if (
    Math.hypot(Math.abs(u) - 4.5, v + 0.48) < 0.5 + r ||
    Math.hypot(u - 1.53, v + 3.22) < 0.2 + r ||
    Math.hypot(Math.abs(u) - 0.95, v + 3.68) < 0.2 + r
  )
    return '나무나 기둥에서 조금 떨어뜨려 주세요.'
  if (others.some((o) => o.id !== p.id && Math.hypot(o.u - u, o.v - v) < r + good(o.item)!.r + 0.03))
    return '다른 장식과 겹쳐요.'
  return ''
}
export function arrange(layout: Placement[], change: Edit, owned: string[]): Placement[] {
  const before = change.previous
  if (before && !layout.some((p) => samePiece(p, before)))
    throw Error('소품이 바뀌었어요. 다시 선택해 주세요.')
  if (change.type === 'store') {
    if (!before) throw Error('보관할 소품을 선택해 주세요.')
    return layout.filter((p) => p.id !== before.id)
  }
  const p = change.piece
  const g = good(p?.item)
  if (!g || (g.price && !owned.includes(g.id))) throw Error('상점에서 먼저 구매해 주세요.')
  if (before ? before.id !== p.id || before.item !== p.item : p.id !== 'new')
    throw Error('소품을 다시 선택해 주세요.')
  if (!before && layout.length >= maxPieces) throw Error('기존 소품을 하나 보관해 주세요.')
  const reason = blocked(p, layout)
  if (reason) throw Error(reason)
  const next = { id: before?.id ?? crypto.randomUUID(), item: g.id, u: p.u, v: p.v, turn: p.turn }
  return before ? layout.map((o) => (o.id === before.id ? next : o)) : [...layout, next]
}
