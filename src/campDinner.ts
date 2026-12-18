import type { Entry, Point, Profiles, Role } from './pair.ts'

export type IngredientCategory = 'seafood' | 'veggie' | 'meat' | 'spice' | 'fruit' | 'bakery' | 'drink' | 'snack'

export type Ingredient = {
  id: string
  name: string
  category: IngredientCategory
  spotId: string
  accent: string
  description: string
  /** Optional external asset URL; if omitted, procedural SVG art is used. */
  asset?: string
}

export type IngredientSpot = {
  id: string
  name: string
  category: IngredientCategory
  mapPosition: Point
  subtitle: string
  ingredientIds: string[]
}

export type BasketStatus = 'picking' | 'ready_to_cook' | 'cooking'

export type BasketState = {
  items: string[]
  pickedBy: Role | null
  note: string
  updatedAt: number
  status: BasketStatus
}

export type CookStyle = 'skillet' | 'pot' | 'skewer' | 'platter' | 'sandwich' | 'tart' | 'drink' | 'ramen' | 'bento'

export type Recipe = {
  id: string
  name: string
  description: string
  requiredIngredients?: string[]
  requiredCategories?: IngredientCategory[]
  minItems: number
  isBasic?: boolean
  cookStyle: CookStyle
  palette: [string, string, string]
  dishAsset?: string
  cookingHint: string
}

export type DishReview = {
  id: string
  author: Role
  text: string
  emoji?: string
  createdAt: string
}

export type TableDishMemory = {
  id: string
  stage: number
  recipeId: string
  dishName: string
  ingredientsUsed: string[]
  pickedBy: Role
  cookedBy: Role
  cookedAt: number
  note?: string
  tableSlotIndex: number
  onTable?: boolean
  reviews?: DishReview[]
}

export type CampDinnerState = {
  /** Legacy mirror of stage 2 basket for backwards compatibility. */
  basket: BasketState
  /** Per-stage independent baskets keyed by stage index. */
  baskets: Record<number, BasketState>
  /** All saved dishes across all stages (newest first). */
  dishes: TableDishMemory[]
  version: number
}

export type CookTheme = {
  kind: 'picnic' | 'boil' | 'fire' | 'chill'
  step1Title: string
  step1Hint: string
  step1Action: string
  step1Success: string
  step1Retry: string
  step2Title: string
  step2Hint: string
  step2ActiveHint: string
  step2Action: string
  step2Done: string
  step3Title: string
  step3Hint: string
  step3Action: string
  trackGradient: string
}

export type StageCulinaryConfig = {
  stage: number
  placeName: string
  menuLabel: string
  modalTitleSpot: string
  modalTitleBasket: string
  modalTitleTable: string
  tableName: string
  basketName: string
  tablePos: Point
  basketPos: Point
  tableStyle: 'picnic-mat' | 'river-table' | 'camp-table' | 'resort-table'
  cookTheme: CookTheme
  spots: IngredientSpot[]
  ingredients: Ingredient[]
  recipes: Recipe[]
}

export const CAMP_STAGE = 2
export const MAX_BASKET_ITEMS = 6
export const BASKET_NOTE_LIMIT = 80
export const DISH_NAME_LIMIT = 28
export const REVIEW_TEXT_LIMIT = 100
export const TABLE_SLOTS = 6
export const REVIEW_EMOJIS = ['😋', '💛', '🔥', '🥂', '🌊', '✨'] as const

export const CAMP_TABLE_POS: Point = [-0.08, -0.82]
export const CAMP_BASKET_POS: Point = [1.02, -0.74]

export const categoryLabels: Record<IngredientCategory, string> = {
  seafood: '해산물',
  meat: '고기 · 꼬치',
  veggie: '채소',
  spice: '향신료',
  fruit: '제철 과일',
  bakery: '베이커리',
  drink: '음료 · 티',
  snack: '간식 · 분식',
}

