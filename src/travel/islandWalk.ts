import type { Point } from '../pair.ts'
import { borderTrees, trailLights, duneRocks, parkLamp, parkBench, groves, fireSite, tentDoor, tentScale } from './scenery.ts'
import { coastRadius } from './travelCoast.ts'
import { sites } from './trails.ts'

const kinds = ['park', 'river', 'beach'] as const
const margin = 0.58
// Horizontal capsules cover the feet of solid props, not their entire row of terrain.
type Block = readonly [x: number, z: number, radius: number, halfWidth: number]
const blocks: Block[][] = groves.map((trees) => trees.map(([x, z]) => [x, z, 1.4, 0]))
// Add foot collider for the genuine south landmark (lantern / telescope / lighthouse) so characters don't clip through it.
for (let stage = 0; stage < 3; stage++) {
  for (const [x,z,size] of borderTrees[stage]) blocks[stage].push([x,z,0.85*size,0])
  for (const [x,z] of trailLights[stage]) blocks[stage].push([x,z,0.45,0])
  const [u, v] = stage === 2 ? [6.8, -4.93] : sites[2].point
  blocks[stage].push([u, v - 0.67, 0.56, 0])
}
// Helper converting 3D (x, z) prop coordinates to screen-aligned (u, v) walk coordinates.
const toUV = (x: number, z: number): readonly [number, number] => [
  (x - z) * Math.SQRT1_2,
  (x + z) * Math.SQRT1_2,
]
blocks[0].push(
  [...parkBench, 0.72, 1.15],
  [...toUV(parkLamp[0], parkLamp[1]), 0.42, 0],
  [2.98, 0.22, 0.36, 0],
  [10.8, -8.0, 1.35, 0.2],
  // Additional park trail benches
  [7.8, 4.6, 0.72, 1.15],
  [-6.8, 8.2, 0.72, 1.15],
)
// Han River picnic basket, tea tray, cooking table, kiosk, pop-up tent, riverside benches & promenade lamps.
blocks[1].push(
  [-1.55, 1.49, 0.48, 0.14],
  [0, -0.52, 0.42, 0.18],
  [0.05, -0.78, 0.54, 0.48],
  [1.85, -0.68, 0.36, 0],
  [10.6, -1.5, 1.15, 0.45],
  [-7.8, -2.3, 1.05, 0.2],
  [4.8, -3.45, 0.52, 0.92],
  [-4.8, -3.45, 0.52, 0.92],
  [-5.5, -4.75, 0.36, 0],
  [4.8, -4.8, 0.36, 0],
  [12.8, -4.65, 0.36, 0],
  [-12.2, 7.8, 0.42, 0],
  [12.2, 7.6, 0.42, 0],
)
for (const [x,z,size] of duneRocks) blocks[2].push([x,z,1.6*size+0.22,0])
// Beach camp fire, tent, camp cooking table, shared basket, coastal cafe house & beach parasols solid footprints.
blocks[2].push(
  [...fireSite, 1.3, 0],
  [tentDoor[0], tentDoor[1] - 0.965 * tentScale, 1.46, 0.35],
  [-0.08, -0.82, 0.56, 0.52],
  [1.67, -0.9, 0.36, 0],
  [9.2, -1.6, 0.95, 0.35],
  [2.95, -0.35, 0.38, 0],
  [4.55, -1.75, 0.38, 0],
)

function onLand(x: number, z: number, stage: number) {
  return Math.hypot(x, z) <= coastRadius(kinds[stage], Math.atan2(z, x)) - margin + 1e-8
}
function clear(x: number, z: number, stage: number, w: number, buffer = 0) {
  for (const [u, v, r, h] of blocks[stage]) {
    const dx = Math.max(0, Math.abs(x - u) - h - w)
    if (dx * dx + (z - v) ** 2 < (r + buffer) ** 2) return false
  }
  return onLand(x - w, z, stage) && (!w || onLand(x + w, z, stage))
}

// Stamps gate discoveries only. Clip the full footprint against the rendered coast.
export function islandTarget([x, z]: Point, stage: number, w = 0): Point {
  if (!onLand(x - w, z, stage) || !onLand(x + w, z, stage)) {
    const angle = Math.atan2(z, x)
    let r = coastRadius(kinds[stage], angle) - margin
    const a = Math.cos(angle),
      b = Math.sin(angle)
    if (w) {
      let lo = 0
      for (let i = 0; i < 16; i++) {
        const m = (lo + r) / 2
        if (onLand(a * m - w, b * m, stage) && onLand(a * m + w, b * m, stage)) lo = m
        else r = m
      }
      r = lo
    }
    x = a * r
    z = b * r
  }
  if (clear(x, z, stage, w)) return [x, z]
  // A click inside a prop goes to its nearest open side, even for overlapping footprints.
  for (let i = 1; i <= 80; i++) {
    for (let j = 0; j < 32; j++) {
      const u = x + i * 0.05 * Math.sin((j * Math.PI) / 16),
        v = z + i * 0.05 * Math.cos((j * Math.PI) / 16)
      if (clear(u, v, stage, w, 0.01)) return [u, v]
    }
  }
  return [0, 0.45]
}

export function islandRoute(from: Point, goal: Point, stage: number, w = 0): Point[] {
  const end = islandTarget(goal, stage, w)
  // A released interaction or old save can start within a newly solid footprint.
  const start = islandTarget(from, stage, w)
  if (start[0] !== from[0] || start[1] !== from[1]) return [from, ...islandRoute(start, end, stage, w)]
  function visible(a: Point, b: Point) {
    const dx = b[0] - a[0],
      dz = b[1] - a[1]
    const n = Math.ceil(Math.hypot(dx, dz) * 16)
    for (let i = 1; i < n; i++)
      if (!clear(a[0] + (dx * i) / n, a[1] + (dz * i) / n, stage, w, 0.0015)) return false
    return true
  }
  if (visible(from, end)) return [from, end]
  // Search only on blocked taps. Join the exact target from a nearby cell and smooth the path.
  const queue = [from]
  const parent = [-1]
  const seen = new Set<number>()
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i]
    if (i && Math.hypot(p[0] - end[0], p[1] - end[1]) < 0.5 && visible(p, end)) {
      const path = [end]
      for (let k = i; k >= 0; k = parent[k]) path.unshift(queue[k])
      for (let k = 0; k < path.length - 2; k++) {
        let j = path.length - 1
        while (j > k + 1 && !visible(path[k], path[j])) j--
        path.splice(k + 1, j - k - 1)
      }
      return path
    }
    const u = Math.round(p[0] * 4),
      v = Math.round(p[1] * 4)
    for (const [a, b] of [
      [u + 1, v],
      [u - 1, v],
      [u, v + 1],
      [u, v - 1],
      [u, v],
    ]) {
      const id = a * 128 + b
      if (seen.has(id)) continue
      seen.add(id)
      if (!clear(a / 4, b / 4, stage, w, 0.03)) continue
      queue.push([a / 4, b / 4])
      parent.push(i)
    }
  }
  return [from]
}
