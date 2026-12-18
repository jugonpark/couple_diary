// Calendar dates in Asia/Seoul. These are individual events, never annual recurrences.
const seoul = 'https://www.timeanddate.com/eclipse/in/south-korea/seoul'
const nasa = 'https://science.nasa.gov/solar-system/'
const almanac = (year: number) => 'https://www.astropixels.com/almanac/almanac21/almanac' + year + 'gmt.html'
export const categories = ['월식', '일식', '행성', '혜성', '달'] as const
type Body =
  | 'lunar'
  | 'penumbra'
  | 'partialMoon'
  | 'solar'
  | 'partialSun'
  | 'jupiter'
  | 'saturn'
  | 'mars'
  | 'comet'
  | 'moon'
export type SkyEvent = {
  day: string
  end?: string
  title: string
  category: (typeof categories)[number]
  body: Body
  where: string
  detail: string
  url: string
}
export const calendar: SkyEvent[] = [
  {
    day: '2025-12-19',
    title: '성간 혜성 3I/ATLAS',
    category: '혜성',
    body: 'comet',
    where: '지구 최근접',
    detail: '태양계 밖에서 온 여행자가 지구에 가장 가까이 다가온 날이에요. 꼬리의 빛을 따라가 봐요.',
    url: nasa + 'comets/3i-atlas/3i-atlas-facts-and-faqs/',
  },
  {
    day: '2026-01-10',
    title: '목성의 충',
    category: '행성',
    body: 'jupiter',
    where: '지구 기준',
    detail: '목성이 태양 반대편에 놓인 날이에요. 나란히 선 작은 위성들을 찾아보세요.',
    url: almanac(2026),
  },
  {
    day: '2026-03-03',
    title: '개기월식',
    category: '월식',
    body: 'lunar',
    where: '서울',
    detail: '지구의 그림자에 달이 잠겼어요. 지구 대기를 통과한 붉은빛이 달에 닿아요.',
    url: seoul + '?iso=20260303',
  },
  {
    day: '2026-04-17',
    title: '혜성 C/2025 R3',
    category: '혜성',
    body: 'comet',
    where: 'NASA 추천일 · 미국 현지',
    detail: '새벽 하늘에 찾아온 팬스타스 혜성이에요. 지구에 가장 가까워지기 전의 모습을 재현했어요.',
    url: nasa + 'whats-up-april-2026-skywatching-tips-from-nasa/',
  },
  {
    day: '2026-10-04',
    title: '토성의 충',
    category: '행성',
    body: 'saturn',
    where: '지구 기준',
    detail: '태양과 반대 방향에 놓인 토성을 만나요. 얼음 조각들이 모여 커다란 고리를 만들어요.',
    url: almanac(2026),
  },
  {
    day: '2026-12-24',
    title: '한겨울 슈퍼문',
    category: '달',
    body: 'moon',
    where: '한국 시간',
    detail: '달이 지구 가까이 다가오는 시기와 보름이 겹쳐요. 달빛 아래 둘만의 연말 사진을 남겨 보세요.',
    url: almanac(2026),
  },
  {
    day: '2027-02-11',
    title: '목성의 충',
    category: '행성',
    body: 'jupiter',
    where: '지구 기준',
    detail: '해가 지는 쪽과 반대편에서 목성이 떠올라요. 줄무늬 사이 붉은 소용돌이를 찾아보세요.',
    url: almanac(2027),
  },
  {
    day: '2027-02-20',
    title: '화성의 충',
    category: '행성',
    body: 'mars',
    where: '한국 시간',
    detail: '해와 화성 사이로 지구가 지나가요. 붉은 행성의 밝은 극관을 확대해 보았어요.',
    url: almanac(2027),
  },
  {
    day: '2027-02-21',
    title: '새벽 반영월식',
    category: '월식',
    body: 'penumbra',
    where: '서울 · 06:12부터 월몰까지',
    detail:
      '달이 지기 직전, 지구 바깥 그림자가 달 한쪽을 살짝 어둡게 해요. 서울에서는 최대식 전에 달이 져요.',
    url: seoul + '?iso=20270220',
  },
  {
    day: '2027-08-02',
    title: '개기일식',
    category: '일식',
    body: 'solar',
    where: '이집트 등 · 서울 관측 불가',
    detail: '달이 태양을 가리고 가장자리에 태양의 바깥 대기인 코로나가 드러나요.',
    url: 'https://science.nasa.gov/moon/eclipses/',
  },
  {
    day: '2027-10-18',
    title: '토성의 충',
    category: '행성',
    body: 'saturn',
    where: '지구 기준',
    detail: '토성이 태양 반대편에 놓여요. 고리 사이의 가느다란 틈을 찾아보세요.',
    url: almanac(2027),
  },
  {
    day: '2028-07-07',
    title: '부분월식',
    category: '월식',
    body: 'partialMoon',
    where: '서울 · 03:19 최대',
    detail: '달의 일부가 지구의 짙은 그림자에 들어가요. 그림자의 둥근 가장자리가 보이나요?',
    url: seoul + '?iso=20280706',
  },
  {
    day: '2028-12-31',
    end: '2029-01-01',
    title: '새해맞이 개기월식',
    category: '월식',
    body: 'lunar',
    where: '서울 · 1월 1일 01:52 최대',
    detail: '한 해의 마지막 밤에 시작해 새해 첫 새벽까지 이어지는 월식이에요.',
    url: seoul + '?iso=20281231',
  },
  {
    day: '2030-06-01',
    title: '부분일식',
    category: '일식',
    body: 'partialSun',
    where: '서울',
    detail: '다른 지역에서는 금환일식이 일어나지만 서울에서는 태양의 일부만 가려져요.',
    url: seoul,
  },
  {
    day: '2061-07-29',
    title: '핼리 혜성의 귀환',
    category: '혜성',
    body: 'comet',
    where: '근일점 예상 · 변동 가능',
    detail: '약 76년 만에 태양 가까이 돌아올 핼리 혜성이에요. 밝기와 실제 관측 조건은 아직 알 수 없어요.',
    url: 'https://ntrs.nasa.gov/citations/19830027693',
  },
]
export function eventFor(id?: string) {
  return calendar.find((e) => e.day === id)
}
export function periodOf(event: SkyEvent, today: string) {
  return today < event.day ? '미리보기' : today > (event.end ?? event.day) ? '다시보기' : '오늘의 관측'
}
export function featured(today: string) {
  return calendar.find((e) => (e.end ?? e.day) >= today) ?? calendar[calendar.length - 1]
}
export function eventTitle(event: SkyEvent, today: string) {
  return (
    event.title +
    ' · ' +
    periodOf(event, today) +
    ' (' +
    event.day.replaceAll('-', '.') +
    (event.end ? ' ~ ' + event.end.replaceAll('-', '.') : '') +
    ')'
  )
}