// ---------------------------------------------------------------------------
// Stage 0: 집 앞 공원 (공원 피크닉)
// ---------------------------------------------------------------------------
const parkConfig: StageCulinaryConfig = {
  stage: 0,
  placeName: '집 앞 공원',
  menuLabel: '공원 피크닉',
  modalTitleSpot: '공원 피크닉 재료 고르기',
  modalTitleBasket: '피크닉 바구니 & 도시락 만들기',
  modalTitleTable: '피크닉 돗자리 기억',
  tableName: '피크닉 돗자리',
  basketName: '피크닉 바구니',
  tablePos: [1.42, -0.35],
  basketPos: [2.28, 0.25],
  tableStyle: 'picnic-mat',
  cookTheme: {
    kind: 'picnic',
    step1Title: '1단계 · 재료 차곡차곡 쌓기',
    step1Hint: '반짝이는 황금 구간에 맞춰 재료를 예쁘게 얹어 주세요!',
    step1Action: '예쁘게 얹기!',
    step1Success: '보기만 해도 먹음직스럽게 쌓였어요! ✨',
    step1Retry: '조금만 더 가운데 황금 구간에 맞춰 눌러 주세요!',
    step2Title: '2단계 · 정성껏 리본 포장하기',
    step2Hint: '피크닉 감성이 살아나도록 톡톡 포장해 주세요!',
    step2ActiveHint: '반짝~ 예쁜 피크닉 도시락이 완성되고 있어요!',
    step2Action: '정성껏 포장하기!',
    step2Done: '사랑스럽게 완성됐어요!',
    step3Title: '3단계 · 피크닉 돗자리에 올리기',
    step3Hint: '완성한 피크닉 메뉴는 벚꽃 아래 돗자리 위에 소품과 추억으로 남아요.',
    step3Action: '돗자리 위에 올려두기',
    trackGradient: 'linear-gradient(90deg, #f8d4e0 0%, #ffe08a 50%, #f59bb0 100%)',
  },
  spots: [
    {
      id: 'spot-park-fruit',
      name: '과일 바구니',
      category: 'fruit',
      mapPosition: [-1.92, 0.15],
      subtitle: '아침 이슬 머금은 상큼한 제철 과일',
      ingredientIds: ['strawberry', 'shine-muscat'],
    },
    {
      id: 'spot-park-bakery',
      name: '베이커리 봉투',
      category: 'bakery',
      mapPosition: [-1.75, 1.38],
      subtitle: '동네 빵집에서 갓 구워 온 폭신한 빵',
      ingredientIds: ['milk-bread', 'croissant'],
    },
    {
      id: 'spot-park-thermos',
      name: '보온병 테이블',
      category: 'drink',
      mapPosition: [2.15, 1.32],
      subtitle: '달콤한 생크림과 따뜻한 향기가 감도는 홍차',
      ingredientIds: ['whipped-cream', 'warm-tea'],
    },
    {
      id: 'spot-park-sandwich',
      name: '샌드위치 박스',
      category: 'snack',
      mapPosition: [0.35, 2.22],
      subtitle: '든든한 속재료가 가득 담긴 피크닉 박스',
      ingredientIds: ['egg-salad', 'ham-cheese'],
    },
  ],
  ingredients: [
    {
      id: 'strawberry',
      name: '생딸기',
      category: 'fruit',
      spotId: 'spot-park-fruit',
      accent: '#f25c78',
      description: '새콤달콤한 과즙이 톡 터지는 봄날 피크닉의 주인공이에요.',
    },
    {
      id: 'shine-muscat',
      name: '샤인머스캣',
      category: 'fruit',
      spotId: 'spot-park-fruit',
      accent: '#88c964',
      description: '아삭하고 달달해서 디저트에 올리면 반짝여요.',
    },
    {
      id: 'milk-bread',
      name: '폭신 우유식빵',
      category: 'bakery',
      spotId: 'spot-park-bakery',
      accent: '#f0c48a',
      description: '어떤 속재료를 넣어도 부드럽게 감싸 주는 식빵이에요.',
    },
    {
      id: 'croissant',
      name: '버터 크루아상',
      category: 'bakery',
      spotId: 'spot-park-bakery',
      accent: '#d9934c',
      description: '겹겹이 바삭하고 고소한 버터 향이 가득해요.',
    },
    {
      id: 'whipped-cream',
      name: '달콤 생크림',
      category: 'drink',
      spotId: 'spot-park-thermos',
      accent: '#fff2d8',
      description: '구름처럼 부드러워 과일 산도와 환상의 궁합이에요.',
    },
    {
      id: 'warm-tea',
      name: '따뜻한 홍차',
      category: 'drink',
      spotId: 'spot-park-thermos',
      accent: '#c9714d',
      description: '보온병에서 따라 마시면 공원 바람이 포근해져요.',
    },
    {
      id: 'egg-salad',
      name: '에그 샐러드',
      category: 'snack',
      spotId: 'spot-park-sandwich',
      accent: '#f7d154',
      description: '포슬포슬한 달걀에 고소한 마요네즈를 더했어요.',
    },
    {
      id: 'ham-cheese',
      name: '햄 & 치즈',
      category: 'snack',
      spotId: 'spot-park-sandwich',
      accent: '#eb8378',
      description: '짭짤한 햄과 진한 체다치즈로 든든함을 채워요.',
    },
  ],
  recipes: [
    {
      id: 'park-strawberry-sando',
      name: '딸기 생크림 산도',
      description: '폭신한 우유식빵 사이에 생딸기와 달콤한 생크림을 듬뿍 채운 피크닉 대표 디저트예요.',
      requiredIngredients: ['strawberry', 'milk-bread', 'whipped-cream'],
      minItems: 3,
      cookStyle: 'sandwich',
      palette: ['#fff6ea', '#f25c78', '#78b864'],
      cookingHint: '단면이 예쁘게 보이도록 딸기를 가운데에 맞춰 올려요.',
    },
    {
      id: 'park-egg-sandwich',
      name: '폭신 에그 샌드위치',
      description: '부드러운 에그 샐러드를 가득 채워 한 입 베어 물면 행복해지는 샌드위치예요.',
      requiredIngredients: ['milk-bread', 'egg-salad'],
      minItems: 2,
      cookStyle: 'sandwich',
      palette: ['#f2c88b', '#f8d65a', '#7ab562'],
      cookingHint: '빵 사이에 에그 샐러드가 흘러넘치지 않게 꾹 눌러 정리해요.',
    },
    {
      id: 'park-fruit-tart',
      name: '과일 크루아상 타르트',
      description: '바삭한 크루아상 위에 제철 과일과 생크림을 얹은 달콤한 디저트예요.',
      requiredIngredients: ['croissant'],
      requiredCategories: ['fruit'],
      minItems: 2,
      cookStyle: 'tart',
      palette: ['#df9b55', '#f25c78', '#88c964'],
      cookingHint: '바삭한 페이스트리 위에 과일이 반짝이도록 올려 주세요.',
    },
    {
      id: 'park-tea-set',
      name: '벚꽃 티타임 세트',
      description: '따뜻한 홍차와 갓 구운 빵을 나란히 곁들인 여유로운 오후 티타임이에요.',
      requiredIngredients: ['warm-tea'],
      requiredCategories: ['bakery'],
      minItems: 2,
      cookStyle: 'drink',
      palette: ['#d47755', '#f2c78a', '#ffd1dc'],
      cookingHint: '홍차 향이 은은하게 퍼지도록 정성껏 찻잔을 세팅해요.',
    },
    {
      id: 'park-picnic-bento',
      name: '둘만의 공원 피크닉 도시락',
      description: '함께 고른 피크닉 재료들을 아기자기하게 담아낸 오늘의 수제 도시락이에요.',
      minItems: 1,
      isBasic: true,
      cookStyle: 'bento',
      palette: ['#f5c27b', '#f26d78', '#86c46d'],
      cookingHint: '돗자리 위에 펼쳐 놓기 좋게 도시락 칸을 예쁘게 채워요.',
    },
  ],
}

