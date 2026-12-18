import type { Profile } from './pair.ts'
import type { Moment } from './moments.ts'

export const hearts = {
  기쁨: '🥳',
  좋음: '😊',
  보통: '🙂',
  설렘: '🥰',
  걱정: '😟',
  슬픔: '😢',
  화남: '😠',
  피곤: '🥱',
  지침: '😮‍💨',
}
export type HeartMood = keyof typeof hearts
export function isHeart(value: unknown): value is HeartMood {
  return typeof value === 'string' && Object.hasOwn(hearts, value)
}
export const stickers = ['💗', '🫂', '👏', '☕'] as const
export const replyLimit = 120

// A quick response from each character, followed by an optional invitation.
const responses: Record<HeartMood, [string, string, string, string, Moment, string]> = {
  기쁨: [
    '내 앞발이 절로 박수를 치네!',
    '네 웃음이 내게도 옮았어.',
    '나도 같이 폴짝 뛸래!',
    '기뻐서 골골 소리가 나.',
    'dance',
    '같이 춤추며 축하할까?',
  ],
  좋음: [
    '오늘은 꿀보다 달콤한 날이네.',
    '이 기분을 사진처럼 간직하고 싶어.',
    '귀가 쫑긋 서는 소식이야!',
    '네 옆이 제일 포근해.',
    'walk',
    '기분 좋게 한 바퀴 걸을까?',
  ],
  보통: [
    '평범한 날도 너랑 있으면 좋아.',
    '별일 없는 하루도 소중해.',
    '오늘은 한 걸음씩 갈래.',
    '우리 잠시 느긋하게 있자.',
    'hold',
    '우리 손잡고 쉬어 갈까?',
  ],
  설렘: [
    '내 심장도 콩콩 뛰어!',
    '나까지 두근거려.',
    '설레서 귀가 자꾸 움직여!',
    '내 꼬리도 슬쩍 흔들리네.',
    'talk',
    '어떤 순간이 제일 설렜어?',
  ],
  걱정: [
    '내 앞발에 걱정 하나 맡겨 봐.',
    '천천히 하나씩 풀어 보자.',
    '내 긴 귀로 다 들어 줄게.',
    '곁에서 조용히 기다릴게.',
    'hold',
    '손 꼭 잡아 줄까?',
  ],
  슬픔: [
    '내 어깨에 기대도 돼.',
    '말하고 싶을 때까지 곁에 있을게.',
    '내가 손수건 가져왔어.',
    '네 무릎 옆을 지켜 줄게.',
    'hug',
    '잠시 안아 줄까?',
  ],
  화남: [
    '따뜻한 차 한 잔 준비할게.',
    '많이 속상했겠다.',
    '내가 옆에서 같이 숨 고를게.',
    '진정될 때까지 천천히 쉬자.',
    'walk',
    '바람 좀 쐬러 갈까?',
  ],
  피곤: [
    '내가 담요 담당할게!',
    '옆에 조용히 앉아 있어도 될까?',
    '오늘은 귀도 접고 푹 쉬자.',
    '오늘은 같이 웅크리고 쉬자.',
    'sleep',
    '잠깐 눈 붙일까?',
  ],
  지침: [
    '오늘 짐은 내가 들어 줄게.',
    '여기까지 온 것만으로도 충분해.',
    '오늘은 더 뛰지 않아도 돼.',
    '조용히 네 옆을 데워 줄게.',
    'hug',
    '잠깐 기대어 쉴래?',
  ],
}
export function reflection(mood: HeartMood, profile: Profile) {
  const [bear, raccoon, rabbit, cat, action, idea] = responses[mood]
  const voice = { bear, raccoon, rabbit, cat }[profile.species]
  const gentle = ['슬픔', '걱정', '화남', '피곤', '지침'].includes(mood)
  const intro = {
    능청스러운: gentle ? '오늘은 내가 네 편이야. ' : '역시 우리 잘 통한다! ',
    다정한: '들려줘서 고마워. ',
    활발한: gentle ? '나 여기 있어. ' : '와! ',
    차분한: '',
  }[profile.personality]
  return { topic: '오늘의 마음', line: intro + voice, action, idea }
}
