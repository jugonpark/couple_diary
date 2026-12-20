// Recurring in-game windows around typical activity, not year-specific peak predictions.
// https://www.amsmeteors.org/ams-programs/visual-observing/
const showers: [number, number, string][] = [
  [103, 104, '사분의자리'],
  [421, 423, '거문고자리'],
  [502, 510, '물병자리 에타'],
  [726, 730, '물병자리 델타'],
  [805, 819, '페르세우스자리'],
  [1018, 1026, '오리온자리'],
  [1117, 1119, '사자자리'],
  [1210, 1216, '쌍둥이자리'],
  [1221, 1223, '작은곰자리'],
]
const phases = ['삭', '초승달', '상현달', '차오르는 달', '보름달', '기우는 달', '하현달', '그믐달']
export function skyEvents(day: string) {
  // Mean synodic month, sampled at 21:00 KST. Epoch 2000-01-06 18:14 UTC.
  const cycles = (Date.parse(day + 'T12:00Z') - Date.parse('2000-01-06T18:14Z')) / (86400000 * 29.53059)
  const phase = cycles - Math.floor(cycles)
  const name = phases[Math.round(phase * 8) % 8]
  const date = Number(day.slice(5).replace('-', ''))
  const current = showers.find(([from, to]) => from <= date && date <= to)
  const [start, , next] = showers.find(([from]) => from > date) ?? showers[0]
  const shower = current ? current[2] + ' 유성우' : null
  const special =
    shower ??
    (Math.abs(phase - 0.5) < 0.033 ? '보름달의 밤' : Math.min(phase, 1 - phase) < 0.033 ? '달 없는 밤' : null)
  return {
    phase,
    name,
    shower,
    special,
    upcoming: Math.floor(start / 100) + '월 ' + (start % 100) + '일경 · ' + next + ' 유성우',
  }
}
// Path of the illuminated lunar disk in a 100 x 100 SVG.
export function moonPath(phase: number) {
  const waxing = phase < 0.5
  const cosine = Math.cos(phase * 2 * Math.PI)
  const r = Math.abs(cosine) * 49
  return (
    'M50 1 A49 49 0 0 ' +
    Number(waxing) +
    ' 50 99 A' +
    r +
    ' 49 0 0 ' +
    Number(waxing !== cosine > 0) +
    ' 50 1Z'
  )
}
