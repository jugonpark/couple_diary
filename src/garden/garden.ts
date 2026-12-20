import type { Plant, GardenCommand } from './flowers.ts'
import type { Role, Point } from '../pair.ts'

// Coordinates follow the camera's screen axes, as in the main walk.
export const plots: Point[] = [
  [-2.42, -1.52],
  [0, -1.52],
  [2.42, -1.52],
  [-2.42, 1.52],
  [0, 1.52],
  [2.42, 1.52],
]
export const gardenStart = (): [Point, Point] => [
  [-1.21, 0.05],
  [1.21, 0.05],
]
export type Beds = (Plant | null)[]
export const newBeds = (): Beds => plots.map(() => null)
export type Gardening = {
  role: Role
  bed: number
  action: GardenCommand['action']
  at: number
  flowerId: string
}
export function validBed(bed: number) {
  return Number.isInteger(bed) && bed >= 0 && bed < plots.length
}
export function inReach(p: Point, bed: number) {
  if (!validBed(bed)) return false
  const [x, y] = plots[bed]
  return Math.hypot(p[0] - x, p[1] - y) <= 1.41
}
export function gardenLimit([u, v]: Point): Point {
  const depth = Math.min(3.2, Math.max(-2.55, v))
  const width = Math.min(3.64, 5.01 - Math.abs(depth))
  const x = Math.max(-width, Math.min(width, u))
  const y = depth
  for (const [a, b] of plots) {
    const dx = x - a,
      dy = y - b
    if (Math.abs(dx) < 0.96 - 1e-6 && Math.abs(dy) < 0.79 - 1e-6) {
      const candidates: Point[] = []
      for (const sign of [-1, 1]) {
        const side = a + sign * 0.96
        if (Math.abs(side) <= width) candidates.push([side, y])
        const row = b + sign * 0.79
        candidates.push([Math.sign(x) * Math.min(Math.abs(x), 5.01 - Math.abs(row)), row])
      }
      const distance = ([px, py]: Point) => Math.hypot(px - x, py - y)
      return candidates.sort((p, q) => distance(p) - distance(q))[0]
    }
  }
  return [x, y]
}
export function beside(bed: number, from: Point, other: Point): Point {
  const [a, b] = plots[bed]
  const options: Point[] = [gardenLimit([a - 1.18, b]), gardenLimit([a + 1.18, b])]
  const score = ([u, v]: Point) =>
    Math.hypot(u - from[0], v - from[1]) + (Math.hypot(u - other[0], v - other[1]) < 1 ? 10 : 0)
  return options.filter(([u, v]) => Math.abs(u) + Math.abs(v) <= 5.01).sort((p, q) => score(p) - score(q))[0]
}

// Cross rows via the centre path or a gap between planters.
export function gardenRoute(from: Point, to: Point): Point[] {
  const [x, y] = from,
    [u, v] = to
  if (Math.hypot(x - u, y - v) < 0.68) return [to]
  const lane = (a: number) => (a < -2.42 ? -3.38 : a < 0 ? -1.21 : a < 2.42 ? 1.21 : 3.38)
  const entry = (a: number, b: number): Point[] => {
    if (Math.abs(b) < 0.74) return [[a, 0]]
    const l = lane(a)
    if (Math.abs(b) > 2.3 && Math.abs(l) + Math.abs(b) > 5.01)
      return [
        [Math.sign(a) * 1.21, b],
        [Math.sign(a) * 1.21, 0],
      ]
    return [
      [l, b],
      [l, 0],
    ]
  }
  if (lane(x) === lane(u) && Math.abs(x - lane(x)) < 0.3 && Math.abs(u - lane(u)) < 0.3) return [to]
  return [...entry(x, y), ...entry(u, v).reverse(), to]
}
