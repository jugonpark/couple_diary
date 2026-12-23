// Coordinates shared by the host, the renderer and the walking grid.
import { yardCatalogItem, yardPropSize } from '../shop/yardCatalog.ts'

export const outings = [
  { name: '꽃길', x: -6, z: 9, action: '정원으로' },
  { name: '소풍 언덕', x: 5.5, z: 10, action: '일기 쓰기' },
  { name: '선착장', x: 0, z: 19.5, action: '여행지 고르기' },
] as const
export const orchard = [
  [-13.8, 7.6],
  [-14.6, 11.4],
  [-12.8, 15.6],
  [13.8, 7.6],
  [14.6, 11.8],
  [12.6, 15.8],
  [-7.8, 18.2],
  [7.8, 18.4],
] as const
export function yardPoint(x: number, z: number) {
  // Northwest & northeast side lawns beside/behind the cottage (strictly disjoint from indoor |x| <= 8.15)
  if (z <= 3.25) {
    if (Math.abs(x) > 8.15) {
      const h = z > 0 ? 22.0 : 7.1
      return (
        (Math.abs(x) / 15.4) ** 2.7 + (Math.abs(z) / h) ** 2.7 <= 1 &&
        !orchard.some(([a, b]) => Math.hypot(a - x, b - z) < 0.84)
      )
    }
    return Math.abs(x) <= 8.15 && z >= -3.25
  }
  if (z < 4.75) {
    if (Math.abs(x) <= 1.15) return true
    if (Math.abs(x) >= 6.8) {
      return (
        (Math.abs(x) / 15.6) ** 2.7 + (z / 22.0) ** 2.7 <= 1 &&
        !orchard.some(([a, b]) => Math.hypot(a - x, b - z) < 0.84)
      )
    }
    return false
  }
  if (z < 5.75) {
    if (Math.abs(x) <= 1.15) return true
    if (Math.abs(x) >= 4.9) {
      return (
        (Math.abs(x) / 15.6) ** 2.7 + (z / 22.0) ** 2.7 <= 1 &&
        !orchard.some(([a, b]) => Math.hypot(a - x, b - z) < 0.84)
      )
    }
    return false
  }
  if (z > 19.2) return Math.abs(x) <= 0.92 && z <= 20.5
  return (
    (x / 15.6) ** 2 + (z / 22.0) ** 2 <= 1 &&
    Math.hypot(x - 6.98, z - 9.32) > 0.62 &&
    !orchard.some(([a, b]) => Math.hypot(a - x, b - z) < 0.84) &&
    Math.hypot(x - 2.45, z - 16.5) > 1.1
  )
}
export function yardStop(x: number, z: number) {
  return outings.findIndex((p) => Math.hypot(p.x - x, p.z - z) < 1.35)
}

export type YardSpot = { x: number; z: number; turn: number }
export type IslandTier = 1 | 2 | 3
export const DEFAULT_ISLAND_TIER: IslandTier = 1
export const YARD_PROP_LIMITS: Record<IslandTier, number> = { 1: 6, 2: 12, 3: 20 }
export type YardPropOwner = 'personal' | 'shared'
export type YardInventoryItem = {
  id: string
  item: string
  owner: YardPropOwner
}
export type YardPlacedProp = YardInventoryItem & {
  x: number
  z: number
  turn: number
}
export type PublicYardProp = Omit<YardPlacedProp, 'owner'>

const YARD_PROP_CLEARANCE = 0.14
function legacySpotSize(index: number, turn: number): [number, number] {
  const [w, d] = index === 2 ? [1.4, 0.75] : [0.85, 0.85]
  return Math.abs(turn) % 2 === 1 ? [d, w] : [w, d]
}
function boxesOverlap(
  ax: number,
  az: number,
  aw: number,
  ad: number,
  bx: number,
  bz: number,
  bw: number,
  bd: number,
) {
  return (
    Math.abs(ax - bx) < (aw + bw) / 2 + YARD_PROP_CLEARANCE &&
    Math.abs(az - bz) < (ad + bd) / 2 + YARD_PROP_CLEARANCE
  )
}

