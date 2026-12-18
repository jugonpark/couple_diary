export const categories = {
  love: '사랑·고백',
  thanks: '감사·존경',
  celebration: '축하·응원',
  comfort: '우정·위로',
} as const

export type FlowerCategory = keyof typeof categories
export type Flower = {
  id: string
  name: string
  color: `#${string}`
  category: FlowerCategory
  meaning: string
  note: string
  shape?: 'rose' | 'daisy' | 'tulip' | 'cluster' | 'bell' | 'spike'
}

// IDs are permanent. Add a row here to make a flower available in both the garden and gifts.
export const flowers: readonly Flower[] = [
  {
    id: 'red-rose',
    name: '빨간 장미',
    color: '#ec465a',
    category: 'love',
    meaning: '열렬한 사랑, 아름다움',
    note: '가장 클래식한 사랑의 표현',
    shape: 'rose',
  },
  {
    id: 'pink-rose',
    name: '분홍 장미',
    color: '#ff93b1',
    category: 'love',
    meaning: '행복한 사랑, 사랑의 맹세',
    note: '다정하고 따뜻한 애정을 전할 때',
    shape: 'rose',
  },
  {
    id: 'red-tulip',
    name: '빨간 튤립',
    color: '#f55349',
    category: 'love',
    meaning: '사랑의 고백, 영원한 애정',
    note: '진심을 담아 고백하고 싶은 날',
    shape: 'tulip',
  },
  {
    id: 'babys-breath',
    name: '안개꽃',
    color: '#fffdf1',
    category: 'love',
    meaning: '맑은 마음, 사랑의 성공',
    note: '다른 꽃과 함께 또는 순수한 마음을 전할 때',
    shape: 'cluster',
  },
  {
    id: 'lisianthus',
    name: '리시안셔스',
    color: '#b89ada',
    category: 'love',
    meaning: '변치 않는 사랑',
    note: '오래오래 함께하자는 약속을 담아',
    shape: 'rose',
  },
  {
    id: 'ranunculus',
    name: '라넌큘러스',
    color: '#ffa266',
    category: 'love',
    meaning: '매력, 매혹',
    note: '"당신은 정말 매력적이에요"라는 의미',
    shape: 'rose',
  },
  {
    id: 'peony',
    name: '작약',
    color: '#f488a1',
    category: 'love',
    meaning: '수줍음, 행복한 결혼',
    note: '수줍은 설렘과 행복한 미래를 기원하며',
    shape: 'rose',
  },
  {
    id: 'carnation',
    name: '카네이션 (빨강·분홍)',
    color: '#e95376',
    category: 'thanks',
    meaning: '감사, 존경, 건강을 비는 사랑',
    note: '고마운 마음을 진심으로 전하고 싶을 때',
    shape: 'rose',
  },
  {
    id: 'sunflower',
    name: '해바라기',
    color: '#ffbf25',
    category: 'thanks',
    meaning: '일편단심, 숭배, 기다림',
    note: '"당신만 바라봅니다"라는 든든한 마음',
    shape: 'daisy',
  },
  {
    id: 'white-lily',
    name: '흰 백합',
    color: '#fffdf2',
    category: 'thanks',
    meaning: '순결, 변함없는 사랑, 존경',
    note: '우아하고 깊은 존경과 마음을 담아',
    shape: 'tulip',
  },
  {
    id: 'hydrangea',
    name: '수국',
    color: '#90b2ef',
    category: 'thanks',
    meaning: '진심',
    note: '꾸밈없는 솔직한 마음을 전하고 싶을 때',
    shape: 'cluster',
  },
  {
    id: 'freesia',
    name: '프리지아',
    color: '#ffd442',
    category: 'celebration',
    meaning: '당신의 시작을 응원합니다, 천진난만',
    note: '새로운 출발이나 도전을 응원할 때',
    shape: 'bell',
  },
  {
    id: 'lily-of-the-valley',
    name: '은방울꽃',
    color: '#fffef4',
    category: 'celebration',
    meaning: '틀림없이 행복해집니다, 순결',
    note: '행운과 행복이 가득하길 바라는 마음',
    shape: 'bell',
  },
  {
    id: 'gerbera',
    name: '거베라',
    color: '#ff8851',
    category: 'celebration',
    meaning: '희망, 신비',
    note: '밝은 에너지로 기쁜 날을 축하할 때',
    shape: 'daisy',
  },
  {
    id: 'daisy',
    name: '데이지',
    color: '#fffdf5',
    category: 'celebration',
    meaning: '희망, 평화, 순수한 마음',
    note: '가볍고 산뜻하게 응원을 건넬 때',
    shape: 'daisy',
  },
  {
    id: 'yellow-rose',
    name: '노란 장미',
    color: '#f9c536',
    category: 'comfort',
    meaning: '우정, 영원한 사랑',
    note: '변치 않는 우정과 고마움을 전할 때',
    shape: 'rose',
  },
  {
    id: 'chamomile',
    name: '카모마일',
    color: '#fffbdd',
    category: 'comfort',
    meaning: '역경에 굴하지 않는 강인함, 평온',
    note: '힘든 하루를 보낸 상대에게 건네는 위로',
    shape: 'daisy',
  },
  {
    id: 'delphinium',
    name: '델피니움',
    color: '#78a4ee',
    category: 'comfort',
    meaning: '당신을 행복하게 해줄게요',
    note: '시원한 색감으로 기분 전환을 선물할 때',
    shape: 'spike',
  },
  {
    id: 'lavender',
    name: '라벤더',
    color: '#a782db',
    category: 'comfort',
    meaning: '침묵, 정절, 평온',
    note: '편안한 휴식과 안정이 필요한 날',
    shape: 'spike',
  },
]