// ---------------------------------------------------------------------------
// Stage 1: 한강 피크닉 (한강 간식)
// ---------------------------------------------------------------------------
const hanRiverConfig: StageCulinaryConfig = {
  stage: 1,
  placeName: '한강 피크닉',
  menuLabel: '한강 간식',
  modalTitleSpot: '한강 간식 재료 고르기',
  modalTitleBasket: '편의점 바구니 & 간식 준비',
  modalTitleTable: '한강 피크닉 테이블 기억',
  tableName: '한강 피크닉 테이블',
  basketName: '편의점 바구니',
  tablePos: [0.05, -0.78],
  basketPos: [1.15, -0.68],
  tableStyle: 'river-table',
  cookTheme: {
    kind: 'boil',
    step1Title: '1단계 · 물 온도 · 타이밍 맞추기',
    step1Hint: '보글보글 김이 피어오르는 황금 구간에 맞춰 눌러 주세요!',
    step1Action: '온도 맞추기!',
    step1Success: '딱 알맞은 온도! 김이 모락모락 올라와요~',
    step1Retry: '조금만 더 가운데 보글보글 구간에 맞춰 눌러 주세요!',
    step2Title: '2단계 · 보글보글 끓이고 세팅하기',
    step2Hint: '면발이 꼬들꼬들하고 간식이 맛있게 세팅되도록 눌러 주세요!',
    step2ActiveHint: '보글보글~ 한강 바람에 맛있는 냄새가 퍼져요!',
    step2Action: '보글보글 세팅!',
    step2Done: '한강 최고의 한 상 완성!',
    step3Title: '3단계 · 한강 피크닉 테이블에 올리기',
    step3Hint: '완성한 한강 간식은 돗자리 옆 테이블 위에 추억으로 남아요.',
    step3Action: '테이블 위에 올려두기',
    trackGradient: 'linear-gradient(90deg, #8ecae6 0%, #ffd166 50%, #f26a4b 100%)',
  },
  spots: [
    {
      id: 'spot-han-ramen',
      name: '즉석 라면기',
      category: 'snack',
      mapPosition: [-1.58, -0.15],
      subtitle: '한강 필수 코스! 꼬들꼬들 즉석 라면과 토핑',
      ingredientIds: ['han-noodle', 'egg-scallion'],
    },
    {
      id: 'spot-han-cvs',
      name: '편의점 봉투',
      category: 'snack',
      mapPosition: [-1.18, 0.72],
      subtitle: '알차게 골라 담은 편의점 인기 분식',
      ingredientIds: ['tuna-gimbap', 'fried-dumpling'],
    },
    {
      id: 'spot-han-delivery',
      name: '배달 픽업존',
      category: 'meat',
      mapPosition: [2.08, 0.15],
      subtitle: '따끈따끈 방금 도착한 한강 배달 메뉴',
      ingredientIds: ['crispy-chicken', 'tteokbokki'],
    },
    {
      id: 'spot-han-cooler',
      name: '음료 쿨러',
      category: 'drink',
      mapPosition: [1.88, 1.38],
      subtitle: '시원하게 얼음 동동 띄운 한강 음료',
      ingredientIds: ['sparkling-ade', 'iced-coffee'],
    },
  ],
  ingredients: [
    {
      id: 'han-noodle',
      name: '한강 꼬들 라면',
      category: 'snack',
      spotId: 'spot-han-ramen',
      accent: '#f07148',
      description: '강바람 맞으며 먹는 즉석 라면은 언제나 진리예요.',
    },
    {
      id: 'egg-scallion',
      name: '반숙 달걀 & 파',
      category: 'veggie',
      spotId: 'spot-han-ramen',
      accent: '#f5cb52',
      description: '라면 위에 톡 올리면 국물이 한층 깊어져요.',
    },
    {
      id: 'tuna-gimbap',
      name: '참치마요 김밥',
      category: 'snack',
      spotId: 'spot-han-cvs',
      accent: '#4a5568',
      description: '한 입 크기로 쏙쏙 집어 먹기 좋은 피크닉 단짝이에요.',
    },
    {
      id: 'fried-dumpling',
      name: '바삭 군만두',
      category: 'snack',
      spotId: 'spot-han-cvs',
      accent: '#e3a559',
      description: '떡볶이 국물에 찍어 먹으면 더 맛있는 바삭함이에요.',
    },
    {
      id: 'crispy-chicken',
      name: '바삭 후라이드 치킨',
      category: 'meat',
      spotId: 'spot-han-delivery',
      accent: '#d98845',
      description: '배달존에서 갓 받아 온 바삭바삭 황금빛 치킨이에요.',
    },
    {
      id: 'tteokbokki',
      name: '매콤 떡볶이',
      category: 'snack',
      spotId: 'spot-han-delivery',
      accent: '#e54d42',
      description: '쫀득한 떡에 매콤달콤한 소스가 촉촉하게 배어 있어요.',
    },
    {
      id: 'sparkling-ade',
      name: '청포도 에이드',
      category: 'drink',
      spotId: 'spot-han-cooler',
      accent: '#6cc98a',
      description: '톡 쏘는 탄산으로 느끼함을 싹 잡아 줘요.',
    },
    {
      id: 'iced-coffee',
      name: '아이스 아메리카노',
      category: 'drink',
      spotId: 'spot-han-cooler',
      accent: '#7c5643',
      description: '얼음 소리까지 시원한 한강 피크닉 필수 음료예요.',
    },
  ],
  recipes: [
    {
      id: 'han-instant-ramen',
      name: '한강 즉석 계란 라면',
      description: '보글보글 끓인 꼬들 라면에 반숙 달걀과 파를 듬뿍 얹은 한강 시그니처 메뉴예요.',
      requiredIngredients: ['han-noodle', 'egg-scallion'],
      minItems: 2,
      cookStyle: 'ramen',
      palette: ['#e85d3f', '#f7cf52', '#6ab062'],
      cookingHint: '면이 퍼지지 않게 딱 맞는 타이밍에 달걀을 톡 올려 주세요.',
    },
    {
      id: 'han-chicken-combo',
      name: '치킨 & 시원 음료 세트',
      description: '바삭한 치킨과 톡 쏘는 음료가 어우러진 한강 노을 최고의 단짝 조합이에요.',
      requiredIngredients: ['crispy-chicken'],
      requiredCategories: ['drink'],
      minItems: 2,
      cookStyle: 'platter',
      palette: ['#de8e48', '#6cc98a', '#fff0c2'],
      cookingHint: '치킨이 식기 전에 시원한 음료와 나란히 세팅해요.',
    },
    {
      id: 'han-tteokbokki-set',
      name: '매콤 반반 떡볶이 세트',
      description: '쫀득한 떡볶이에 바삭한 군만두를 곁들여 찍어 먹는 꿀조합 분식이에요.',
      requiredIngredients: ['tteokbokki', 'fried-dumpling'],
      minItems: 2,
      cookStyle: 'skillet',
      palette: ['#e54d42', '#e8aa5a', '#70b366'],
      cookingHint: '소스가 꾸덕해질 때 바삭한 군만두를 곁들여요.',
    },
    {
      id: 'han-gimbap-platter',
      name: '한강 야경 김밥 플래터',
      description: '참치 김밥과 따끈한 국물 라면을 함께 즐기는 든든한 한강 한 상이에요.',
      requiredIngredients: ['tuna-gimbap', 'han-noodle'],
      minItems: 2,
      cookStyle: 'bento',
      palette: ['#4a5568', '#f07148', '#f5cb52'],
      cookingHint: '김밥을 예쁘게 담고 따끈한 라면을 옆에 나란히 놓아요.',
    },
    {
      id: 'han-snack-table',
      name: '한강 편의점 모둠 한상',
      description: '한강 편의점과 배달존에서 둘이 고른 간식을 푸짐하게 차려낸 피크닉 한 상이에요.',
      minItems: 1,
      isBasic: true,
      cookStyle: 'platter',
      palette: ['#e88a4a', '#e55c4b', '#6cc98a'],
      cookingHint: '강바람 맞으며 나눠 먹기 좋게 먹음직스럽게 차려요.',
    },
  ],
}

