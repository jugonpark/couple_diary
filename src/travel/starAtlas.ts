import { figures } from './constellationLines.ts'
export const scopeSpot = { x: -1.16, z: -1.38 }
export type Aim = { x: number; y: number }
export type Discovery = { id: string; role: number; day: string }
export const distance = (a: Aim, b: Aim) => Math.hypot(a.x - b.x, a.y - b.y)
export const oldStars: Record<string, string> = {
  whale: '달고래자리',
  letter: '편지자리',
  rabbit: '구름토끼자리',
  boat: '소원돛자리',
  heart: '두마음자리',
  flower: '밤꽃자리',
}
export const seasons = ['봄', '여름', '가을', '겨울'] as const
export type Season = (typeof seasons)[number]
export function skySeason(day: string): Season {
  return seasons[(Math.floor(Number(day.slice(5, 7)) / 3) + 3) % 4]
}
// Curated evening highlights for Korea. Map slots are for gameplay, not sky directions.
const slots = [
  [205, 208],
  [510, 152],
  [805, 238],
  [740, 520],
  [432, 447],
  [154, 537],
]
function chart(...items: [keyof typeof figures, string, string][]) {
  return items.map(([id, name, story], i) => ({
    id,
    name: name + '자리',
    story,
    lines: figures[id],
    x: slots[i][0],
    y: slots[i][1],
  }))
}
export const skies = {
  봄: chart(
    ['Leo', '사자', '레굴루스에서 시작해 낫처럼 휘어진 갈기를 따라가 봐요.'],
    ['Vir', '처녀', '봄밤에 푸른빛으로 빛나는 스피카를 찾아보세요.'],
    ['Boo', '목동', '북두칠성 손잡이를 따라가면 주황빛 아르크투루스를 만나요.'],
    ['UMa', '큰곰', '북두칠성은 큰곰의 몸통과 꼬리 일부예요.'],
    ['CrB', '북쪽왕관', '반원으로 늘어선 별들 사이에 알페카가 빛나요.'],
    ['Crv', '까마귀', '스피카 서쪽의 작은 사다리꼴을 눈여겨보세요.'],
  ),
  여름: chart(
    ['Cyg', '백조', '데네브는 은하수 위를 나는 백조의 꼬리에 있어요.'],
    ['Lyr', '거문고', '직녀성 베가 곁의 작은 평행사변형을 찾아보세요.'],
    ['Aql', '독수리', '견우성 알타이르 양옆으로 두 별이 나란히 빛나요.'],
    ['Sco', '전갈', '붉은 안타레스에서 구부러진 꼬리까지 이어 봐요.'],
    ['Sgr', '궁수', '밝은 별 몇 개를 이으면 찻주전자가 보여요.'],
    ['Her', '헤르쿨레스', '몸통의 사다리꼴 옆에는 구상성단 M13이 있어요.'],
  ),
  가을: chart(
    ['Peg', '페가수스', '가을밤의 길잡이인 커다란 사각형을 찾아보세요.'],
    ['And', '안드로메다', '어두운 밤에는 안드로메다은하가 희미하게 보여요.'],
    ['Cas', '카시오페이아', '다섯 별이 북쪽 하늘에 W 모양을 그려요.'],
    ['Psc', '물고기', '두 물고기를 이어 주는 줄이 알레샤에서 만나요.'],
    ['Ari', '양', '양의 머리 쪽에서 가장 밝은 하말을 찾아보세요.'],
    ['Tri', '삼각형', '길쭉한 삼각형 가까이에 나선은하 M33이 있어요.'],
  ),
  겨울: chart(
    ['Ori', '오리온', '허리띠의 세 별 위로 붉은 베텔게우스가 빛나요.'],
    ['Tau', '황소', '황소의 눈 알데바란과 V자 모양의 별무리를 찾아봐요.'],
    ['Gem', '쌍둥이', '카스토르와 폴룩스가 쌍둥이의 머리를 표시해요.'],
    ['CMa', '큰개', '밤하늘에서 가장 밝은 별 시리우스가 있어요.'],
    ['CMi', '작은개', '프로키온은 겨울철 대삼각형의 한 꼭짓점이에요.'],
    ['Aur', '마차부', '밝은 카펠라를 길잡이 삼아 오각형을 찾아보세요.'],
  ),
}
export function focused(aim: Aim, day: string) {
  return skies[skySeason(day)].find((s) => distance(aim, s) <= 27)
}
