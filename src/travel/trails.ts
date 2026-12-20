import type { Point, Role } from '../pair.ts'
import type { Home } from '../home/home.ts'
export const sites = [
  {
    point: [-5.9, 1.05] as Point,
    need: 0,
    labels: ['야생화 채집', '강돌 찾기', '소라 줍기'],
    finds: ['압화 책갈피', '하트 모양 강돌', '진주빛 소라'],
  },
  {
    point: [-4.4, 4.25] as Point,
    need: 1,
    labels: ['나비 관찰', '종이배 띄우기', '유리 조각 찾기'],
    finds: ['호랑나비 스케치', '소원을 담은 배', '물빛 바다 유리'],
  },
  {
    point: [0, 7.65] as Point,
    need: 3,
    labels: ['반딧불이 관찰', '별자리 찾기', '등대에 소원 빌기'],
    finds: ['반딧불이의 불빛', '북극성 별지도', '등대의 황금빛 소원'],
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
    hint: '서쪽 끝, 빨간 찌가 떠 있는 나무 부두',
  },
  {
    point: [-8.6, 4.25] as Point,
    labels: ['분홍 조개터', '분홍 조개터', '분홍 조개터'],
    finds: ['펄조개', '말조개', '바지락'],
    hint: '부두에서 아래로 내려와 분홍빛을 찾아요',
  },
  {
    point: [-6.9, 5.97] as Point,
    labels: ['하얀 조개터', '하얀 조개터', '하얀 조개터'],
    finds: ['대칭이', '칼조개', '꼬막'],
    hint: '분홍 조개터에서 오른쪽 아래, 하얀 모래 위',
  },
  {
    point: [-2.22, 5.97] as Point,
    labels: ['금빛 조개터', '금빛 조개터', '금빛 조개터'],
    finds: ['참재첩', '재첩', '새조개'],
    hint: '광장 왼쪽 아래의 금빛 조개',
  },
  {
    point: [-4.1, 8.45] as Point,
    labels: ['꽃등 숲길', '반딧불 나루', '별모래 만'],
    finds: ['꽃잎 등불', '반딧불 유리병', '별모래 나침반'],
    hint: '금빛 조개터 아래로 이어지는 금빛 돌길 끝',
  },
]
export const allSites = [...sites, ...discoveries]
export function trailOpen(h: Home, stage: number) {
  return [3, 4, 5, 6].every((i) => !!h.marks?.[stage + '-' + i])
}
export const biteDelay = 2200,
  biteEnd = 9200
export function stamps(h: Home) {
  return Object.values(h.marks ?? {}).reduce((n, v) => n + (v === 3 ? 3 : 1), 0)
}
export function nearbySite(stage: number, i: number, p: Point) {
  const site = allSites[i]
  return (
    !!site &&
    !!site.labels[stage] &&
    Math.hypot(p[0] - site.point[0], p[1] - site.point[1]) <= (i >= fishing ? 1.36 : 1.45)
  )
}
export function collect(home: Home, stage: number, i: number, role: Role) {
  const site = allSites[i]
  if (i === secret && !trailOpen(home, stage)) throw Error('물고기와 조개 세 종류를 먼저 찾아 주세요.')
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