// ---------------------------------------------------------------------------
// Stage 2: 바닷가 캠핑 (캠핑 저녁 — 기존 구현 100% 유지)
// ---------------------------------------------------------------------------
const beachCampConfig: StageCulinaryConfig = {
  stage: 2,
  placeName: '바닷가 캠핑',
  menuLabel: '캠핑 저녁',
  modalTitleSpot: '바닷가 재료 고르기',
  modalTitleBasket: '공용 바구니 & 저녁 요리',
  modalTitleTable: '캠핑장 식탁 기억',
  tableName: '캠핑 식탁',
  basketName: '공용 바구니',
  tablePos: CAMP_TABLE_POS,
  basketPos: CAMP_BASKET_POS,
  tableStyle: 'camp-table',
  cookTheme: {
    kind: 'fire',
    step1Title: '1단계 · 모닥불 세기 맞추기',
    step1Hint: '불꽃이 가운데 황금 구간에 왔을 때 눌러 주세요!',
    step1Action: '불 맞추기!',
    step1Success: '딱 좋은 황금빛 모닥불이에요! ✨',
    step1Retry: '조금만 더 가운데 노란 구간에 맞춰 눌러 주세요!',
    step2Title: '2단계 · 맛있게 뒤집고 볶기',
    step2Hint: '치익~ 고소한 향이 올라오도록 리듬감 있게 눌러 주세요!',
    step2ActiveHint: '치익~ 고소한 향이 퍼지고 있어요!',
    step2Action: '뒤집기 / 젓기!',
    step2Done: '노릇하게 완성됐어요!',
    step3Title: '3단계 · 캠핑 식탁에 플레이팅',
    step3Hint: '완성된 요리는 사라지지 않고 바닷가 캠핑장 식탁 위에 두 사람의 추억으로 놓여요.',
    step3Action: '식탁 위에 올려두기',
    trackGradient: 'linear-gradient(90deg, #98c5d9 0%, #f7cb65 50%, #e5634d 100%)',
  },
  spots: [
    {
      id: 'spot-seafood',
      name: '해변 통발',
      category: 'seafood',
      mapPosition: [2.18, -0.25],
      subtitle: '방금 파도 끝에서 건져 올린 싱싱한 해산물',
      ingredientIds: ['shrimp', 'clam'],
    },
    {
      id: 'spot-meat',
      name: '캠핑 아이스박스',
      category: 'meat',
      mapPosition: [-1.42, 0.35],
      subtitle: '숯불에 굽기 좋게 손질해 둔 캠핑 고기',
      ingredientIds: ['beef-skewer', 'sausage'],
    },
    {
      id: 'spot-veggie',
      name: '모래밭 채소 상자',
      category: 'veggie',
      mapPosition: [-1.32, 1.55],
      subtitle: '아삭하게 씻어 담아 온 제철 채소',
      ingredientIds: ['tomato', 'asparagus'],
    },
    {
      id: 'spot-spice',
      name: '모닥불 허브 바구니',
      category: 'spice',
      mapPosition: [1.35, 0.95],
      subtitle: '저녁 향기를 완성해 줄 허브와 갈릭 버터',
      ingredientIds: ['rosemary', 'garlic-butter'],
    },
  ],
  ingredients: [
    {
      id: 'shrimp',
      name: '통통한 새우',
      category: 'seafood',
      spotId: 'spot-seafood',
      accent: '#ff8a65',
      description: '노릇하게 구우면 달큰한 바다 향이 살아나요.',
    },
    {
      id: 'clam',
      name: '바지락 조개',
      category: 'seafood',
      spotId: 'spot-seafood',
      accent: '#82b6c9',
      description: '버터와 함께 끓이면 진한 국물이 우러나요.',
    },
    {
      id: 'beef-skewer',
      name: '소고기 꼬치',
      category: 'meat',
      spotId: 'spot-meat',
      accent: '#c85a48',
      description: '모닥불 위에서 육즙 가득 구워 먹는 별미예요.',
    },
    {
      id: 'sausage',
      name: '캠핑 소시지',
      category: 'meat',
      spotId: 'spot-meat',
      accent: '#d96b52',
      description: '칼집을 내어 구우면 톡 터지는 식감이 좋아요.',
    },
    {
      id: 'tomato',
      name: '방울토마토',
      category: 'veggie',
      spotId: 'spot-veggie',
      accent: '#f05a5b',
      description: '구웠을 때 새콤달콤한 과즙이 톡 터져요.',
    },
    {
      id: 'asparagus',
      name: '아스파라거스',
      category: 'veggie',
      spotId: 'spot-veggie',
      accent: '#76b95c',
      description: '버터 향을 머금으면 아삭하고 고소해요.',
    },
    {
      id: 'rosemary',
      name: '로즈마리 허브',
      category: 'spice',
      spotId: 'spot-spice',
      accent: '#5d9e6b',
      description: '고기나 해산물에 은은한 숲속 향을 더해 줘요.',
    },
    {
      id: 'garlic-butter',
      name: '갈릭 버터',
      category: 'spice',
      spotId: 'spot-spice',
      accent: '#f4c553',
      description: '캠핑 저녁의 치트키! 고소한 마늘 풍미가 가득해요.',
    },
  ],
  recipes: [
    {
      id: 'seafood-paella',
      name: '노을빛 해산물 파에야',
      description: '새우와 조개, 채소, 허브가 어우러진 바닷가 최고의 한 팬 저녁이에요.',
      requiredIngredients: ['shrimp', 'clam'],
      requiredCategories: ['veggie', 'spice'],
      minItems: 3,
      cookStyle: 'skillet',
      palette: ['#f5b942', '#ff7b54', '#6ba867'],
      cookingHint: '팬이 골고루 달궈지도록 불을 맞추고 재료 향을 끌어올려요.',
    },
    {
      id: 'gambas',
      name: '바닷가 감바스 알 아히요',
      description: '통통한 새우와 갈릭 버터가 보글보글 끓어오르는 따뜻한 스페인식 캠핑 요리예요.',
      requiredIngredients: ['shrimp', 'garlic-butter'],
      minItems: 2,
      cookStyle: 'skillet',
      palette: ['#ff8d5c', '#f7cf63', '#f05a5b'],
      cookingHint: '갈릭 버터가 타지 않게 황금빛 불 세기를 맞춰 주세요.',
    },
    {
      id: 'clam-butter-stew',
      name: '모닥불 조개 버터찜',
      description: '입을 톡 벌린 조개와 고소한 버터 국물이 밤바다 바람을 녹여 줘요.',
      requiredIngredients: ['clam', 'garlic-butter'],
      minItems: 2,
      cookStyle: 'pot',
      palette: ['#f5dc93', '#87b8c9', '#77b06d'],
      cookingHint: '냄비 뚜껑을 닫고 조개가 입을 벌릴 때까지 뭉근히 끓여요.',
    },
    {
      id: 'surf-and-turf-skewer',
      name: '해풍 직화 소고기 꼬치',
      description: '불향 입힌 소고기 꼬치와 구운 채소가 노을 아래에서 환상적으로 어울려요.',
      requiredIngredients: ['beef-skewer'],
      requiredCategories: ['veggie'],
      minItems: 2,
      cookStyle: 'skewer',
      palette: ['#b8503d', '#f05a5b', '#76b95c'],
      cookingHint: '겉면이 바삭해지도록 앞뒤로 리듬감 있게 뒤집어 주세요.',
    },
    {
      id: 'herb-sausage-grill',
      name: '캠프파이어 허브 소시지 구이',
      description: '로즈마리 향을 입혀 노릇하게 구운 소시지가 모닥불 옆 야식으로 딱이에요.',
      requiredIngredients: ['sausage', 'rosemary'],
      minItems: 2,
      cookStyle: 'skillet',
      palette: ['#d96b52', '#649e6b', '#f2c265'],
      cookingHint: '허브 향이 배어들도록 중불에서 천천히 굴려 구워요.',
    },
    {
      id: 'camp-platter',
      name: '둘만의 바닷가 모둠 플래터',
      description: '함께 고른 재료들을 정성껏 구워 한 접시에 담아낸 오늘 밤만의 특선 요리예요.',
      minItems: 1,
      isBasic: true,
      cookStyle: 'platter',
      palette: ['#e89c5a', '#f26d5b', '#7cb369'],
      cookingHint: '모든 재료가 고르게 익도록 정성껏 불을 맞추고 플레이팅해요.',
    },
  ],
}

