import type { Point } from '../pair.ts'
export const halls = ['대형 수족관', '나비 온실', '식물원', '희귀 수조', '반딧불이 정원']
export const stages = [3, 6]
export const extensions = (count: number) => stages.filter((n) => count >= n).length
export const hallAt = (x: number) => (x < -3.5 ? 0 : x > 17.5 ? 4 : x > 10.5 ? 3 : x > 3.5 ? 2 : 1)
export function museumLimit([x, y]: Point, extra = 0): Point {
  return [Math.max(-9.6, Math.min(9.6 + 7 * extra, x)), Math.max(-0.25, Math.min(3.6, y))]
}
