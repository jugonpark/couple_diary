export const quests = [
  { key: 'daily:question', title: '서로의 답을 열어 봐요', action: '질문에 답하기' },
  { key: 'daily:water', title: '둘이 한 송이를 피워요', action: '정원으로' },
  { key: 'daily:photo', title: '오늘의 둘을 사진에 담아요', action: '함께 산책' },
]
export const prizes = { attendance: 5, quest: 15, week: 40 }
export const weeklyGoal = 5
export type Claim = keyof typeof prizes
export type Beacon = { event?: string; x: number; z: number; deck: boolean }
export const passportPrizes = [25, 80] as const
export type JourneyRewards = {
  wish?: { round: number; mine?: string; ready: boolean; memory?: string }
  collection?: {event:string; day:string}[]
  projection?: string
  discoveries?: import('./travel/starAtlas.ts').Discovery[]
  meteor?: number
  stamps: number
  redeemed: number
  companion?: Beacon
  day: string
  start: string
  count: number
  done: boolean
  claimed: Record<Claim, boolean>
  ribbons: [boolean, boolean]
  lights: number
}
export function calendar(day: string) {
  const stamp = Date.parse(day + 'T00:00:00Z')
  const offset = (new Date(stamp).getUTCDay() + 6) % 7
  const start = new Date(stamp - offset * 86400000).toISOString().slice(0, 10)
  return { start, quest: quests[Math.floor(stamp / 86400000) % quests.length] }
}
export const unlocked = (total: number, level: number) => total >= (level - 1) * 3