// ---------------------------------------------------------------------------
// Stage 3: 해외 리조트 (리조트 다이닝 — 확장 스테이지용 프리셋)
// ---------------------------------------------------------------------------
const resortConfig: StageCulinaryConfig = {
  stage: 3,
  placeName: '해외 리조트',
  menuLabel: '리조트 다이닝',
  modalTitleSpot: '리조트 다이닝 재료 고르기',
  modalTitleBasket: '라탄 바구니 & 다이닝 준비',
  modalTitleTable: '선베드 테이블 기억',
  tableName: '선베드 사이드 테이블',
  basketName: '라탄 바구니',
  tablePos: [-0.08, -0.82],
  basketPos: [1.02, -0.74],
  tableStyle: 'resort-table',
  cookTheme: {
    kind: 'chill',
    step1Title: '1단계 · 얼음 · 토핑 밸런스 맞추기',
    step1Hint: '시원하게 반짝이는 황금 구간에 맞춰 토핑을 올려 주세요!',
    step1Action: '토핑 맞추기!',
    step1Success: '완벽한 리조트 밸런스예요! ❄️✨',
    step1Retry: '조금만 더 가운데 시원한 구간에 맞춰 눌러 주세요!',
    step2Title: '2단계 · 경쾌하게 쉐이킹 · 가니시',
    step2Hint: '시원한 리조트 향이 퍼지도록 톡톡 쉐이킹해 주세요!',
    step2ActiveHint: '찰랑~ 상큼한 트로피컬 향이 올라와요!',
    step2Action: '쉐이킹 / 가니시!',
    step2Done: '휴양지 감성 그대로 완성됐어요!',
    step3Title: '3단계 · 선베드 테이블에 서빙하기',
    step3Hint: '완성한 리조트 메뉴는 선베드 옆 테이블 위에 추억으로 남아요.',
    step3Action: '테이블 위에 올려두기',
    trackGradient: 'linear-gradient(90deg, #74d3e8 0%, #ffe07d 50%, #ff8fab 100%)',
  },
  spots: [
    {
      id: 'spot-resort-fruit',
      name: '열대과일 바구니',
      category: 'fruit',
      mapPosition: [2.1, -0.2],
      subtitle: '달콤하게 잘 익은 트로피컬 과일',
      ingredientIds: ['mango', 'coconut'],
    },
    {
      id: 'spot-resort-bar',
      name: '미니 바',
      category: 'drink',
      mapPosition: [1.35, 0.95],
      subtitle: '시원한 얼음과 상큼한 시트러스 시럽',
      ingredientIds: ['lime-mint', 'tropical-syrup'],
    },
    {
      id: 'spot-resort-grill',
      name: '해산물 그릴',
      category: 'seafood',
      mapPosition: [-1.42, 0.35],
      subtitle: '버터에 구워 향긋한 리조트 씨푸드',
      ingredientIds: ['lobster', 'lemon-butter'],
    },
    {
      id: 'spot-resort-brunch',
      name: '브런치 카트',
      category: 'bakery',
      mapPosition: [-1.32, 1.55],
      subtitle: '폭신한 팬케이크와 달콤한 시럽',
      ingredientIds: ['pancake-mix', 'maple-berry'],
    },
  ],
  ingredients: [
    {
      id: 'mango',
      name: '애플망고',
      category: 'fruit',
      spotId: 'spot-resort-fruit',
      accent: '#ffb703',
      description: '진하고 달콤한 휴양지 대표 열대과일이에요.',
    },
    {
      id: 'coconut',
      name: '코코넛 밀크',
      category: 'fruit',
      spotId: 'spot-resort-fruit',
      accent: '#f7f1e3',
      description: '부드럽고 고소한 남국의 풍미를 더해 줘요.',
    },
    {
      id: 'lime-mint',
      name: '라임 & 민트',
      category: 'drink',
      spotId: 'spot-resort-bar',
      accent: '#52b788',
      description: '청량한 향기로 목테일을 상쾌하게 완성해요.',
    },
    {
      id: 'tropical-syrup',
      name: '선셋 시럽',
      category: 'drink',
      spotId: 'spot-resort-bar',
      accent: '#ff758f',
      description: '노을빛 그라데이션을 만들어 주는 달콤한 시럽이에요.',
    },
    {
      id: 'lobster',
      name: '그릴 랍스터',
      category: 'seafood',
      spotId: 'spot-resort-grill',
      accent: '#e76f51',
      description: '탱글한 식감이 일품인 리조트 시그니처 해산물이에요.',
    },
    {
      id: 'lemon-butter',
      name: '레몬 버터',
      category: 'spice',
      spotId: 'spot-resort-grill',
      accent: '#f9dc5c',
      description: '상큼한 레몬 향이 해산물의 풍미를 살려 줘요.',
    },
    {
      id: 'pancake-mix',
      name: '수플레 팬케이크',
      category: 'bakery',
      spotId: 'spot-resort-brunch',
      accent: '#f4c078',
      description: '입안에서 사르르 녹는 폭신한 브런치 팬케이크예요.',
    },
    {
      id: 'maple-berry',
      name: '메이플 베리',
      category: 'fruit',
      spotId: 'spot-resort-brunch',
      accent: '#c94c6b',
      description: '달콤한 메이플 시럽과 베리 토핑의 조화예요.',
    },
  ],
  recipes: [
    {
      id: 'resort-mango-parfait',
      name: '애플망고 빙수 파르페',
      description: '달콤한 망고와 부드러운 코코넛이 어우러진 시원한 휴양지 디저트예요.',
      requiredIngredients: ['mango', 'coconut'],
      minItems: 2,
      cookStyle: 'tart',
      palette: ['#ffb703', '#fff7e6', '#52b788'],
      cookingHint: '망고 조각을 층층이 올리고 시원하게 마무리해요.',
    },
    {
      id: 'resort-mocktail',
      name: '선셋 트로피컬 목테일',
      description: '노을빛 시럽과 라임·민트가 청량하게 어우러진 리조트 웰컴 드링크예요.',
      requiredIngredients: ['lime-mint', 'tropical-syrup'],
      minItems: 2,
      cookStyle: 'drink',
      palette: ['#ff758f', '#ffb703', '#52b788'],
      cookingHint: '얼음 위로 선셋 컬러가 예쁘게 퍼지도록 쉐이킹해요.',
    },
    {
      id: 'resort-lobster-platter',
      name: '레몬버터 랍스터 플래터',
      description: '탱글하게 구운 랍스터에 상큼한 레몬 버터를 듬뿍 올린 만찬이에요.',
      requiredIngredients: ['lobster', 'lemon-butter'],
      minItems: 2,
      cookStyle: 'platter',
      palette: ['#e76f51', '#f9dc5c', '#52b788'],
      cookingHint: '레몬 버터가 촉촉하게 스며들도록 예쁘게 플레이팅해요.',
    },
    {
      id: 'resort-brunch-pancake',
      name: '리조트 브런치 팬케이크',
      description: '폭신한 수플레 팬케이크에 과일과 시럽을 듬뿍 올린 여유로운 브런치예요.',
      requiredIngredients: ['pancake-mix'],
      requiredCategories: ['fruit'],
      minItems: 2,
      cookStyle: 'tart',
      palette: ['#f4c078', '#c94c6b', '#fff5dc'],
      cookingHint: '팬케이크가 무너지지 않게 과일을 살짝 올려 완성해요.',
    },
    {
      id: 'resort-signature-platter',
      name: '리조트 시그니처 다이닝',
      description: '둘만의 휴양지에서 고른 재료로 정성껏 차려낸 오늘의 리조트 플레이트예요.',
      minItems: 1,
      isBasic: true,
      cookStyle: 'platter',
      palette: ['#ffb703', '#ff758f', '#52b788'],
      cookingHint: '선베드 옆 테이블에 어울리게 화사하게 플레이팅해요.',
    },
  ],
}

