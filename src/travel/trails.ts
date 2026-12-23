import type { Point, Role } from '../pair.ts'
import type { Home } from '../home/home.ts'
import { coastRadius } from './travelCoast.ts'
export const sites = [
  {
    point: [-5.9, 1.05] as Point,
    need: 0,
    labels: ['숲길 책갈피 찾기', '강돌 찾기', '소라 줍기'],
    finds: ['나뭇잎 책갈피', '하트 모양 강돌', '진주빛 소라'],
  },
  {
    point: [-4.4, 4.25] as Point,
    need: 1,
    labels: ['숲속 흔적 관찰', '종이배 띄우기', '유리 조각 찾기'],
    finds: ['숲속 관찰 수첩', '소원을 담은 배', '물빛 바다 유리'],
  },
  {
    point: [0, 7.65] as Point,
    need: 3,
    labels: ['숲 등불 관찰', '별자리 찾기', '등대에 소원 빌기'],
    finds: ['숲길 등불', '북극성 별지도', '등대의 황금빛 소원'],
  },
]
// Stable indices 0–2 belong to the original quest and living-room shelf.
export const fishing = 3,
  secret = 7
export const discoveries = [
  {
    point: [-9, 1.55] as Point,
    labels: ['연못 낚시', '한강 낚시', '갯바위 낚시'],
    finds: ['붕어', '쏘가리', '놀래기'],
    hint: '서쪽 끝, 빨간 찌가 떠 있는 나무 부두 낚시터',
  },
  {
    point: [-8.6, 4.25] as Point,
    labels: ['공원 솔방울', '강변 조약돌', '해변 분홍 조개'],
    finds: ['솔방울', '강변 조약돌', '분홍 조개'],
    hint: '산책길과 물가 근처를 걷다 보면 자연 소품이 랜덤하게 나타나요',
  },
  {
    point: [-6.9, 5.97] as Point,
    labels: ['공원 도토리', '강가 종이배', '해변 하얀 소라'],
    finds: ['도토리', '종이배', '하얀 소라'],
    hint: '공간 곳곳을 천천히 둘러보면 반짝이는 보물을 발견해요',
  },
  {
    point: [-2.22, 5.97] as Point,
    labels: ['산책길 쪽지', '소원 편지 병', '편지가 든 유리병'],
    finds: ['산책길 쪽지', '소원 편지 병', '편지가 든 유리병'],
    hint: '누군가 남겨 둔 쪽지나 편지가 든 유리병이 랜덤하게 놓여 있어요',
  },
  {
    point: [-4.1, 8.45] as Point,
    labels: ['꽃등 숲길', '반딧불 나루', '별모래 만'],
    finds: ['꽃잎 등불', '반딧불 유리병', '별모래 나침반'],
    hint: '낚시와 자연 채집을 마치면 숨겨진 산책길이 열려요',
  },
]
export const allSites = [...sites, ...discoveries]
const forageKinds = ['park', 'river', 'beach'] as const
// Three coastal arcs along the southern/eastern shoreline (away from the west fishing pier & north trees).
const forageArcs: readonly [number, number][] = [
  [1.92, 2.18],
  [0.95, 1.58],
  [-0.08, 0.19],
]
export const forageWindowMs = 30 * 60 * 1000
function forageHash(n: number) {
  let x = (n ^ 0x9e3779b9) >>> 0
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}
export function isShoreForage(siteIndex: number) {
  return siteIndex >= fishing + 1 && siteIndex <= fishing + 3
}
export function foragePoint(stage: number, slot: number, now = Date.now()): Point {
  const kind = forageKinds[stage] ?? 'beach'
  const bucket = Math.floor(now / forageWindowMs)
  const [minA, maxA] = forageArcs[slot] ?? forageArcs[0]
  const u1 = forageHash(bucket * 97 + stage * 31 + slot * 13 + 7)
  const u2 = forageHash(bucket * 131 + stage * 17 + slot * 29 + 3)
  // Inland discoveries follow the woodland trail or the bank, away from the perimeter trees.
  if (stage === 0) {
    if (slot === 0) return [-7.8 + 1.7 * u1, 2.8 + 0.9 * u2]
    if (slot === 1) return [1.6 + 1.8 * u1, 8.4 + 1.6 * u2]
    return [5.8 + 1.8 * u1, -0.4 + 1.6 * u2]
  }
  if (stage === 1) {
    if (slot === 0) return [-3.2 + 1.4 * u1, -4.3 + 0.5 * u2]
    if (slot === 1) return [0.6 + 2.2 * u1, -4.1 + 0.6 * u2]
    return [7 + 2.2 * u1, -3.9 + 0.7 * u2]
  }
  const angle = minA + u1 * (maxA - minA)
  const r = Math.max(2.2, coastRadius(kind, angle) - (1.02 + u2 * 0.48))
  return [+(Math.cos(angle) * r).toFixed(2), +(Math.sin(angle) * r).toFixed(2)]
}
export function sitePoint(stage: number, i: number, now = Date.now()): Point {
  if (stage === 2 && i === 2) return [6.2, -3.6]
  if (stage === 2 && i === fishing) return [-6.2, -3.6]
  if (isShoreForage(i)) return foragePoint(stage, i - (fishing + 1), now)
  return allSites[i]?.point ?? [0, 0]
}
export function trailOpen(h: Home, stage: number) {
  return [3, 4, 5, 6].every((i) => !!h.marks?.[stage + '-' + i])
}
export const biteDelay = 2200,
  biteEnd = 9200
