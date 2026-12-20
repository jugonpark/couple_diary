// Screen-aligned polar coordinates shared by the beach surf, terrain and shore details.
export type Coast = 'park' | 'river' | 'beach' | 'beacon'
export const beaconWalkRadius = 7.25
export const bridgeV = -9.25
export const pylons = [-3, 3] as const
export function coastRadius(kind: Coast, a: number) {
  const { cos, sin } = Math
  if (kind === 'beacon') return beaconWalkRadius + 0.92 + 0.12 * cos(4 * a) + 0.08 * sin(7 * a)
  const rear = kind === 'river' ? 7.05 : kind === 'beach' ? 7.46 : 7.82
  const width = kind === 'park' ? 11.75 : kind === 'river' ? 11.9 : 12
  const depth = (12.8 + rear) / 2,
    center = depth - rear
  // Ray intersection with an ellipse whose centre lies just forward of the picnic area.
  const b = center * sin(a),
    k = ((depth * cos(a)) / width) ** 2 + sin(a) ** 2
  const r = (b + Math.sqrt(b * b + k * (depth * depth - center * center))) / k
  const phase = kind === 'river' ? 1.1 : kind === 'beach' ? 2.3 : 0
  return r + 0.135 * sin(3 * a + phase) + 0.09 * cos(5 * a - phase) + 0.045 * sin(9 * a)
}