export const stageCulinaryConfigs: Record<number, StageCulinaryConfig> = {
  0: parkConfig,
  1: hanRiverConfig,
  2: beachCampConfig,
  3: resortConfig,
}

export function getStageCulinary(stage: number): StageCulinaryConfig {
  return stageCulinaryConfigs[stage] ?? beachCampConfig
}

// Backwards-compatible exports (defaulting to stage 2 beach camp + global lookup helpers)
export const ingredientSpots: IngredientSpot[] = beachCampConfig.spots
export const ingredients: Ingredient[] = beachCampConfig.ingredients
export const recipes: Recipe[] = beachCampConfig.recipes

const allConfigs = Object.values(stageCulinaryConfigs)
const allSpotsList = allConfigs.flatMap((c) => c.spots)
const allIngredientsList = allConfigs.flatMap((c) => c.ingredients)
const allRecipesList = allConfigs.flatMap((c) => c.recipes)

export const ingredientById = (id: string) => allIngredientsList.find((item) => item.id === id)
export const spotById = (id: string) => allSpotsList.find((spot) => spot.id === id)
export const recipeById = (id: string) => allRecipesList.find((recipe) => recipe.id === id)

export function emptyBasketState(): BasketState {
  return {
    items: [],
    pickedBy: null,
    note: '',
    updatedAt: 0,
    status: 'picking',
  }
}

export function emptyCampDinnerState(): CampDinnerState {
  const b2 = emptyBasketState()
  return {
    basket: b2,
    baskets: { 0: emptyBasketState(), 1: emptyBasketState(), 2: b2 },
    dishes: [],
    version: 0,
  }
}

export function basketForStage(state: CampDinnerState, stage: number): BasketState {
  return state.baskets?.[stage] ?? (stage === CAMP_STAGE ? state.basket : emptyBasketState())
}

export function dishesForStage(state: CampDinnerState, stage: number): TableDishMemory[] {
  return state.dishes.filter((d) => (d.stage ?? CAMP_STAGE) === stage)
}

function withStageBasket(state: CampDinnerState, stage: number, nextBasket: BasketState): CampDinnerState {
  const baskets = { ...(state.baskets ?? {}), [stage]: nextBasket }
  return {
    ...state,
    baskets,
    basket: stage === CAMP_STAGE ? nextBasket : (baskets[CAMP_STAGE] ?? state.basket),
    version: state.version + 1,
  }
}

export function matchRecipes(itemIds: string[], stage: number = CAMP_STAGE): Recipe[] {
  const config = getStageCulinary(stage)
  const stageIngIds = new Set(config.ingredients.map((i) => i.id))
  const valid = itemIds.filter((id) => stageIngIds.has(id) && !!ingredientById(id))
  if (valid.length === 0) return []
  const set = new Set(valid)
  const categories = new Set(valid.map((id) => ingredientById(id)!.category))
  const matched = config.recipes.filter((recipe) => {
    if (valid.length < recipe.minItems) return false
    if (recipe.requiredIngredients && !recipe.requiredIngredients.every((req) => set.has(req))) {
      return false
    }
    if (recipe.requiredCategories && !recipe.requiredCategories.every((cat) => categories.has(cat))) {
      return false
    }
    return true
  })
  return matched.sort((a, b) => Number(!!a.isBasic) - Number(!!b.isBasic))
}

export function addIngredient(
  state: CampDinnerState,
  ingredientId: string,
  role: Role,
  now: number,
  stage: number = CAMP_STAGE,
): CampDinnerState {
  const config = getStageCulinary(stage)
  if (!config.ingredients.some((i) => i.id === ingredientId)) throw Error('재료를 다시 선택해 주세요.')
  const currentBasket = basketForStage(state, stage)
  if (currentBasket.items.length >= MAX_BASKET_ITEMS) {
    throw Error(`바구니에는 최대 ${MAX_BASKET_ITEMS}개까지 담을 수 있어요.`)
  }
  const nextBasket: BasketState = {
    ...currentBasket,
    items: [...currentBasket.items, ingredientId],
    pickedBy: role,
    updatedAt: now,
    status: 'picking',
  }
  return withStageBasket(state, stage, nextBasket)
}

export function removeIngredient(
  state: CampDinnerState,
  index: number,
  role: Role,
  now: number,
  stage: number = CAMP_STAGE,
): CampDinnerState {
  const currentBasket = basketForStage(state, stage)
  if (index < 0 || index >= currentBasket.items.length) return state
  const nextItems = currentBasket.items.filter((_, i) => i !== index)
  const nextBasket: BasketState = {
    items: nextItems,
    pickedBy: nextItems.length ? (currentBasket.pickedBy ?? role) : null,
    note: nextItems.length ? currentBasket.note : '',
    updatedAt: now,
    status: 'picking',
  }
  return withStageBasket(state, stage, nextBasket)
}

