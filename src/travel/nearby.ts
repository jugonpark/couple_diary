import { parkBench as bench } from './scenery.ts'
import { islandTarget } from './islandWalk.ts'
import { limit, type Point, type Role } from '../pair.ts'

export type Outing = {
  flowerId?: string
  recipient?: Role
  seats: [Role | null, Role | null]
  flower: { role: Role; at: number } | null
}
export type NearbyAction =
  'release' | 'plaza' | 'festival' | 'bench' | 'sit' | 'stand' | 'garden' | 'pick' | 'approach' | 'hold' | 'hug' | 'portrait'
export const plazas = [
 {name:'꽃무대',activity:'꽃무대 댄스',moment:'dance'},
 {name:'바람개비 광장',activity:'바람에 손 흔들기',moment:'wave'},
 {name:'조개빛 광장',activity:'바닷가 볼 뽀뽀',moment:'kiss'},
] as const
export const onPlaza=([u,v]:Point)=>Math.abs(u)<=1.5&&v>=3.65&&v<=5.35
export { bench }
export const benchWidth = 2.96
export const benchFront = bench[1] + 0.38
export const benchTop = 0.55
export const gardens: Point[] = [
  [1.62, 2.58],
  [1.56, 2.54],
  [-0.3, 2.72],
]
export const bloomTime = 15000
export function outing(): Outing {
  return { seats: [null, null], flower: null }
}
export function seatX(seat: Role) {
  return bench[0] + (seat ? 0.58 : -0.58)
}
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
export function freeSeat(p: Point, taken: Role | null): Role {
  if (taken !== null) return taken === 1 ? 0 : 1
  return p[0] < bench[0] ? 0 : 1
}
export function canSit(stage: number, p: Point) {
  return stage === 0 && p[1] >= benchFront && p[1] <= 0.13 && Math.abs(p[0] - bench[0]) <= 1.34
}
export function canPick(stage: number, p: Point) {
  return distance(p, gardens[stage]) <= 1.18
}
export function togetherHere(a: Point, b: Point) {
  return distance(a, b) <= 1.58
}
export function available(
  stage: number,
  positions: Point[],
  role: Role,
  state: Outing,
  now: number,
  partner: boolean,
): NearbyAction[] {
  if (state.seats[role] !== null) return ['stand']
  const p = positions[role]
  const list: NearbyAction[] = []
  if (stage === 0) list.push(canSit(stage, p) ? 'sit' : 'bench')
  if (!state.flower || now - state.flower.at >= bloomTime) list.push(canPick(stage, p) ? 'pick' : 'garden')
  if (partner && state.seats[1 - role] === null) {
    if (togetherHere(p, positions[1 - role])) list.push('hold', 'hug')
    else list.push('approach')
  }
  return list
}

export function walkTo(
  action: 'bench' | 'garden' | 'approach',
  stage: number,
  p: Point,
  other: Point,
  taken: Role | null,
  stamps = 0,
): Point {
  const side = p[0] < other[0] ? -1 : 1
  const [x, y] = gardens[stage]
  const seat = freeSeat(p, taken)
  const options: Point[] =
    action === 'bench'
      ? [
          [seatX(seat), -0.22],
          [seatX(seat === 0 ? 1 : 0), -0.22],
          [bench[0] + 1.2, -0.22],
          [bench[0] - 1.2, -0.22],
        ]
      : action === 'garden'
        ? [
            [x - 0.43, y - 0.3],
            [x + 0.53, y - 0.41],
            [x - 1.04, y - 0.4],
            [x + 1.04, y - 0.4],
            [x, y - 1.1],
          ]
        : [
            [other[0] + side * 1.3, other[1]],
            [other[0] - side * 1.3, other[1]],
          ]
  const reachable = options.map((point) => limit(point, stage, stamps))
  return reachable.find(([u, v]) => Math.hypot(u - other[0], (v - other[1]) * 0.65) >= 1.1) ?? reachable[0]
}

// Local play and the room server apply exactly the same distance and occupancy checks.
export function interact(state: Outing, role: Role, action: string, stage: number, p: Point, now: number) {
  if (action === 'stand' && state.seats[role] !== null) {
    state.seats[role] = null
    return true
  }
  if (state.seats[role] !== null) return false
  if (action === 'sit' && canSit(stage, p)) {
    state.seats[role] = freeSeat(p, state.seats[1 - role])
    return true
  }
  if (action === 'pick' && canPick(stage, p) && (!state.flower || now - state.flower.at >= bloomTime)) {
    state.flower = { role, at: now }
    return true
  }
  return false
}

export function meetingPoint(a: Point, b: Point, stage: number, _stamps = 0): Point {
  return islandTarget([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], stage, 0.88)
}
