import { sites } from '../travel/trails.ts'
import type { Entry } from '../pair.ts'

export const finds = Array.from({ length: 9 }, (_, i) => {
  const stage = Math.floor(i / 3),
    site = i % 3
  return { id: stage + '-' + site, name: sites[site].finds[stage] }
})
export const shelfX = [-2.43, -1.75, -1.25, -0.75, -0.25, 0.25, 0.75, 1.25, 1.75, 2.43]
export type Display = {
  revision: number
  frames: (string | null)[]
  shelf: (string | null)[]
  stored: string[]
}
export type DisplayChange = {
  type: 'display'
  section: 'frames' | 'shelf'
  slot: number
  item: string | null
  revision: number
}

export function collection(marks: Record<string, number> = {}, bottle = false) {
  return [...finds.filter((f) => marks[f.id]).map((f) => f.id), ...(bottle ? ['bottle'] : [])]
}
export function displayFor(old: Display | undefined, owned: string[]): Display {
  const shelf = Array.from({ length: shelfX.length }, (_, i) => {
    const id = old?.shelf?.[i]
    return id && owned.includes(id) ? id : null
  })
  const stored = owned.filter((id) => old?.stored?.includes(id))
  for (const id of owned) {
    if (stored.includes(id) || shelf.includes(id)) continue
    const preferred = id === 'bottle' ? 9 : finds.findIndex((f) => f.id === id)
    shelf[shelf[preferred] === null ? preferred : shelf.indexOf(null)] = id
  }
  return {
    revision: old?.revision ?? 0,
    frames: [old?.frames?.[0] ?? null, old?.frames?.[1] ?? null],
    shelf,
    stored,
  }
}
export function setDisplay(
  old: Display | undefined,
  change: DisplayChange,
  owned: string[],
  photoAllowed: (id: string) => boolean,
) {
  const next = displayFor(old, owned)
  const { item, slot, section } = change
  if (change.revision !== next.revision) throw Error('짝꿍이 먼저 바꿨어요. 새 배치를 확인해 주세요.')
  if (section !== 'frames' && section !== 'shelf') throw Error('전시할 곳을 확인해 주세요.')
  const row = next[section]
  if (!Number.isInteger(slot) || slot < 0 || slot >= row.length) throw Error('자리를 다시 골라 주세요.')
  if (
    item !== null &&
    (typeof item !== 'string' ||
      !item ||
      item.length > 160 ||
      !(section === 'frames' ? photoAllowed(item) : owned.includes(item)))
  )
    throw Error('이 집에 전시할 수 없는 추억이에요.')
  const prev = row[slot]
  const from = item === null ? -1 : row.indexOf(item)
  if (from >= 0) row[from] = prev
  row[slot] = item
  if (section === 'shelf') next.stored = owned.filter((id) => !row.includes(id))
  next.revision++
  return next
}
export type Recall = { key: string; x: number; line: string }
const memories = [
  '그날 꽃잎을 책 사이에 살짝 끼워 뒀지.',
  '공원에서 나비 따라 걷던 날 기억나?',
  '그날 반딧불이, 별처럼 빛났지.',
  '한강에서 찾은 돌이 꼭 하트 같았지!',
  '우리 종이배는 어디까지 갔을까?',
  '한강에서 같이 찾은 별, 또 보러 갈까?',
  '그날 주운 소라에서 파도 소리가 날까?',
  '바닷가에서 찾은 유리 조각, 예뻤지.',
  '등대 앞에서 어떤 소원 빌었어?',
]
export function recollections(
  frames: (Entry | undefined)[],
  shelf: (string | null)[],
  bottle?: string | null,
): Recall[] {
  const result: Recall[] = []
  frames.forEach((photo, i) => {
    if (!photo?.image) return
    const place = ['집 앞 공원', '한강', '바닷가', '정원', '거울', '벤치'].find((n) => photo.text.includes(n))
    const when = photo.day.split(/[.-]/)
    const day = when.length === 3 ? Number(when[1]) + '월 ' + Number(when[2]) + '일' : '그날'
    result.push({
      key: 'photo-' + photo.id,
      x: i ? 3.48 : -3.48,
      line: day + ', ' + (place ? place + ' 사진 기억나?' : '이 사진 찍던 날 기억나?'),
    })
  })
  shelf.forEach((id, i) => {
    if (!id) return
    const line =
      id === 'bottle'
        ? bottle && '우리 ' + bottle + ', 바다 냄새 날 것 같아.'
        : memories[finds.findIndex((f) => f.id === id)]
    if (line) result.push({ key: id, x: shelfX[i], line })
  })
  return result
}
