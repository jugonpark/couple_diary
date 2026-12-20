import type { Entry, Profile, Profiles, Point } from './pair.ts'
import type { Moment } from './moments.ts'
import type { GardenLife } from './garden/gardenLife.ts'
import type { Period } from './day.ts'

export const moods = {
  bright: {
    label: '신이 나요',
    pose: 'laugh',
    action: 'dance',
    line: '이 기분 그대로 한 바퀴 돌자!',
    color: '#a34a24',
  },
  fond: {
    label: '설레요',
    pose: 'heart',
    action: 'hold',
    line: '오늘은 조금 더 가까이 있고 싶어.',
    color: '#ac375a',
  },
  gentle: {
    label: '토닥이고 싶어요',
    pose: 'heart',
    action: 'hug',
    line: '말없이 옆에 있어 줄게.',
    color: '#785197',
  },
  sleepy: {
    label: '졸려요',
    pose: 'stretch',
    action: 'sleep',
    line: '하암, 잠깐 눈 붙일까?',
    color: '#6354a2',
  },
  peaceful: {
    label: '편안해요',
    pose: 'wave',
    action: 'talk',
    line: '지금 이대로도 좋아.',
    color: '#386a58',
  },
} satisfies Record<string, { label: string; pose: string; action: Moment; line: string; color: string }>
export type Mood = keyof typeof moods
export type Feeling = { mood: Mood; reason: string }
export const favoriteStage = { bear: 2, rabbit: 1, cat: 0, raccoon: -1 }
export function feeling(
  p: Profile,
  stage: number,
  period: Period,
  topic: string,
  anniversary: boolean,
  care?: string,
): Feeling {
  if (care)
    return care === 'pet'
      ? { mood: 'fond', reason: '방금 쓰다듬어 줬어요' }
      : { mood: 'bright', reason: care === 'snack' ? '맛있는 간식을 먹었어요' : '반갑게 인사했어요' }
  if (topic === '위로' || topic === '다정한 대화')
    return { mood: 'gentle', reason: '오늘의 글에 마음이 쓰여요' }
  if (anniversary) return { mood: 'fond', reason: '오늘은 우리의 기념일이에요' }
  if (topic === '축하') return { mood: 'bright', reason: '오늘의 기쁜 소식을 읽었어요' }
  if (topic === '고마움' || topic === '애정') return { mood: 'fond', reason: '따뜻한 마음을 전해 받았어요' }
  if (favoriteStage[p.species] === stage) return { mood: 'bright', reason: '좋아하는 장소에 왔어요' }
  if (period === 'night') return { mood: 'sleepy', reason: '밤이 깊어졌어요' }
  if (p.personality === '활발한') return { mood: 'bright', reason: '뛰어놀고 싶은 날이에요' }
  return { mood: 'peaceful', reason: '느긋하게 함께 쉬고 있어요' }
}
export function destinationFor(p: Profile, stage: number, side: number): Point | null {
  if (favoriteStage[p.species] !== stage || stage < 0) return null
  const x = side === 0 ? -1 : 1
  return stage === 0 ? [x * 1.36, -0.18] : stage === 1 ? [x * 1.54, 1.24] : [x * 1.02, 1.62]
}
export const tokens = ['벚꽃 책갈피', '노을빛 조개 목걸이', '별빛 유리병', '꽃잎을 담은 편지']
export function surprise(tree: GardenLife['tree'], day: string, profiles: Profiles) {
  if (!tree || tree.date > day || tree.date.slice(5) !== day.slice(5)) return null
  const years = Number(day.slice(0, 4)) - Number(tree.date.slice(0, 4))
  const title = years ? years + '주년' : '우리의 첫날'
  const token = tokens[years % tokens.length]
  const line = [
    '우리 이야기가 시작된 날에 이 꽃잎을 꽂아 둘게.',
    '파도 소리가 들리면 오늘을 기억해 줘.',
    '우리 둘이 웃던 순간을 별처럼 모았어.',
    '계절이 돌아올 때마다 네게 편지를 쓸게.',
  ][years % tokens.length]
  const entry: Entry = {
    id: 'anniversary-' + day,
    kind: '일기',
    author: 0,
    day: day.replaceAll('-', '.'),
    time: '',
    text:
      '🎁 ' +
      title +
      ' · ' +
      token +
      '\n' +
      profiles.map((p) => p.nickname).join(' & ') +
      ' · ' +
      tree.name +
      '\n' +
      line,
  }
  return { entry, title, token, line, years }
}
export type Surprise = NonNullable<ReturnType<typeof surprise>>
