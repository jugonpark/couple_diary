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
 {name:'숲속 무대',activity:'숲속 무대 댄스',moment:'dance'},
 {name:'강변 잔디마당',activity:'강바람에 손 흔들기',moment:'wave'},
 {name:'조개빛 광장',activity:'바닷가 볼 뽀뽀',moment:'kiss'},
] as const
export const onPlaza=([u,v]:Point)=>Math.abs(u)<=1.5&&v>=3.65&&v<=5.35
export { bench }
// All sittable benches per stage: Park (3 benches), Han River (2 riverside benches), Beach (none).
export const stageBenches: readonly (readonly Point[])[] = [
  [bench, [7.8, 4.6], [-6.8, 8.2]],
  [
    [4.8, -3.45],
    [-4.8, -3.45],
  ],
  [],
]
export function nearestBench(stage: number, p: Point): Point | null {
  const list = stageBenches[stage]
  if (!list?.length) return null
  let best = list[0]
  let bestD = Math.hypot(p[0] - best[0], p[1] - best[1])
  for (let i = 1; i < list.length; i++) {
    const d = Math.hypot(p[0] - list[i][0], p[1] - list[i][1])
    if (d < bestD) {
      best = list[i]
      bestD = d
    }
  }
  return best
}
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
export function seatX(seat: Role, target: Point = bench) {
  return target[0] + (seat ? 0.58 : -0.58)
}
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
export function freeSeat(p: Point, taken: Role | null, target: Point = bench): Role {
  if (taken !== null) return taken === 1 ? 0 : 1
  return p[0] < target[0] ? 0 : 1
}
export function canSit(stage: number, p: Point) {
  const b = nearestBench(stage, p)
  if (!b) return false
  const front = b[1] + 0.38
  return p[1] >= front && p[1] <= b[1] + 1.38 && Math.abs(p[0] - b[0]) <= 1.34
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
  if (stageBenches[stage]?.length) list.push(canSit(stage, p) ? 'sit' : 'bench')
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
  const targetBench = nearestBench(stage, p) ?? bench
  const seat = freeSeat(p, taken, targetBench)
  const approachV = targetBench[1] + 1.02
  const options: Point[] =
    action === 'bench'
      ? [
          [seatX(seat, targetBench), approachV],
          [seatX(seat === 0 ? 1 : 0, targetBench), approachV],
          [targetBench[0] + 1.2, approachV],
          [targetBench[0] - 1.2, approachV],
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
    const targetBench = nearestBench(stage, p) ?? bench
    state.seats[role] = freeSeat(p, state.seats[1 - role], targetBench)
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