export const ISLAND_ZONES: Record<IslandTier, { name: string; summary: string }> = {
  1: { name: '기본 정원', summary: '집 앞 작은 정원과 기본 소품 구역' },
  2: { name: '확장 마당', summary: '좌측 텃밭·꽃밭과 우측 휴식 잔디 구역' },
  3: { name: '넓은 섬', summary: '남쪽 캠핑·바비큐·해변 데크와 북쪽 해안 광장' },
}

export function sanitizeIslandTier(raw: unknown): IslandTier {
  return raw === 2 || raw === 3 ? raw : DEFAULT_ISLAND_TIER
}

function boxCircleClear(
  x: number,
  z: number,
  hx: number,
  hz: number,
  cx: number,
  cz: number,
  minDist: number,
) {
  const dx = Math.max(0, Math.abs(x - cx) - hx)
  const dz = Math.max(0, Math.abs(z - cz) - hz)
  return Math.hypot(dx, dz) >= minDist
}

function pointDecorTier(cx: number, cz: number): IslandTier | null {
  if (!yardPoint(cx, cz)) return null
  if (Math.abs(cx) < 1.05) return null
  if (cz > 18.6 || cz < -2.6 || Math.abs(cx) > 13.8) return null
  if (Math.abs(cx) <= 9.2 && cz >= 5.8 && cz <= 15.8) return 1
  if (Math.abs(cx) > 9.2 && Math.abs(cx) <= 13.5 && cz >= 5.5 && cz <= 16.5) return 2
  if (cz > 15.8 && cz <= 18.6 && Math.abs(cx) <= 13.5) return 3
  if (cz >= -2.6 && cz < 5.8 && Math.abs(cx) >= 8.3 && Math.abs(cx) <= 13.5) return 3
  return null
}

/**
 * Returns the minimum islandTier required to decorate at (x, z) for a footprint of (w, d),
 * or null if any part of the footprint encroaches on walkways, entrance, pier, outings,
 * orchard trees, lighthouse, or off-island bounds.
 * NOTE: Movement (yardPoint) is intentionally independent and remains open at all tiers.
 */
export function yardDecorTierAt(x: number, z: number, w = 0, d = 0): IslandTier | null {
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(w) || !Number.isFinite(d)) return null
  const hx = Math.max(0, w / 2)
  const hz = Math.max(0, d / 2)
  // Full footprint cannot encroach on central walkway (|x| < 1.05)
  if (Math.abs(x) - hx < 1.05) return null
  // Protect outings (꽃길, 소풍 언덕, 선착장), orchard trees, and lighthouse using full AABB distance
  if (outings.some((p) => !boxCircleClear(x, z, hx, hz, p.x, p.z, 1.35))) return null
  if (orchard.some(([a, b]) => !boxCircleClear(x, z, hx, hz, a, b, 1.35))) return null
  if (!boxCircleClear(x, z, hx, hz, 2.45, 16.5, 1.35)) return null

  const samples: [number, number][] =
    hx > 0 || hz > 0
      ? [
          [x, z],
          [x - hx, z - hz],
          [x + hx, z - hz],
          [x - hx, z + hz],
          [x + hx, z + hz],
        ]
      : [[x, z]]
  let highest: IslandTier = 1
  for (const [cx, cz] of samples) {
    const t = pointDecorTier(cx, cz)
    if (!t) return null
    if (t > highest) highest = t
  }
  return highest
}

const VALID_PROP_ID = /^[^\x00-\x1f\s]{1,64}$/

