import { recipeById, type TableDishMemory } from './cooking/campDinner.ts'
import type { Entry, Profile, Species } from './pair.ts'
import type { Moment } from './moments.ts'
import { mailPrefix } from './garden/gardenVisit.ts'

type Taste = {
  recipe: string
  food: string
  place: string
  hobby: string
  match: RegExp
  actions: Moment[]
  lines: string[]
}
export const tastes: Record<Species, Taste> = {
  bear: {
    recipe: 'surf-and-turf-skewer',
    food: '소고기 꼬치',
    place: '바닷가 캠핑장',
    hobby: '모닥불 옆 낮잠',
    match: /캠핑|모닥불|바닷가|꼬치|낮잠/,
    actions: ['talk', 'sleep', 'hug', 'kiss'],
    lines: [
      '바다 보면서 꼬치 먹을까?',
      '네 옆이 제일 포근해. 한숨 잘까?',
      '모닥불보다 따뜻한 포옹, 어때?',
      '오늘은 내가 먼저 뽀뽀해도 돼?',
    ],
  },
  raccoon: {
    recipe: 'gambas',
    food: '감바스',
    place: '둘만의 정원',
    hobby: '꽃 편지 쓰기',
    match: /감바스|정원|꽃|편지|우체통/,
    actions: ['walk', 'gift', 'hold', 'hug'],
    lines: [
      '정원으로 꽃 보러 걸어갈까?',
      '꽃잎 사이에 작은 선물을 숨겼어.',
      '처음 꽃을 보던 날처럼 손잡을래?',
      '말로 다 못 쓴 마음, 꼭 안아 전할게.',
    ],
  },
  rabbit: {
    recipe: 'camp-platter',
    food: '모둠 플래터',
    place: '한강 피크닉',
    hobby: '잔디밭 달리기',
    match: /한강|플래터|소풍|피크닉|달리기|잔디/,
    actions: ['run', 'dance', 'gift', 'hug'],
    lines: [
      '저기까지 누가 빠른지 볼까?',
      '소풍 가는 발걸음으로 춤출래?',
      '오늘은 내가 깜짝 선물을 준비했어!',
      '같이 뛰던 그때처럼 안겨도 돼?',
    ],
  },
  cat: {
    recipe: 'clam-butter-stew',
    food: '조개 버터찜',
    place: '집 앞 공원',
    hobby: '벤치에서 사진 찍기',
    match: /공원|조개|버터찜|벤치|사진|벚꽃/,
    actions: ['sleep', 'talk', 'hold', 'kiss'],
    lines: [
      '나무 그늘에서 잠깐 눈 붙일까?',
      '벤치에 앉아 네 하루를 듣고 싶어.',
      '우리 사진처럼 손 꼭 잡을까?',
      '눈 감아 볼래? 볼에 쪽 해 줄게.',
    ],
  },
}
export const levels = ['첫 만남', '한 걸음 더', '마음이 통하는 사이', '둘만의 단짝']
export const goals = [0, 4, 12, 25]
const voices = {
  능청스러운: [
    '나만 기다린 건 아니지?',
    '슬쩍 네 생각이 났어.',
    '이젠 눈빛만 봐도 알겠어.',
    '너한텐 내 비밀도 다 들키네.',
  ],
  다정한: [
    '천천히 친해지자.',
    '같이 보낸 하루가 참 소중해.',
    '네가 좋아할 걸 먼저 생각하게 돼.',
    '어디든 네 옆이 내 자리야.',
  ],
  활발한: [
    '자, 어디부터 가 볼까?',
    '같이 놀 생각에 벌써 신나!',
    '우리 제법 호흡이 척척 맞아!',
    '너랑은 매일이 모험이야!',
  ],
  차분한: [
    '잠깐 옆에 있어도 돼?',
    '이제 네 발소리가 익숙해.',
    '말없이 있어도 편안해.',
    '오래오래 이 순간을 기억할게.',
  ],
}
export function grow(
  profile: Profile,
  entries: Entry[],
  day: string,
  affection: number,
  dishes: TableDishMemory[],
  savedMemories = 0,
) {
  const taste = tastes[profile.species]
  const memories = entries.filter((e) => e.day <= day && e.kind !== '약속' && e.text.trim())
  const favorites = memories.filter(
    (e) => taste.match.test(e.text) || (profile.species === 'cat' && e.kind === '사진'),
  )
  const meals = dishes.filter((d) => d.recipeId === taste.recipe).length
  const points = Math.max(savedMemories, memories.length + favorites.length + meals * 2) + affection
  const level = goals.filter((n) => points >= n).length - 1
  const next = goals[level + 1]
  const progress = next ? (points - goals[level]) / (next - goals[level]) : 1
  const source = favorites[0] ?? memories[0]
  const recall = meals
    ? taste.food + ' 맛이 아직도 생각나.'
    : source?.text.startsWith(mailPrefix)
      ? '그 편지를 다시 읽었어.'
      : source?.kind === '사진'
        ? '그날 사진을 또 꺼내 봤어.'
        : favorites.length
          ? '내가 좋아하는 걸 기억해 줬네.'
          : voices[profile.personality][level]
  return {
    taste,
    meals,
    points,
    affection,
    level,
    progress,
    next,
    source,
    count: memories.length,
    bonus: favorites.length,
    recipe: recipeById(taste.recipe)!,
    voice: voices[profile.personality][level],
    recall,
    action: taste.actions[level],
    idea: taste.lines[level],
  }
}
export type Growth = ReturnType<typeof grow>
