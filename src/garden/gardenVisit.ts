import type { Placement } from '../shop/gardenShop.ts'
import { gardenLimit } from './garden.ts'
import type { Point, Role, Profiles, Entry } from '../pair.ts'
import { gardenDay } from './gardenLife.ts'

export type Visit = { piece: Placement; from: Role; at: number; active: boolean }
export const interactive = (p: Placement) => ['table', 'fountain', 'mailbox'].includes(p.item)
export function visitSpots(p: Placement, layout: Placement[]): [Point, Point] {
  const options: Point[] = []
  for (let i = 0; i < 32; i++)
    for (const d of [0.85, 1.15, 1.52, 1.9]) {
      const a = (i * Math.PI) / 16
      const q = gardenLimit([p.u + d * Math.cos(a), p.v + d * Math.sin(a)])
      const distance = Math.hypot(q[0] - p.u, q[1] - p.v)
      if (distance >= 0.74 && distance <= 2.35) options.push(q)
    }
  const pick = (side: number, other?: Point) => {
    const score = ([x, y]: Point) =>
      Math.hypot(x - p.u - side * 0.87, y - p.v - (p.item === 'fountain' ? 0.62 : -0.17)) +
      (layout.some((o) => o.id !== p.id && Math.hypot(o.u - x, o.v - y) < 0.65) ? 1.2 : 0) +
      (other && Math.abs(x - other[0]) < 0.98 ? 4 : 0) +
      (Math.abs(x - p.u) < 0.5 ? 1 : 0)
    return options.sort((a, b) => score(a) - score(b))[0]
  }
  const first = pick(-1)
  const second = pick(1, first)
  return first[0] < second[0] ? [first, second] : [second, first]
}
export function atSpot(a: Point, b: Point) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.12
}
export const mailPrefix = '💌 정원 우체통'
export function visitEntry(
  p: Placement,
  role: Role,
  profiles: Profiles,
  now: number,
  note = '',
  image?: string,
): Entry {
  const names = profiles.map((f) => f.nickname)
  const text =
    p.item === 'mailbox'
      ? mailPrefix + ' · ' + names[role] + ' → ' + names[1 - role] + '\n' + note.trim()
      : names.join(' ♥ ') +
        (p.item === 'table'
          ? '\n🍵 정원 찻상에서 함께 따뜻한 차를 마셨어요.'
          : '\n📷 둘만의 정원 분수 앞에서 기념사진을 찍었어요.')
  return {
    id: '',
    day: gardenDay(now).replaceAll('-', '.'),
    author: role,
    time: '',
    kind: image ? '사진' : '일기',
    text,
    ...(image ? { image } : {}),
  }
}
