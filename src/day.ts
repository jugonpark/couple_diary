import type { Season } from './garden/gardenLife.ts'
import { arrivals } from './seasonTalk.ts'
const seasonalGreetings: Record<Season, string[]> = {
  봄: [
    '벚꽃보다 내가 더 분홍빛이지?',
    '봄바람에 네 향기가 나.',
    '봄이야! 폴짝 뛰어 볼까?',
    '새싹이 고개를 내밀었어.',
  ],
  여름: [
    '내가 부채질해 줄까?',
    '얼음물 한 모금 나눠 마셔.',
    '여름엔 물놀이가 최고야!',
    '바람이 불면 귀가 시원해.',
  ],
  가을: [
    '군고구마 냄새, 나만 나?',
    '예쁜 단풍잎 하나 골라 뒀어.',
    '바스락! 내 발소리 들려?',
    '선선하니 책 읽기 좋겠다.',
  ],
  겨울: [
    '내 앞발, 손난로 같지?',
    '목도리 같이 두를래?',
    '추우니까 한 바퀴 달리자!',
    '하얀 입김이 둥실 떠올라.',
  ],
}
import type { Profile } from './pair'
export const names = { auto: '자동', day: '낮', dusk: '노을', night: '밤' }
export const greetings = {
  능청스러운: '나 보러 온 거지? 딱 알았어!',
  다정한: '네 옆에 있으니 마음이 포근해.',
  활발한: '왔다! 우리 저기까지 뛰어 볼까?',
  차분한: '여기서 잠깐 바람을 느껴 봐.',
}
export type Period = Exclude<keyof typeof names, 'auto'>
export function periodAt(time: number): Period {
  const hour = new Date(time).getHours()
  if (hour < 6 || hour >= 20) return 'night'
  return hour < 17 ? 'day' : 'dusk'
}

const lines = [
  [
    ['벚꽃 한 잎, 네 몫이야.', '저 벤치, 우리 지정석 할까?', '오늘은 한 바퀴만 더!'],
    ['앗, 네 귀에 꽃잎이!', '분홍 눈이 내리는 것 같아.', '우리 발맞춰 걸어 볼까?'],
    ['저기까지 깡충깡충 갈까?', '꽃잎이 귀에 앉았어!', '먼저 벤치에 닿는 쪽이 승리!'],
    ['벤치에 햇살이 딱 좋아.', '발바닥에 꽃잎이 붙었네.', '가르릉… 여기 좀 더 있자.'],
  ],
  [
    ['김밥 끝은 내가 찜!', '저 오리도 따라오는데?', '바람 불면 내 옆에 앉아.'],
    ['돗자리 한쪽, 비워 뒀어!', '저기 아기 오리 좀 봐!', '강물에 별이 떠 있어.'],
    ['바람에 귀가 펄럭여!', '당근 샌드위치도 가져왔어.', '우리 강 따라 달리자!'],
    ['저 물결, 꼬리 같아.', '돗자리가 보송보송해.', '저 오리들, 어디로 갈까?'],
  ],
  [
    ['마시멜로, 딱 하나 남겼어.', '내 어깨 빌려줄까?', '파도랑 숨바꼭질할래?'],
    ['조개껍데기, 귀에 대 봐!', '파도 소리까지 담고 싶어.', '모래에 우리 이름 쓸까?'],
    ['파도가 오면 같이 뛰자!', '내 발자국 찾았어?', '귀를 쫑긋하면 바다가 들려.'],
    ['모래가 발가락 사이로 쏙.', '모닥불 앞이 제일 따뜻해.', '파도 끝에 발만 담가 볼까?'],
  ],
]
export function dialogue(
  stage: number,
  actor: number,
  period: Period,
  focus: boolean,
  count: number,
  done: number,
  personality?: Profile['personality'],
  season?: Season,
) {
  if (focus)
    return [
      ['쉿, 딱 한 쪽만 더.', '우리 같이 끝까지 읽자.'],
      ['옆에서 조용히 응원할게!', '이 문장, 너랑 읽고 싶어.'],
      ['귀 쫑긋! 집중하고 있어.', '다 읽으면 산책 가자!'],
      ['내가 책갈피를 맡을게.', '네 옆에서 한 장만 더.'],
    ][actor][count % 2]
  const options = lines[stage][actor].filter(
    (line) => !season || season === '봄' || !/벚꽃|꽃잎|분홍 눈/.test(line),
  )
  if (personality) options.unshift(greetings[personality])
  if (period === 'night') options.splice(1, 0, actor ? '저 별, 우리 따라오나 봐!' : '달빛 아래 조금 더 걷자.')
  if (period === 'dusk')
    options.splice(1, 0, actor ? '볼이 노을빛으로 물들었어!' : '오늘 노을은 꽤 근사한데?')
  if (done) options.splice(2, 0, actor ? '벌써 ' + done + '번이나 해냈어!' : '오늘도 제법인데?')
  if (season) {
    options.unshift(seasonalGreetings[season][actor])
    options.push(arrivals[season][stage])
  }
  return options[count % options.length]
}
