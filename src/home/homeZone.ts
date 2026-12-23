import type { Role } from '../pair.ts'
import { positions, rooms, size, type Room } from '../shop/interior.ts'
import type { Home } from './home.ts'
import { initialYard, yardPoint } from './yard.ts'
import type { Destination, Location, Point, Zone } from './sceneContract.ts'

export const INDOOR_Z_LIMIT = 3.25
export const INDOOR_DOOR_Z = 3.25
export const OUTDOOR_SPAWN_Z = 5.25
export const INDOOR_SPAWN_Z = 2.95

export function locationsEqual(a: Location, b: Location): boolean {
  return a.zone === b.zone && a.room === b.room
}

export function canWalk(zone: Zone, room: Room, point: Point, expanded: boolean): boolean {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.z)) return false
  if (typeof room !== 'string' || !Object.hasOwn(rooms, room)) return false
  if (!expanded && room !== 'living') return false
  if (zone === 'indoor') {
    return Math.abs(point.x) <= 8.15 && point.z >= -3.25 && point.z <= INDOOR_Z_LIMIT
  }
  return room === 'living' && (point.z > INDOOR_Z_LIMIT || Math.abs(point.x) > 8.15) && yardPoint(point.x, point.z)
}

export function encodeStep(destination: Destination): { type: 'step'; room: Room; x: number; z: number } {
  return {
    type: 'step',
    room: destination.zone === 'outdoor' ? 'living' : destination.room,
    x: Math.round(destination.x * 100) / 100,
    z: Math.round(destination.z * 100) / 100,
  }
}

export function decodeStep(
  step: { room?: unknown; x?: unknown; z?: unknown } | undefined | null,
  expanded: boolean,
): Destination | null {
  if (!step || typeof step !== 'object') return null
  const { room, x, z } = step
  if (typeof room !== 'string' || !Object.hasOwn(rooms, room)) return null
  if (typeof x !== 'number' || typeof z !== 'number' || !Number.isFinite(x) || !Number.isFinite(z)) return null
  if (!expanded && room !== 'living') return null
  if (room === 'living' && (z > INDOOR_Z_LIMIT || Math.abs(x) > 8.15)) {
    if (!canWalk('outdoor', 'living', { x, z }, expanded)) return null
    return { zone: 'outdoor', room: 'living', x, z }
  }
  if (!canWalk('indoor', room as Room, { x, z }, expanded)) return null
  return { zone: 'indoor', room: room as Room, x, z }
}

export function resolveRoleLocation(home: Home, role: Role): Location {
  const expanded = !!home.expanded
  const decoded = decodeStep(home.steps?.[role], expanded)
  if (decoded) {
    return decoded.zone === 'outdoor'
      ? { zone: 'outdoor', room: 'living' }
      : { zone: 'indoor', room: decoded.room }
  }
  const activity = home.activities?.[role]
  const targetItem = activity === 'tv' ? 'windowSeat' : activity
  if (targetItem && targetItem !== 'auto' && targetItem !== 'rain') {
    const spot = positions(home).find((s) => s.item === targetItem)
    if (spot && (expanded || spot.room === 'living')) {
      return { zone: 'indoor', room: spot.room }
    }
  }
  return { zone: 'indoor', room: 'living' }
}

export function isPointFree(
  location: Location,
  point: Point,
  home: Home,
  otherPoint?: Point | null,
): boolean {
  if (!canWalk(location.zone, location.room, point, !!home.expanded)) return false
  if (otherPoint && Math.hypot(point.x - otherPoint.x, point.z - otherPoint.z) < 0.48) return false

  if (location.zone === 'indoor') {
    const obstacles = positions(home).filter((s) => s.room === location.room)
    for (const s of obstacles) {
      const [width, depth] = size(s)
      if (Math.abs(point.x - s.x) < width / 2 + 0.14 && Math.abs(point.z - s.z) < depth / 2 + 0.12) {
        return false
      }
    }
    return true
  }

  // Outdoor: avoid active yard props (keeping initial mailbox at (1.69, 4.57) clear of central path).
  const mask = home.yard ?? 3
  const spots = home.yardSpots ?? initialYard
  for (let i = 0; i < spots.length; i++) {
    if (!(mask & (1 << i))) continue
    const s = spots[i]
    if (!s || !Number.isFinite(s.x) || !Number.isFinite(s.z)) continue
    const radius = i === 2 ? 0.92 : 0.62
    if (Math.hypot(point.x - s.x, point.z - s.z) < radius) return false
  }
  return true
}

export function resolveSpawn(
  location: Location,
  role: Role,
  home: Home,
  options?: { fromRoom?: Room; otherPoint?: Point | null },
): Destination | null {
  const expanded = !!home.expanded
  if (location.zone === 'indoor' && !expanded && location.room !== 'living') return null
  const side = role === 0 ? -1 : 1
  const other = options?.otherPoint ?? null

  const primary: Point[] = []
  if (location.zone === 'outdoor') {
    primary.push(
      { x: side * 0.5, z: OUTDOOR_SPAWN_Z },
      { x: -side * 0.5, z: OUTDOOR_SPAWN_Z },
      { x: 0, z: OUTDOOR_SPAWN_Z },
      { x: 0, z: 5.75 },
    )
  } else if (options?.fromRoom && options.fromRoom !== location.room) {
    const fromLeft =
      options.fromRoom === 'bedroom' || (options.fromRoom === 'living' && location.room === 'kitchen')
    const sx = fromLeft ? -6.95 : 6.95
    primary.push(
      { x: sx, z: -0.28 + side * 0.24 },
      { x: sx, z: -0.28 },
      { x: sx, z: -0.28 - side * 0.24 },
    )
  } else {
    primary.push(
      { x: side * 0.5, z: INDOOR_SPAWN_Z },
      { x: -side * 0.5, z: INDOOR_SPAWN_Z },
      { x: 0, z: INDOOR_SPAWN_Z },
      { x: 0, z: 2.5 },
    )
  }

  for (const pt of primary) {
    if (isPointFree(location, pt, home, other)) {
      return { ...location, x: pt.x, z: pt.z }
    }
  }

  // Deterministic 0.25-grid ring search around the first candidate inside the same zone/room.
  const anchor = primary[0]
  const maxRing = location.zone === 'outdoor' ? 28 : 20
  for (let ring = 1; ring <= maxRing; ring++) {
    for (let dx = -ring; dx <= ring; dx++) {
      for (let dz = -ring; dz <= ring; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue
        const candidate = {
          x: Math.round((anchor.x + dx * 0.25) * 100) / 100,
          z: Math.round((anchor.z + dz * 0.25) * 100) / 100,
        }
        if (isPointFree(location, candidate, home, other)) {
          return { ...location, x: candidate.x, z: candidate.z }
        }
      }
    }
  }
  return null
}

export function safeInitialLocation(): Location {
  return { zone: 'indoor', room: 'living' }
}
