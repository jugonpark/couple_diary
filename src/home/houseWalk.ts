import { size, type Spot } from '../shop/interior.ts'
import { canWalk } from './homeZone.ts'
import type { Zone } from './sceneContract.ts'
type Point = [number, number]
let cachedOutdoorGrid: { cells: Point[]; index: Map<number, number> } | null = null
function outdoorGrid() {
  if (cachedOutdoorGrid) return cachedOutdoorGrid
  const cells: Point[] = []
  for (let i = -46; i < 85; i++)
    for (let j = -12; j < 100; j++) {
      const x = i * 0.25 - 4.75,
        z = j * 0.25 - 2.75
      if (!canWalk('outdoor', 'living', { x, z }, true)) continue
      cells.push([x, z])
    }
  const index = new Map(cells.map(([x, z], i) => [x * 128 + z, i]))
  cachedOutdoorGrid = { cells, index }
  return cachedOutdoorGrid
}
// Search the actual floor plan once per destination, strictly within the active zone.
export function walkTo(
  plan: Spot[],
  goal: Spot,
  start: Point,
  side: number,
  floor = false,
  zone?: Zone,
): Point[] {
  const activeZone: Zone = zone ?? (start[1] > 3.25 || goal.z > 3.25 ? 'outdoor' : 'indoor')
  const outside = activeZone === 'outdoor'
  const obstacles = outside
    ? []
    : plan.filter((s) => s.room === goal.room).map((s) => ({ s, extent: size(s) }))
  const [w, d] = size(goal)
  const free = (x: number, z: number) =>
    !obstacles.some(
      ({ s, extent: [width, depth] }) =>
        Math.abs(x - s.x) < width / 2 + 0.14 && Math.abs(z - s.z) < depth / 2 + 0.12,
    )
  let cells: Point[]
  let index: Map<number, number>
  let first = 0,
    nearest = Infinity
  if (outside) {
    const grid = outdoorGrid()
    cells = grid.cells
    index = grid.index
    for (let i = 0; i < cells.length; i++) {
      const [x, z] = cells[i]
      const distance = Math.hypot(x - start[0], z - start[1])
      if (distance < nearest) {
        first = i
        nearest = distance
      }
    }
  } else {
    cells = []
    for (let i = -14; i < 54; i++)
      for (let j = 0; j < 25; j++) {
        const x = i * 0.25 - 4.75,
          z = j * 0.25 - 2.75
        if (!canWalk(activeZone, goal.room, { x, z }, true)) continue
        if (!free(x, z)) continue
        const distance = Math.hypot(x - start[0], z - start[1])
        if (distance < nearest) {
          first = cells.length
          nearest = distance
        }
        cells.push([x, z])
      }
    index = new Map(cells.map(([x, z], i) => [x * 128 + z, i]))
  }
  if (!cells.length) return [start]
  const parent = new Map<number, number>([[first, -1]])
  const queue = [first]
  let best = first,
    score = Infinity
  for (const id of queue) {
    const [x, z] = cells[id]
    const dx = x - goal.x,
      dz = z - goal.z
    const cost = floor
      ? Math.hypot(dx, dz)
      : Math.hypot(dx - side * 0.75, dz - d / 2 - 0.46) +
        Math.max(0, 0.51 - side * dx) * 2 +
        (dz < 0 && Math.abs(dx) < w / 2 + 0.35 ? 1.6 : 0)
    if (cost < score) {
      score = cost
      best = id
    }
    for (const delta of [-32, 32, -0.25, 0.25]) {
      const next = index.get(x * 128 + z + delta)
      if (next !== undefined && !parent.has(next)) {
        queue.push(next)
        parent.set(next, id)
      }
    }
  }
  const route: Point[] = []
  for (let id = best; id !== -1; id = parent.get(id)!) {
    const [x, z] = cells[id]
    if (
      route.length >= 2 &&
      ((route[0][0] === x && route[1][0] === x) || (route[0][1] === z && route[1][1] === z))
    )
      route.shift()
    route.unshift(cells[id])
  }
  return route
}
