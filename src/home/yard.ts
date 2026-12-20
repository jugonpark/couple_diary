// Coordinates shared by the host, the renderer and the walking grid.
export const outings = [
  { name: '꽃길', x: -6, z: 9, action: '정원으로' },
  { name: '소풍 언덕', x: 5.5, z: 10, action: '일기 쓰기' },
  { name: '선착장', x: 0, z: 19.5, action: '여행지 고르기' },
] as const
export const orchard = [
  [-7.5, 7],
  [-8, 10],
  [-6.75, 13],
  [7.75, 7],
  [8, 11],
  [6.5, 13.5],
  [-4, 15],
  [4.25, 15.25],
] as const
export function yardPoint(x: number, z: number) {
  if (z <= 3.25) return Math.abs(x) <= 5 && z >= -3.25
  if (z < 5.75) return Math.abs(x) <= 0.68
  if (z > 17.75) return Math.abs(x) <= 0.85 && z <= 20.5
  return (
    (x / 9) ** 2 + (z / 18) ** 2 <= 1 &&
    Math.hypot(x - 6.98, z - 9.32) > 0.62 &&
    !orchard.some(([a, b]) => Math.hypot(a - x, b - z) < 0.84) &&
    Math.hypot(x - 2.45, z - 16.5) > 1.1
  )
}
export function yardStop(x: number, z: number) {
  return outings.findIndex((p) => Math.hypot(p.x - x, p.z - z) < 1.35)
}

export type YardSpot = { x: number; z: number; turn: number }
export const initialYard: YardSpot[] = [
  { x: -2.15, z: 6.3, turn: 0 },
  { x: 1.69, z: 4.57, turn: 0 },
  { x: -3.3, z: 10.7, turn: 0 },
  { x: 3.6, z: 9.1, turn: 0 },
]
export function yardLayout(spots: YardSpot[] | undefined, mask: number): YardSpot[] {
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
      (z < 6 ||
        z > 15 ||
        Math.abs(x) > 6 ||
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
    clean.push({ x, z, turn })
  }
  return clean
}
