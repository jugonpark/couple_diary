import type { Entry, Profile } from './pair.ts'
import {isHeart,reflection} from './reflections.ts'
import { mailPrefix } from './garden/gardenVisit.ts'
import type { Moment } from './moments.ts'
import type { Growth } from './growth.ts'

type Thought = { line: string; action: Moment; idea: string; topic: string }
export function thought(e: Entry, profile: Profile): Thought {
  if (isHeart(e.mood)) return reflection(e.mood, profile)
  const letter = e.text.startsWith(mailPrefix)
  const text = letter ? e.text.slice(e.text.indexOf('\n') + 1) : e.text
  const playful = ['능청스러운', '활발한'].includes(profile.personality)
  const say = (topic: string, line: string, action: Moment, idea: string): Thought => ({
    topic,
    line,
    action,
    idea,
  })
  if (
    /힘들|힘든|지쳤|지친|피곤|속상|울었|슬프|슬펐|외로|외롭|아프|아팠|우울|불안|걱정|긴장|실패|못했|스트레스|괴롭|안 좋|힘겨/.test(
      text,
    )
  )
    return say('위로', '애써 웃지 않아도 돼. 내가 옆에 있을게.', 'hug', '잠깐 안아 줄까?')
  if (/미안|다퉜|싸웠|서운/.test(text))
    return say('다정한 대화', '말을 꺼내기 어려웠을 텐데, 천천히 들을게.', 'talk', '우리 마주 보고 얘기할까?')
  if (/고마|감사|고맙/.test(text))
    return say(
      '고마움',
      playful ? '고마운 건 나도 마찬가지야!' : '그 마음, 두 손으로 꼭 받아 둘게.',
      'hold',
      '손잡고 조금만 더 같이 있자.',
    )
  if (/사랑|보고 싶|보고싶|좋아해|설레|설렜/.test(text))
    return say(
      '애정',
      playful ? '이렇게 설레게 해도 되는 거야?' : '이 말은 몇 번이고 다시 읽고 싶어.',
      'hug',
      '우리 꼭 안아 볼까?',
    )
  if (/축하|성공|합격|해냈|신나|기뻐|기뻤|행복|생일|완료|최고/.test(text))
    return say(
      '축하',
      playful ? '신난다! 내가 축하 춤 담당할래!' : '이 기쁜 순간을 오래오래 간직하자.',
      'dance',
      '우리 축하 춤 한 번 출까?',
    )
  if (/분수 앞/.test(text))
    return say(
      '분수 앞 사진',
      '분수 옆에서 하트 만든 우리, 참 잘 어울려.',
      'hold',
      '그 사진처럼 나란히 손잡을까?',
    )
  if (/정원 찻상/.test(text))
    return say(
      '정원 찻상',
      '그날 마신 차처럼 그때 나눈 얘기도 따뜻했어.',
      'talk',
      '오늘은 어떤 이야기를 들려줄래?',
    )
  if (/꽃다발|함께 키운 꽃|희귀 꽃|기념일 나무/.test(text))
    return say('우리 정원', '우리 둘이 꽃과 나무를 돌보던 시간이 좋아.', 'walk', '꽃 보러 같이 걸을래?')
  if (e.kind === '사진')
    return say(
      '함께 찍은 사진',
      '이 사진을 보니 그날로 돌아간 기분이야.',
      'talk',
      '사진 속 그날 얘기 좀 할까?',
    )
  if (/비가|비 오는|비오|눈이 내|추워|추웠/.test(text))
    return say('날씨', '이런 날은 서로의 온기가 더 반갑더라.', 'hold', '내 손 잡을래?')
  if (/여행|바다|산책|소풍|공원|피크닉/.test(text))
    return say('나들이', '그 길을 너랑 다시 걷고 싶어.', 'walk', '우리 또 산책 갈까?')
  if (/커피|맛있|먹었|저녁|아침|카페|차 한/.test(text))
    return say('맛있는 시간', '같이 먹고 싶은 게 하나 더 생겼어.', 'talk', '다음에 뭐 먹을지 정해 볼까?')
  return letter
    ? say('편지', '한 글자씩 천천히 읽었어. 편지 고마워.', 'talk', '우리 마주 보고 얘기할까?')
    : say(
        '일기',
        playful ? '오늘도 네 이야기 하나 챙겼다!' : '네 하루를 들려줘서 고마워.',
        'talk',
        '조금 더 들려줄래?',
      )
}
const outings: Thought[] = [
  { action: 'walk', topic: '산책', line: '', idea: '우리 둘이 천천히 한 바퀴 돌까?' },
  { action: 'dance', topic: '춤', line: '', idea: '내가 박자 맞출게. 같이 춤출래?' },
  { action: 'hold', topic: '손잡기', line: '', idea: '오늘은 손 꼭 잡고 쉬어 갈까?' },
  { action: 'talk', topic: '대화', line: '', idea: '잠깐 마주 보고 수다 떨까?' },
]
// An emotional message takes precedence over a matching hobby.
export function invitation(
  entry: Entry | undefined,
  profile: Profile,
  g: Growth,
  turn: number,
  stage: number,
): Thought {
  if (entry) {
    const reply = thought(entry, profile)
    if (
      !['일기', '나들이', '맛있는 시간', '우리 정원', '함께 찍은 사진', '정원 찻상', '분수 앞 사진'].includes(
        reply.topic,
      ) ||
      !(g.taste.match.test(entry.text) || (profile.species === 'cat' && entry.kind === '사진'))
    )
      return reply
    return { ...reply, line: g.voice, idea: g.idea, action: g.action }
  }
  return turn % 4 < 2
    ? { topic: '데이트', line: g.recall, idea: g.idea, action: g.action }
    : outings[(stage + turn) % outings.length]
}
export function suggest(entries: Entry[], day: string, profile: Profile, turn: number, stage: number) {
  const pool = entries.filter((e) => e.kind !== '약속' && e.day <= day && e.text.trim())
  const memory =
    pool.length === 1
      ? turn % 2 === 0
        ? pool[0]
        : undefined
      : pool.length && turn % 3 !== 2
        ? pool[(turn - Math.floor(turn / 3)) % pool.length]
        : undefined
  return { memory, ...(memory ? thought(memory, profile) : outings[(stage + turn) % outings.length]) }
}
