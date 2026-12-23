// Screen-aligned polar coordinates shared by the beach surf, terrain and shore details.
export type Coast = 'park' | 'river' | 'beach' | 'beacon'
export const beaconWalkRadius = 7.25
export const bridgeV = -9.25
export const pylons = [-3, 3] as const
export function coastRadius(kind: Coast, a: number) {
  const { cos, sin } = Math
  if (kind === 'beacon') return beaconWalkRadius + 0.92 + 0.12 * cos(4 * a) + 0.08 * sin(7 * a)
  const u = cos(a),
    v = sin(a)
  // A woodland clearing, a broad embankment and a crescent dune share only the pier approach.
  if (kind === 'park') {
    const radius = Math.hypot(u / (u < 0 ? 11.6 : 13.4), v / (v < 0 ? 9 : 14.2)) ** -1
    return radius + 0.68 * sin(3 * a) - 0.38 * sin(5 * a)
  }
  if (kind === 'river') {
    const w = u < 0 ? 11.6 : 14.6
    // Keep characters strictly south of the Han River embankment railing (vRail ~ -5.35).
    return ((u / w) ** 4 + (v / (v < 0 ? 5.35 : 13.4)) ** 4) ** -0.25 + 0.24 * sin(5 * a)
  }
  // Busan beach: stay strictly on the sandy beach — north of the coastal road (v < 9.95) and south of the ocean surf (v > -5.35).
  const w = 11.4
  return ((u / w) ** 4 + (v / (v < 0 ? 5.35 : 9.95)) ** 4) ** -0.25
}