export type Hybrid = Flower & { parents: [string, string] }
export const hybrids: readonly Hybrid[] = [
  {
    id: 'starlight-rose',
    parents: ['red-rose', 'pink-rose'],
    name: '흰 장미',
    color: '#fff9ed',
    shape: 'rose',
    category: 'love',
    meaning: '밤하늘에 새긴 약속',
    note: '별을 보며 나눈 둘만의 약속을 기억해요.',
  },
  {
    id: 'honey-sun',
    parents: ['sunflower', 'daisy'],
    name: '금계국',
    color: '#ffc943',
    shape: 'daisy',
    category: 'thanks',
    meaning: '매일 쌓이는 고마움',
    note: '평범한 날도 환하게 만들어 주는 너에게.',
  },
  {
    id: 'moon-bell',
    parents: ['lavender', 'lily-of-the-valley'],
    name: '둥굴레',
    color: '#e5efd3',
    shape: 'bell',
    category: 'comfort',
    meaning: '포근한 밤의 위로',
    note: '오늘 밤은 마음 편히 잠들기를 바라요.',
  },
  {
    id: 'dawn-cluster',
    parents: ['hydrangea', 'freesia'],
    name: '산수국',
    color: '#b6b2ec',
    shape: 'cluster',
    category: 'celebration',
    meaning: '우리가 함께 열 내일',
    note: '새로운 시작을 두 손 모아 응원해요.',
  },
]
export function availableFlowers(unlocked: string[]) {
  return [...hybrids.filter((f) => unlocked.includes(f.id)), ...flowers]
}
export function canUseFlower(id: string, unlocked: string[]) {
  return !!flowerById(id) && (!hybrids.some((f) => f.id === id) || unlocked.includes(id))
}
const byId = new Map([...flowers, ...hybrids].map((f) => [f.id, f]))
export function flowerById(id?: string) {
  return id ? byId.get(id) : undefined
}
export function describeFlower(f: Flower) {
  return f.name + ' · ' + f.meaning + '\n' + f.note
}