export function leaveBasketForPartner(
  state: CampDinnerState,
  role: Role,
  note: string,
  now: number,
  stage: number = CAMP_STAGE,
): CampDinnerState {
  const currentBasket = basketForStage(state, stage)
  if (currentBasket.items.length === 0) throw Error('먼저 재료를 하나 이상 바구니에 담아 주세요.')
  const trimmed = note.trim().slice(0, BASKET_NOTE_LIMIT)
  const nextBasket: BasketState = {
    ...currentBasket,
    pickedBy: role,
    note: trimmed,
    updatedAt: now,
    status: 'ready_to_cook',
  }
  return withStageBasket(state, stage, nextBasket)
}

export function markCooking(
  state: CampDinnerState,
  now: number,
  stage: number = CAMP_STAGE,
): CampDinnerState {
  const currentBasket = basketForStage(state, stage)
  if (currentBasket.items.length === 0) throw Error('바구니에 재료가 없어요.')
  const nextBasket: BasketState = {
    ...currentBasket,
    status: 'cooking',
    updatedAt: now,
  }
  return withStageBasket(state, stage, nextBasket)
}

export function completeCooking(
  state: CampDinnerState,
  recipeId: string,
  cookedBy: Role,
  now: number,
  idFactory: () => string = () => crypto.randomUUID(),
  customName?: string,
  stage: number = CAMP_STAGE,
): { state: CampDinnerState; dish: TableDishMemory } {
  const currentBasket = basketForStage(state, stage)
  if (currentBasket.items.length === 0) throw Error('요리할 재료가 바구니에 없어요.')
  const unlocked = matchRecipes(currentBasket.items, stage)
  const recipe = unlocked.find((r) => r.id === recipeId)
  if (!recipe) throw Error('현재 바구니 재료로는 이 요리를 만들 수 없어요.')
  const trimmedName = typeof customName === 'string' ? customName.trim().slice(0, DISH_NAME_LIMIT) : ''

  // Pick the first free slot on this stage's 6-slot table, or rotate the oldest occupied slot.
  const currentOnTable = visibleTableDishes(state.dishes, stage)
  const usedSlots = new Set(currentOnTable.map((d) => d.tableSlotIndex))
  let tableSlotIndex = -1
  for (let i = 0; i < TABLE_SLOTS; i++) {
    if (!usedSlots.has(i)) {
      tableSlotIndex = i
      break
    }
  }
  if (tableSlotIndex < 0) {
    const oldest = currentOnTable[currentOnTable.length - 1]
    tableSlotIndex = oldest ? oldest.tableSlotIndex : dishesForStage(state, stage).length % TABLE_SLOTS
  }

  const dish: TableDishMemory = {
    id: idFactory(),
    stage,
    recipeId: recipe.id,
    dishName: trimmedName || recipe.name,
    ingredientsUsed: [...currentBasket.items],
    pickedBy: currentBasket.pickedBy ?? cookedBy,
    cookedBy,
    cookedAt: now,
    note: currentBasket.note || undefined,
    tableSlotIndex,
    onTable: true,
    reviews: [],
  }
  const updatedDishes = state.dishes.map((d) =>
    (d.stage ?? CAMP_STAGE) === stage && d.onTable !== false && d.tableSlotIndex === tableSlotIndex
      ? { ...d, onTable: false }
      : d,
  )
  const resetBasket = emptyBasketState()
  const baskets = { ...(state.baskets ?? {}), [stage]: resetBasket }
  const nextState: CampDinnerState = {
    basket: stage === CAMP_STAGE ? resetBasket : (baskets[CAMP_STAGE] ?? state.basket),
    baskets,
    dishes: [dish, ...updatedDishes],
    version: state.version + 1,
  }
  return { state: nextState, dish }
}

export function addDishReview(
  state: CampDinnerState,
  dishId: string,
  author: Role,
  text: string,
  emoji: string | undefined,
  now: number,
  idFactory: () => string = () => crypto.randomUUID(),
): CampDinnerState {
  const trimmed = text.trim().slice(0, REVIEW_TEXT_LIMIT)
  const safeEmoji = emoji && (REVIEW_EMOJIS as readonly string[]).includes(emoji) ? emoji : undefined
  if (!trimmed && !safeEmoji) throw Error('시식평이나 이모지 반응을 남겨 주세요.')
  if (!state.dishes.some((d) => d.id === dishId)) throw Error('요리 기록을 찾을 수 없어요.')
  const review: DishReview = {
    id: idFactory(),
    author,
    text: trimmed,
    emoji: safeEmoji,
    createdAt: new Date(now).toISOString(),
  }
  return {
    ...state,
    dishes: state.dishes.map((d) =>
      d.id === dishId ? { ...d, reviews: [...(d.reviews ?? []), review] } : d,
    ),
    version: state.version + 1,
  }
}

export function swapDishToTable(
  state: CampDinnerState,
  dishId: string,
  targetSlotIndex?: number,
): CampDinnerState {
  const target = state.dishes.find((d) => d.id === dishId)
  if (!target) throw Error('식탁에 올릴 요리를 찾을 수 없어요.')
  const stage = target.stage ?? CAMP_STAGE
  if (target.onTable !== false && (targetSlotIndex === undefined || target.tableSlotIndex === targetSlotIndex)) {
    return state
  }
  const currentOnTable = visibleTableDishes(state.dishes, stage)
  let slot =
    typeof targetSlotIndex === 'number' && Number.isInteger(targetSlotIndex)
      ? ((targetSlotIndex % TABLE_SLOTS) + TABLE_SLOTS) % TABLE_SLOTS
      : target.tableSlotIndex
  if (targetSlotIndex === undefined && currentOnTable.length < TABLE_SLOTS) {
    const used = new Set(currentOnTable.map((d) => d.tableSlotIndex))
    for (let i = 0; i < TABLE_SLOTS; i++) {
      if (!used.has(i)) {
        slot = i
        break
      }
    }
  }
  return {
    ...state,
    dishes: state.dishes.map((d) => {
      if (d.id === dishId) return { ...d, onTable: true, tableSlotIndex: slot }
      if ((d.stage ?? CAMP_STAGE) === stage && d.onTable !== false && d.tableSlotIndex === slot) {
        return { ...d, onTable: false }
      }
      return d
    }),
    version: state.version + 1,
  }
}

function sanitizeBasket(b: unknown, stage: number): BasketState {
  if (!b || typeof b !== 'object') return emptyBasketState()
  const raw = b as Partial<BasketState>
  const validIds = new Set(getStageCulinary(stage).ingredients.map((i) => i.id))
  const items = Array.isArray(raw.items)
    ? raw.items.filter((id): id is string => typeof id === 'string' && validIds.has(id)).slice(0, MAX_BASKET_ITEMS)
    : []
  const pickedBy: Role | null = raw.pickedBy === 0 || raw.pickedBy === 1 ? raw.pickedBy : null
  const status: BasketStatus =
    items.length === 0
      ? 'picking'
      : raw.status === 'ready_to_cook' || raw.status === 'cooking'
        ? raw.status
        : 'picking'
  const note = typeof raw.note === 'string' ? raw.note.slice(0, BASKET_NOTE_LIMIT) : ''
  const updatedAt = typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0
  return { items, pickedBy, note, updatedAt, status }
}

