import type { Role } from './pair.ts'
export const prompts = [
  '오늘 너에게 들려주고 싶은 가장 작은 행복은?',
  '둘만의 휴일이 생기면 아침에 제일 먼저 뭘 할까?',
  '요즘 내 마음을 닮은 노래는 뭐야?',
  '처음 만났을 때 기억에 남은 내 모습은?',
  '우리 집 창가에 함께 키우고 싶은 건 뭐야?',
  '다음 산책길에 꼭 챙겨 가고 싶은 간식은?',
  '오늘 하루 중 같이 보냈으면 좋았을 순간은?',
  '우리 둘의 여행에 제목을 붙인다면?',
  '요즘 서로에게 자주 해 주고 싶은 말은?',
  '딱 한 번 다시 갈 수 있다면 어느 데이트로 돌아갈래?',
  '둘이서 새로 만들어 보고 싶은 요리는?',
  '나도 모르게 웃게 되는 상대의 습관은?',
  '같이 찍은 사진 중 가장 아끼는 한 장은?',
  '잠들기 전에 듣고 싶은 한마디는?',
  '이번 주에 함께 도전해 보고 싶은 작은 일은?',
  '우리 둘만 아는 말 중 가장 좋아하는 말은?',
  '오늘 고마웠던 순간을 하나 꼽는다면?',
  '지금 손잡고 떠난다면 어디에 가고 싶어?',
  '같이 듣고 싶은 풍경 소리는 뭐야?',
  '서로에게 꽃을 한 송이 선물한다면 어떤 꽃일까?',
  '한 달 뒤의 우리에게 보내고 싶은 문장은?',
]
export function promptFor(day: string) {
  return prompts[Math.floor(Date.parse(day + 'T00:00:00Z') / 86400000) % prompts.length]
}
export const answerLimit = 240
export type Question = {
  day: string
  prompt: string
  mine: string
  partnerReady: boolean
  partner: string | null
  memory: string | null
}
export type Daily = {
  today: Question
  yesterday: Question | null
  water: boolean
  photo: boolean
}
export function progress(d: Daily) {
  return Number(!!d.today.memory) + Number(d.water) + Number(d.photo)
}
export function isDailyRecord(id: string) {
  return id.startsWith('daily-')
}
export type DailyRow = { role: Role; answer: string; prompt: string; memory: string | null }
export function questionView(day: string, rows: DailyRow[], role: Role): Question {
  const mine = rows.find((r) => r.role === role)
  const other = rows.find((r) => r.role !== role)
  return {
    day,
    prompt: rows[0]?.prompt ?? promptFor(day),
    mine: mine?.answer ?? '',
    partnerReady: !!other,
    partner: mine && other ? other.answer : null,
    memory: mine?.memory ?? null,
  }
}
