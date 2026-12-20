import type { Entry, Point, Profiles, Role } from '../pair.ts'
import { parkConfig } from './park.ts'
import { hanRiverConfig } from './hanRiver.ts'
import { beachCampConfig } from './beachCamp.ts'
import { resortConfig } from './resort.ts'
export { CAMP_TABLE_POS, CAMP_BASKET_POS } from './beachCamp.ts'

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
