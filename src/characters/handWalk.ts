import { islandRoute } from '../travel/islandWalk.ts'
import { type Point, type Profiles } from '../pair.ts'
import { size, type Spot } from '../shop/interior.ts'
import { good, type Placement } from '../shop/gardenShop.ts'
import { gardenLimit } from '../garden/garden.ts'
import { type Encounter } from './affection.ts'

export type HandRoute = { at: number; points: Point[]; stride: number }
type Space = {
  place: Encounter['place'] | 'travel'
  plan?: Spot[]
  decor?: Placement[]
  stage?: number
  stamps?: number
}
export function meetingCenter(room: Encounter['place'], plan: Spot[], decor: Placement[]): Point {
  const xs = [0, -1.5, 1.5, -2.5, 2.5]
  const zs = room === 'garden' ? [0, 0.48, -0.48, 2.7] : [-0.25, 0.25, 2.9, -1.5, 1.5]
  const options = zs.flatMap((z) => xs.map((x) => [x, z] as Point))
  const [cx, cz] =
    options.find(([x, z]) =>
      room === 'garden'
        ? Math.abs(x) + Math.abs(z) < 3.7 &&
          decor.every(
            (p) => Math.hypot(Math.max(0, Math.abs(p.u - x) - 0.85), p.v - z) > good(p.item)!.r + 0.23,
          )
        : plan.every(
            (s) =>
              s.room !== room ||
              Math.abs(s.x - x) > size(s)[0] / 2 + 1.1 ||
              Math.abs(s.z - z) > size(s)[1] / 2 + 0.32,
          ),
    ) ?? options[0]
  return [cx, cz]
}
export function startHolding(event: Encounter, plan: Spot[], decor: Placement[]) {
  return firstStroll(meetingCenter(event.place, plan, decor), event.start! + 3200, {
    place: event.place,
    plan,
    decor,
  })
}
export const beginWalk = (point: Point, at: number): HandRoute => ({ points: [point], at, stride: 0 })

// Start together even without a second tap. Use the same collision checks as manual walking.
export function firstStroll(origin: Point, at: number, space: Space) {
  const start = beginWalk(origin, at)
  const [x, z] = origin
  const side = x < -0.3 ? -1 : 1
  for (const [dx, dz] of [
    // Leave the bench toward the open foreground instead of walking behind the sign.
    ...(space.place === 'travel' ? [[-side, 1.65]] : []),
    // Finish in the open centre of the room, clear of the tall flower pots.
    [-(space.place === 'garden' ? 2.5 : 1.5) * side, 0],
    [(space.place === 'garden' ? 2.5 : 1.5) * side, 0],
    [0, 2],
    [0, -2],
  ]) {
    const route = steer(start, at, [x + dx, z + dz], space)
    const end = route.points[route.points.length - 1]
    if (Math.hypot(end[0] - x, end[1] - z) >= 1) return route
  }
  return start
}

export function sampleWalk(route: HandRoute, now: number) {
  const { points } = route
  const elapsed = Math.max(0, now - route.at)
  let remaining = elapsed * 0.00255,
    stride = route.stride
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i - 1],
      dx = points[i][0] - x,
      dz = points[i][1] - z
    const length = Math.hypot(dx, dz)
    if (remaining < length) {
      const center: Point = [x + (dx * remaining) / length, z + (dz * remaining) / length]
      return {
        center,
        stride: stride + remaining,
        moving: now >= route.at,
        heading: dx / length,
        depth: dz / length,
      }
    }
    remaining -= length
    stride += length
  }
  const center = points[points.length - 1]
  const previous = points[points.length - 2] ?? center
  const dx = center[0] - previous[0],
    dz = center[1] - previous[1]
  const length = Math.hypot(dx, dz) || 1
  return { center, stride, moving: false, heading: dx / length, depth: dz / length }
}

export function handPositions(center: Point, profiles: Profiles): [Point, Point] {
  const [a, b] = profiles.map((p) => p.species)
  const classic = (a === 'bear' && b === 'raccoon') || (b === 'bear' && a === 'raccoon')
  const gap = 0.51
  const dx = classic && a === 'raccoon' ? -gap : gap
  return [
    [center[0] - dx, center[1]],
    [center[0] + dx, center[1]],
  ]
}

// Route the full pair through the same connected aisle. Never clamp one partner separately.
export function steer(route: HandRoute, now: number, target: Point, space: Space): HandRoute {
  const { center, stride } = sampleWalk(route, now)
  const at = Math.max(now, route.at)
  const { place } = space
  if (place === 'travel') {
    return { at, stride, points: islandRoute(center, target, space.stage ?? 0, 0.66) }
  }
  const items = space.plan?.filter((p) => p.room === place).map((p) => ({ p, extent: size(p) })) ?? []
  function clear(x: number, z: number) {
    if (place === 'garden') {
      for (const dx of [-0.63, 0, 0.63]) {
        const p = gardenLimit([x + dx, z])
        if (Math.hypot(p[0] - x - dx, p[1] - z) > 0.001) return false
      }
      return !space.decor?.some(
        (p) => Math.hypot(Math.max(0, Math.abs(p.u - x) - 0.63), p.v - z) < good(p.item)!.r + 0.15,
      )
    }
    return (
      Math.abs(x) <= 4.25 &&
      Math.abs(z) <= 3 &&
      !items.some(
        ({ p, extent: [w, d] }) => Math.abs(p.x - x) < w / 2 + 0.8 && Math.abs(p.z - z) < d / 2 + 0.15,
      )
    )
  }
  const queue: Point[] = [center]
  const seen = new Set<number>()
  const parent = [-1]
  let best = 0,
    score = Infinity
  for (let i = 0; i < queue.length; i++) {
    const [x, z] = queue[i]
    const dist = Math.hypot(x - target[0], z - target[1])
    if (dist < score) {
      best = i
      score = dist
    }
    if (score < 0.01) break
    const u = Math.round(x * 4),
      v = Math.round(z * 4)
    for (const [a, b] of [
      [u + 1, v],
      [u - 1, v],
      [u, v - 1],
      [u, v + 1],
      [u, v],
    ]) {
      const id = a * 100 + b
      if (seen.has(id)) continue
      seen.add(id)
      if (!clear(a / 4, b / 4)) continue
      queue.push([a / 4, b / 4])
      parent.push(i)
    }
  }
  const points: Point[] = []
  for (let i = best; i >= 0; i = parent[i]) points.unshift(queue[i])
  // Skip grid corners only when the entire pair fits across the diagonal.
  for (let i = 0; i + 2 < points.length; i++) {
    const [x, z] = points[i]
    for (let j = points.length - 1; j > i + 1; j--) {
      const dx = points[j][0] - x,
        dz = points[j][1] - z
      const samples = Math.ceil(Math.hypot(dx, dz) * 16)
      let k = 1
      while (k < samples && clear(x + (dx * k) / samples, z + (dz * k) / samples)) k++
      if (k >= samples) {
        points.splice(i + 1, j - i - 1)
        break
      }
    }
  }
  return { at, stride, points }
}

export function handGait(
  walk: Pick<ReturnType<typeof sampleWalk>, 'stride' | 'moving' | 'heading' | 'depth'> = {
    stride: 0,
    moving: false,
    heading: 0,
    depth: 0,
  },
) {
  // One cycle per two footfalls. Keep the same phase when a destination changes.
  return {
    handStep: {
      phase: (walk.stride * Math.PI) / 0.66,
      heading: walk.heading,
      depth: walk.depth,
      walking: walk.moving,
    },
    jointLean: 0,
    jointScale: 1,
    extraLift: 0,
  }
}
