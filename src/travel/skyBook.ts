import { calendar, eventFor, periodOf } from './celestial.ts'
import { skies, type Discovery } from './starAtlas.ts'
export const charts = Object.values(skies).flat()
export function upcoming(today: string) {
  const event = calendar.find((e) => (e.end ?? e.day) >= today)
  if (event) return { event, days: Math.max(0, (Date.parse(event.day) - Date.parse(today)) / 86400000) }
}
export function medals(book: { event: string; day: string }[], stars: Discovery[]) {
  const events = book.flatMap((row) => eventFor(row.event) ?? [])
  const shared = charts.filter(
    (s) => new Set(stars.filter((d) => d.id === s.id).map((d) => d.role)).size === 2,
  )
  return [
    { name: '첫 별빛', hint: '함께 관측', count: events.length, goal: 1 },
    { name: '우주 여행자', hint: '현상 종류', count: new Set(events.map((e) => e.category)).size, goal: 3 },
    {
      name: '바로 그날',
      hint: '당일 관측',
      count: book.filter((r) => {
        const e = eventFor(r.event)
        return e && periodOf(e, r.day) === '오늘의 관측'
      }).length,
      goal: 1,
    },
    { name: '쌍둥이별', hint: '둘 다 발견한 별자리', count: shared.length, goal: 1 },
  ]
}
