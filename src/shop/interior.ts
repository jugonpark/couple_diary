import { basePrice } from '../pricing.ts'
export const catalog = [
  { id: 'lamp', name: '꿀빛 스탠드', price: 10, w: 0.84, d: 0.84 },
  { id: 'pouf', name: '딸기 푸프', price: 15, w: 1.25, d: 1.25 },
  { id: 'cactus', name: '사막 정원', price: 20, w: 0.98, d: 0.9 },
  { id: 'speaker', name: '빈티지 라디오', price: 25, w: 1.34, d: 0.76 },
  { id: 'mirror', name: '달빛 전신거울', price: 30, w: 1.18, d: 0.67 },
  { id: 'drawer', name: '체리 서랍장', price: 35, w: 1.86, d: 0.91 },
  { id: 'fridge', name: '민트 냉장고', price: 40, w: 1.36, d: 1.14 },
  { id: 'aquarium', name: '작은 수족관', price: 50, w: 1.85, d: 0.95 },
  { id: 'bayWindow', name: '풍경 창문', price: 30, w: 1.96, d: 0.42 },
] as const
export type ProductId = (typeof catalog)[number]['id']
export const product = (id: unknown) => catalog.find((p) => p.id === id)
export const furnitureOwned = (raw: unknown) =>
  catalog.filter((p) => Array.isArray(raw) && raw.includes(p.id)).map((p) => p.id)
export const furnitureSpent = (ids: readonly string[] = []) =>
  catalog.reduce((n, p) => n + (ids.includes(p.id) ? basePrice(p) : 0), 0)
export const rooms = { living: '거실', bedroom: '침실', kitchen: '주방' }
export type Room = keyof typeof rooms
export const baseSize = {
  stove: [2.89, 1.28],
  windowSeat: [2.98, 1.72],
  bed: [2.86, 2.12],
  plants: [2.42, 1.67],
  table: [2.68, 1.42],
  shelf: [2.2, 1.24],
}
export type Basic = keyof typeof baseSize
export type Item = Basic | ProductId
export type Spot = { item: Item; room: Room; x: number; z: number; turn: number }
export type Plan = { layout: Basic[]; expanded?: boolean; places?: Spot[]; revision?: number }
export type Renovation = { type: 'expand' } | { type: 'place' | 'remove'; spot: Spot; revision: number }
export function positions(plan: Plan): Spot[] {
  if (plan.places) return plan.places
  return plan.layout.map((item, j) => ({
    item,
    room: 'living',
    x: ((j % 3) - 1) * 3.24,
    z: j < 3 ? -2.04 : 1.62,
    turn: 0,
  }))
}
export function size(s: Spot) {
  const p = product(s.item)
  const [w, d] = p ? [p.w, p.d] : baseSize[s.item as Basic]
  return s.turn % 2 ? [d, w] : [w, d]
}
export function conflict(s: Spot, all: Spot[], expanded: boolean) {
  if (
    !s ||
    typeof s.item !== 'string' ||
    (!product(s.item) && !Object.hasOwn(baseSize, s.item)) ||
    typeof s.room !== 'string' ||
    !Object.hasOwn(rooms, s.room) ||
    (!expanded && s.room !== 'living') ||
    !Number.isFinite(s.x) ||
    !Number.isFinite(s.z) ||
    !Number.isInteger(s.turn) ||
    s.turn < 0 ||
    s.turn > 3
  )
    return '가구와 방향을 확인해 주세요.'
  const [w, d] = size(s)
  if (Math.abs(s.x) + w / 2 > 8.3 || s.z - d / 2 < -3.15 || s.z + d / 2 > 3.32)
    return '벽 안쪽으로 옮겨 주세요.'
  const nearDoor = (s.room !== 'bedroom' && s.x - w / 2 < -6.5) ||
    (s.room !== 'kitchen' && s.x + w / 2 > 6.5)
  if (expanded && nearDoor && Math.abs(s.z + 0.28) < d / 2 + 0.69)
    return '방문 앞은 비워 주세요.'
  if (s.room === 'living' && Math.abs(s.x) < w / 2 + 0.78 && s.z + d / 2 > 2.65)
    return '현관 앞은 비워 주세요.'
  for (const b of all) {
    if (b.room !== s.room || b.item === s.item) continue
    const [bw, bd] = size(b)
    if (Math.abs(b.x - s.x) < (w + bw) / 2 + 0.035 && Math.abs(b.z - s.z) < (d + bd) / 2 + 0.035)
      return '다른 가구와 겹쳐요.'
  }
}
export function renovate(plan: Plan, change: Renovation, owned: ProductId[]) {
  const all = positions(plan)
  if (change.type === 'expand') {
    if (plan.expanded) throw Error('이미 확장한 집이에요.')
    plan.expanded = true
    plan.places = all.map((p) => ({
      ...p,
      ...(!plan.places && p.item === 'bed' ? { x: -1.25, z: -1.78 } : {}),
      ...(!plan.places && p.item === 'stove' ? { x: 1.72, z: -2.18 } : {}),
      room: p.item === 'bed' ? 'bedroom' : p.item === 'stove' || p.item === 'table' ? 'kitchen' : 'living',
    }))
  } else {
    if (change.revision !== (plan.revision ?? 0)) throw Error('짝꿍이 배치를 바꿨어요. 다시 선택해 주세요.')
    const s = change.spot
    if (
      !s ||
      (!owned.includes(s.item as ProductId) &&
        !(change.type === 'place' && plan.layout.includes(s.item as Basic)))
    )
      throw Error('보유한 가구를 선택해 주세요.')
    const rest = all.filter((b) => b.item !== s.item)
    if (change.type === 'place') {
      const issue = conflict(s, all, !!plan.expanded)
      if (issue) throw Error(issue)
      rest.push({ item: s.item, x: s.x, z: s.z, room: s.room, turn: s.turn })
    }
    plan.places = rest
  }
  plan.revision = (plan.revision ?? 0) + 1
}
export function suggestSpot(item: Item, room: Room, plan: Plan): Spot {
  const all = positions(plan)
  const old = all.find((s) => s.item === item)
  if (old?.room === room) return { ...old }
  const s = { room, item, x: 0, z: 0, turn: old?.turn ?? 0 }
  for (let z = 0; z < 13; z++)
    for (let x = 0; x < 33; x++) {
      const candidate = {
        ...s,
        x: (x % 2 ? -1 : 1) * Math.ceil(x / 2) * 0.5,
        z: (z % 2 ? -1 : 1) * Math.ceil(z / 2) * 0.5,
      }
      if (!conflict(candidate, all, !!plan.expanded)) return candidate
    }
  return s
}