export function validateYardProps(
  raw: unknown,
  options: {
    tier: IslandTier
    expectedOwner: YardPropOwner
    spots?: YardSpot[]
    mask?: number
  },
): YardPlacedProp[] {
  if (raw === undefined) return []
  if (!Array.isArray(raw)) throw Error('마당 배치 소품 목록을 확인해 주세요.')
  const cleanTier = sanitizeIslandTier(options.tier)
  const limit = YARD_PROP_LIMITS[cleanTier]
  if (raw.length > limit) throw Error(`현재 섬 단계에서는 마당 소품을 최대 ${limit}개까지 놓을 수 있어요.`)
  const seen = new Set<string>()
  const clean: YardPlacedProp[] = []
  const legacySpots = options.spots ?? initialYard
  const legacyMask = options.mask ?? 3
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry))
      throw Error('마당 소품 정보를 확인해 주세요.')
    const p = entry as Record<string, unknown>
    if (typeof p.id !== 'string' || !VALID_PROP_ID.test(p.id))
      throw Error('소품 고유 ID를 확인해 주세요.')
    if (seen.has(p.id)) throw Error('이미 배치된 소품이에요.')
    const catalog = yardCatalogItem(p.item)
    if (!catalog) throw Error('등록되지 않은 마당 소품이에요.')
    if (catalog.tier > cleanTier)
      throw Error(`${catalog.tier}단계 섬 확장 후 놓을 수 있는 소품이에요.`)
    if (p.owner !== options.expectedOwner) throw Error('소품 소유권을 확인해 주세요.')
    if (
      typeof p.x !== 'number' ||
      typeof p.z !== 'number' ||
      !Number.isFinite(p.x) ||
      !Number.isFinite(p.z) ||
      typeof p.turn !== 'number' ||
      !Number.isInteger(p.turn) ||
      p.turn < 0 ||
      p.turn > 3
    )
      throw Error('위치와 회전 방향을 확인해 주세요.')
    const x = Math.round(p.x * 100) / 100
    const z = Math.round(p.z * 100) / 100
    const [pw, pd] = yardPropSize(catalog.id, p.turn)
    const requiredTier = yardDecorTierAt(x, z, pw, pd)
    if (!requiredTier) throw Error('길과 나무를 피해 잔디 위에 놓아 주세요.')
    if (requiredTier > cleanTier)
      throw Error(`${requiredTier}단계 섬 확장 후 꾸밀 수 있는 구역이에요.`)
    if (
      clean.some((other) => {
        const [ow, od] = yardPropSize(other.item, other.turn)
        return boxesOverlap(x, z, pw, pd, other.x, other.z, ow, od)
      })
    )
      throw Error('다른 소품과 조금 더 거리를 두어 주세요.')
    if (
      legacySpots.some((s, i) => {
        if ((legacyMask & (1 << i)) === 0) return false
        const [sw, sd] = legacySpotSize(i, s.turn)
        return boxesOverlap(x, z, pw, pd, s.x, s.z, sw, sd)
      })
    )
      throw Error('기존 마당 소품과 조금 더 거리를 두어 주세요.')
    seen.add(p.id)
    clean.push({
      id: p.id,
      item: catalog.id,
      owner: options.expectedOwner,
      x,
      z,
      turn: p.turn,
    })
  }
  return clean
}

export function validateYardInventory(
  raw: unknown,
  options: { expectedOwner: YardPropOwner; placedIds?: ReadonlySet<string> },
): YardInventoryItem[] {
  if (raw === undefined) return []
  if (!Array.isArray(raw)) throw Error('마당 보관함 목록을 확인해 주세요.')
  if (raw.length > 60) throw Error('마당 보관함이 가득 찼어요.')
  const seen = new Set<string>()
  const clean: YardInventoryItem[] = []
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry))
      throw Error('보관 소품 정보를 확인해 주세요.')
    const p = entry as Record<string, unknown>
    if (typeof p.id !== 'string' || !VALID_PROP_ID.test(p.id))
      throw Error('소품 고유 ID를 확인해 주세요.')
    if (seen.has(p.id) || options.placedIds?.has(p.id))
      throw Error('이미 배치되었거나 중복된 소품이에요.')
    const catalog = yardCatalogItem(p.item)
    if (!catalog) throw Error('등록되지 않은 마당 소품이에요.')
    if (p.owner !== options.expectedOwner) throw Error('소품 소유권을 확인해 주세요.')
    seen.add(p.id)
    clean.push({ id: p.id, item: catalog.id, owner: options.expectedOwner })
  }
  return clean
}

export function publicYardProps(raw: unknown, tier: IslandTier, spots?: YardSpot[], mask?: number): PublicYardProp[] {
  if (raw === undefined) return []
  if (!Array.isArray(raw)) throw Error('마당 배치 소품 목록을 확인해 주세요.')
  const normalized = raw.map((entry) =>
    entry && typeof entry === 'object' && !Array.isArray(entry)
      ? { ...(entry as Record<string, unknown>), owner: 'personal' as const }
      : entry,
  )
  return validateYardProps(normalized, { tier, expectedOwner: 'personal', spots, mask }).map(
    ({ id, item, x, z, turn }) => ({ id, item, x, z, turn }),
  )
}