export function sanitizeCampDinnerState(raw: unknown): CampDinnerState {
  if (!raw || typeof raw !== 'object') return emptyCampDinnerState()
  const obj = raw as Partial<CampDinnerState>
  const baskets: Record<number, BasketState> = {}
  if (obj.baskets && typeof obj.baskets === 'object') {
    for (const [k, v] of Object.entries(obj.baskets)) {
      const stageNum = Number(k)
      if (Number.isInteger(stageNum) && stageCulinaryConfigs[stageNum]) {
        baskets[stageNum] = sanitizeBasket(v, stageNum)
      }
    }
  }
  // Legacy single-basket migration -> stage 2 (바닷가 캠핑)
  if (!baskets[CAMP_STAGE] && obj.basket) {
    baskets[CAMP_STAGE] = sanitizeBasket(obj.basket, CAMP_STAGE)
  }
  for (const s of [0, 1, 2]) {
    baskets[s] ??= emptyBasketState()
  }

  const dishes: TableDishMemory[] = Array.isArray(obj.dishes)
    ? obj.dishes
        .filter((d): d is TableDishMemory => {
          return (
            !!d &&
            typeof d.id === 'string' &&
            typeof d.recipeId === 'string' &&
            typeof d.dishName === 'string' &&
            Array.isArray(d.ingredientsUsed) &&
            (d.pickedBy === 0 || d.pickedBy === 1) &&
            (d.cookedBy === 0 || d.cookedBy === 1) &&
            typeof d.cookedAt === 'number' &&
            Number.isFinite(d.cookedAt)
          )
        })
        .map((d, idx) => ({
          id: d.id,
          stage:
            typeof d.stage === 'number' && Number.isInteger(d.stage) && stageCulinaryConfigs[d.stage]
              ? d.stage
              : CAMP_STAGE,
          recipeId: d.recipeId,
          dishName: d.dishName.slice(0, DISH_NAME_LIMIT),
          ingredientsUsed: d.ingredientsUsed.filter((id) => typeof id === 'string' && !!ingredientById(id)),
          pickedBy: d.pickedBy,
          cookedBy: d.cookedBy,
          cookedAt: d.cookedAt,
          note: typeof d.note === 'string' && d.note.trim() ? d.note.slice(0, BASKET_NOTE_LIMIT) : undefined,
          tableSlotIndex:
            typeof d.tableSlotIndex === 'number' && Number.isInteger(d.tableSlotIndex)
              ? ((d.tableSlotIndex % TABLE_SLOTS) + TABLE_SLOTS) % TABLE_SLOTS
              : idx % TABLE_SLOTS,
          onTable: typeof d.onTable === 'boolean' ? d.onTable : undefined,
          reviews: Array.isArray(d.reviews)
            ? d.reviews
                .filter(
                  (r): r is DishReview =>
                    !!r &&
                    typeof r.id === 'string' &&
                    (r.author === 0 || r.author === 1) &&
                    typeof r.text === 'string' &&
                    typeof r.createdAt === 'string',
                )
                .map((r) => ({
                  id: r.id,
                  author: r.author,
                  text: r.text.slice(0, REVIEW_TEXT_LIMIT),
                  emoji:
                    typeof r.emoji === 'string' && (REVIEW_EMOJIS as readonly string[]).includes(r.emoji)
                      ? r.emoji
                      : undefined,
                  createdAt: r.createdAt,
                }))
            : [],
        }))
    : []

  const version =
    typeof obj.version === 'number' && Number.isSafeInteger(obj.version) && obj.version >= 0 ? obj.version : 0
  return {
    basket: baskets[CAMP_STAGE],
    baskets,
    dishes,
    version,
  }
}

export function visibleTableDishes(dishes: TableDishMemory[], stage?: number): TableDishMemory[] {
  const bySlot = new Map<number, TableDishMemory>()
  for (const dish of dishes) {
    if (stage !== undefined && (dish.stage ?? CAMP_STAGE) !== stage) continue
    if (dish.onTable === false) continue
    if (!bySlot.has(dish.tableSlotIndex)) {
      bySlot.set(dish.tableSlotIndex, dish)
    }
  }
  return Array.from(bySlot.values())
}

export function albumDishes(dishes: TableDishMemory[], stage?: number): TableDishMemory[] {
  if (stage !== undefined) {
    const shown = new Set(visibleTableDishes(dishes, stage).map((d) => d.id))
    return dishes.filter((d) => (d.stage ?? CAMP_STAGE) === stage && !shown.has(d.id))
  }
  // Across all stages: return every dish that is archived OR allow viewing full cross-stage archive.
  const shownByStage = new Set<string>()
  for (const s of Object.keys(stageCulinaryConfigs).map(Number)) {
    for (const d of visibleTableDishes(dishes, s)) shownByStage.add(d.id)
  }
  return dishes.filter((d) => !shownByStage.has(d.id))
}

export function dishDiaryEntry(profiles: Profiles, dish: TableDishMemory, author: Role, day: string): Entry {
  const config = getStageCulinary(dish.stage ?? CAMP_STAGE)
  const ingNames = dish.ingredientsUsed
    .map((id) => ingredientById(id)?.name)
    .filter(Boolean)
    .join(', ')
  const lines = [
    `🍽️ ${config.placeName}에서 '${dish.dishName}'을(를) 함께 차렸어요.`,
    `재료 고르기 · ${roleDisplayName(profiles, dish.pickedBy)}   준비 · ${roleDisplayName(profiles, dish.cookedBy)}`,
  ]
  if (ingNames) lines.push(`재료 · ${ingNames}`)
  if (dish.note) lines.push(`바구니 메모 · “${dish.note}”`)
  const reviews = dish.reviews ?? []
  if (reviews.length > 0) {
    lines.push(
      ...reviews.slice(-2).map((r) => {
        const prefix = r.emoji ? `${r.emoji} ` : ''
        return `${roleDisplayName(profiles, r.author)}의 한마디 · ${prefix}${r.text || '맛있게 먹었어요!'}`
      }),
    )
  }
  return {
    id: '',
    kind: '일기',
    author,
    day,
    time: '',
    text: lines.join('\n').slice(0, 1750),
  }
}

export function formatDinnerTime(timestamp: number): string {
  const d = new Date(timestamp)
  if (!Number.isFinite(d.getTime())) return ''
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const hours = d.getHours()
  const period = hours < 12 ? '오전' : '오후'
  const hour12 = hours % 12 || 12
  const minute = String(d.getMinutes()).padStart(2, '0')
  return `${year}.${month}.${day} ${period} ${hour12}:${minute}`
}

export function roleDisplayName(profiles: Profiles, role: Role): string {
  return profiles[role]?.nickname || (role === 0 ? '유저 A' : '유저 B')
}