export function stamps(h: Home) {
  return Object.values(h.marks ?? {}).reduce((n, v) => n + (v === 3 ? 3 : 1), 0)
}
export function nearbySite(stage: number, i: number, p: Point, now = Date.now()) {
  const site = allSites[i]
  if (!site || !site.labels[stage]) return false
  const limitDist = i >= fishing ? 1.42 : 1.45
  if (isShoreForage(i)) {
    const slot = i - (fishing + 1)
    const cur = foragePoint(stage, slot, now)
    const prev = foragePoint(stage, slot, now - forageWindowMs)
    return (
      Math.hypot(p[0] - cur[0], p[1] - cur[1]) <= limitDist ||
      Math.hypot(p[0] - prev[0], p[1] - prev[1]) <= limitDist ||
      Math.hypot(p[0] - site.point[0], p[1] - site.point[1]) <= 1.36
    )
  }
  return Math.hypot(p[0] - site.point[0], p[1] - site.point[1]) <= (i >= fishing ? 1.36 : 1.45)
}
export function collect(home: Home, stage: number, i: number, role: Role) {
  const site = allSites[i]
  if (i === secret && !trailOpen(home, stage)) throw Error('물고기와 이곳의 수집품 세 종류를 먼저 찾아 주세요.')
  if (
    !Number.isInteger(stage) ||
    !Number.isInteger(i) ||
    !site?.labels[stage] ||
    (i < fishing && stamps(home) < sites[i].need)
  )
    throw Error('먼저 다른 산책길에서 도장을 모아 주세요.')
  const key = stage + '-' + i
  const marks = (home.marks ??= {})
  const old = marks[key] ?? 0
  if (old & (1 << role)) throw Error('이미 이곳의 기념품을 모았어요.')
  marks[key] = old | (1 << role)
  return site.finds[stage] + (old ? ' · 둘이 완성한 한 쌍 ♥' : '')
}

export const journeys = [
  { name: '숲의 작은 불빛', title: '반딧불이 친구' },
  { name: '한강에 띄운 소원', title: '별자리 길잡이' },
  { name: '등대지기의 보물', title: '파도 수집가' },
]

// Derive completion from the same marks the server verifies. Each role earns its own title.
export function journey(home: Home, stage: number, role: Role = 0) {
  const done = sites.map((_, i) => Boolean((home.marks?.[stage + '-' + i] ?? 0) & (1 << role)))
  const total = stamps(home)
  const next = done.findIndex((value) => !value)
  const complete = next < 0
  const locked = !complete && total < sites[next].need
  return {
    ...journeys[stage],
    done,
    complete,
    locked,
    progress: done.filter(Boolean).length,
    objective: complete
      ? journeys[stage].title + ' 획득'
      : locked
        ? '다른 여행지에서 도장 ' + (sites[next].need - total) + '개 모으기'
        : sites[next].labels[stage],
  }
}