/**
 * Migration / safe-restore helper: partitions previously saved yardProps into
 * `active` (valid for the current server islandTier and cap) and `stowed`
 * (locked-zone or over-cap items safely reclaimed to storage instead of failing restore).
 */
export function partitionYardPropsForTier(
  props: readonly YardPlacedProp[] | undefined,
  tier: IslandTier,
  spots: YardSpot[] = initialYard,
  mask = 3,
): { active: YardPlacedProp[]; stowed: YardInventoryItem[] } {
  if (!Array.isArray(props) || !props.length) return { active: [], stowed: [] }
  const cleanTier = sanitizeIslandTier(tier)
  const limit = YARD_PROP_LIMITS[cleanTier]
  const active: YardPlacedProp[] = []
  const stowed: YardInventoryItem[] = []
  const seen = new Set<string>()
  for (const p of props) {
    if (!p || typeof p.id !== 'string' || seen.has(p.id)) continue
    const catalog = yardCatalogItem(p.item)
    if (!catalog) continue
    seen.add(p.id)
    const [pw, pd] = yardPropSize(catalog.id, p.turn)
    const req = yardDecorTierAt(p.x, p.z, pw, pd)
    const collidesActive = active.some((o) => {
      const [ow, od] = yardPropSize(o.item, o.turn)
      return boxesOverlap(p.x, p.z, pw, pd, o.x, o.z, ow, od)
    })
    const collidesLegacy = spots.some((s, i) => {
      if ((mask & (1 << i)) === 0) return false
      const [sw, sd] = legacySpotSize(i, s.turn)
      return boxesOverlap(p.x, p.z, pw, pd, s.x, s.z, sw, sd)
    })
    if (
      catalog.tier <= cleanTier &&
      req !== null &&
      req <= cleanTier &&
      active.length < limit &&
      !collidesActive &&
      !collidesLegacy
    ) {
      active.push(p)
    } else {
      stowed.push({ id: p.id, item: catalog.id, owner: p.owner })
    }
  }
  return { active, stowed }
}

export const initialYard: YardSpot[] = [
  { x: -2.15, z: 6.3, turn: 0 },
  { x: 1.69, z: 4.57, turn: 0 },
  { x: -3.3, z: 10.7, turn: 0 },
  { x: 3.6, z: 9.1, turn: 0 },
]
export function yardLayout(
  spots: YardSpot[] | undefined,
  mask: number,
  existingProps?: readonly { item?: string; x: number; z: number; turn?: number }[],
): YardSpot[] {
  if (!Array.isArray(spots) || spots.length !== 4) throw Error('마당 배치를 확인해 주세요.')
  const clean: YardSpot[] = []
  for (const [i, start] of initialYard.entries()) {
    const spot = spots[i]
    if (
      !spot ||
      !Number.isFinite(spot.x) ||
      !Number.isFinite(spot.z) ||
      !Number.isInteger(spot.turn) ||
      spot.turn < 0 ||
      spot.turn > 3
    )
      throw Error('위치와 회전 방향을 확인해 주세요.')
    const { x, z, turn } = spot
    if (
      (x !== start.x || z !== start.z) &&
      (z < 5.5 ||
        z > 18 ||
        Math.abs(x) > 13.5 ||
        !yardPoint(x, z) ||
        yardStop(x, z) >= 0 ||
        Math.abs(x) < 1 ||
        orchard.some(([a, b]) => Math.hypot(x - a, z - b) < 1.5))
    )
      throw Error('길과 나무를 피해 잔디 위에 놓아 주세요.')
    if (
      mask & (1 << i) &&
      clean.some(
        (p, j) => mask & (1 << j) && Math.hypot(x - p.x, z - p.z) < (i === 2 || j === 2 ? 1.65 : 1.05),
      )
    )
      throw Error('다른 소품과 조금 더 거리를 두어 주세요.')
    if (
      mask & (1 << i) &&
      existingProps?.some((p) => {
        const [sw, sd] = legacySpotSize(i, turn)
        const [pw, pd] = yardPropSize(p.item, p.turn ?? 0)
        return boxesOverlap(x, z, sw, sd, p.x, p.z, pw, pd)
      })
    )
      throw Error('다른 소품과 조금 더 거리를 두어 주세요.')
    clean.push({ x, z, turn })
  }
  return clean
}
