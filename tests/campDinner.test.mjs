import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { unlinkSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { createPairService } from '../server/pair.ts'
import {
  CAMP_STAGE,
  MAX_BASKET_ITEMS,
  TABLE_SLOTS,
  addDishReview,
  addIngredient,
  albumDishes,
  basketForStage,
  completeCooking,
  dishDiaryEntry,
  dishesForStage,
  emptyCampDinnerState,
  getStageCulinary,
  leaveBasketForPartner,
  markCooking,
  matchRecipes,
  removeIngredient,
  sanitizeCampDinnerState,
  swapDishToTable,
  visibleTableDishes,
} from '../src/cooking/campDinner.ts'
import { defaultProfiles, validEntry } from '../src/pair.ts'

test('recipe matching unlocks combination recipes plus basic platter', () => {
  assert.deepEqual(matchRecipes([]), [])

  const gambasUnlocked = matchRecipes(['shrimp', 'garlic-butter'])
  assert.equal(gambasUnlocked[0].id, 'gambas')
  assert.ok(gambasUnlocked.some((r) => r.id === 'camp-platter' && r.isBasic))

  const paellaUnlocked = matchRecipes(['shrimp', 'clam', 'tomato', 'rosemary'])
  assert.equal(paellaUnlocked[0].id, 'seafood-paella')

  const skewerUnlocked = matchRecipes(['beef-skewer', 'asparagus'])
  assert.ok(skewerUnlocked.some((r) => r.id === 'surf-and-turf-skewer'))
})

test('local cooperative flow preserves picker, cooker, ingredients, memo and table slots', () => {
  let state = emptyCampDinnerState()
  const t1 = Date.parse('2026-12-14T10:00:00Z')
  const t2 = Date.parse('2026-12-14T10:05:00Z')
  const t3 = Date.parse('2026-12-14T10:12:00Z')

  // Player A (role 0) picks ingredients and leaves basket with memo
  state = addIngredient(state, 'shrimp', 0, t1)
  state = addIngredient(state, 'garlic-butter', 0, t1 + 100)
  state = addIngredient(state, 'tomato', 0, t1 + 200)
  state = removeIngredient(state, 2, 0, t1 + 300)
  assert.deepEqual(state.basket.items, ['shrimp', 'garlic-butter'])

  state = leaveBasketForPartner(state, 0, '  바닷가에서 감바스 먹자!  ', t2)
  assert.equal(state.basket.status, 'ready_to_cook')
  assert.equal(state.basket.pickedBy, 0)
  assert.equal(state.basket.note, '바닷가에서 감바스 먹자!')

  // Player B (role 1) starts and finishes cooking
  state = markCooking(state, t3 - 1000)
  assert.equal(state.basket.status, 'cooking')

  const { state: afterCook, dish } = completeCooking(state, 'gambas', 1, t3, () => 'dish-1')
  assert.equal(afterCook.basket.items.length, 0)
  assert.equal(afterCook.basket.status, 'picking')
  assert.equal(dish.recipeId, 'gambas')
  assert.equal(dish.pickedBy, 0)
  assert.equal(dish.cookedBy, 1)
  assert.deepEqual(dish.ingredientsUsed, ['shrimp', 'garlic-butter'])
  assert.equal(dish.note, '바닷가에서 감바스 먹자!')
  assert.equal(dish.cookedAt, t3)
  assert.equal(dish.tableSlotIndex, 0)

  // Round-trip through JSON & sanitizer (simulating reload)
  const restored = sanitizeCampDinnerState(JSON.parse(JSON.stringify(afterCook)))
  assert.equal(restored.dishes.length, 1)
  assert.equal(restored.dishes[0].dishName, dish.dishName)
  assert.equal(visibleTableDishes(restored.dishes).length, 1)

  // Basket capacity guard
  let full = emptyCampDinnerState()
  for (let i = 0; i < MAX_BASKET_ITEMS; i++) {
    full = addIngredient(full, 'shrimp', 0, t1 + i)
  }
  assert.throws(() => addIngredient(full, 'clam', 0, t1 + 10))
})

test('pair SQLite service syncs camp dinner both live and asynchronously across restarts', () => {
  const path = join(tmpdir(), randomUUID() + '.sqlite')
  let room = createPairService(path)
  try {
    const run = (token, action = 'sync', data = {}) => room.execute({ token, stage: 2, action, ...data })
    const a = run(null, 'create', { role: 0 }).token
    const b = run(null, 'join', { code: run(a).invite }).token

    // Player A picks ingredients and leaves basket (even without both walking live)
    run(a, 'campPick', { ingredientId: 'clam' })
    run(a, 'campPick', { ingredientId: 'garlic-butter' })
    const left = run(a, 'campLeaveBasket', { note: '조개 버터찜 부탁해!' })
    assert.equal(left.campDinner.basket.status, 'ready_to_cook')
    assert.deepEqual(left.campDinner.basket.items, ['clam', 'garlic-butter'])

    // Simulate server restart / asynchronous reconnection later
    room.close()
    room = createPairService(path)

    const bSync = room.execute({ token: b, stage: 2, action: 'sync' })
    assert.equal(bSync.campDinner.basket.status, 'ready_to_cook')
    assert.equal(bSync.campDinner.basket.pickedBy, 0)
    assert.equal(bSync.campDinner.basket.note, '조개 버터찜 부탁해!')

    // Player B cooks the dish
    room.execute({ token: b, stage: 2, action: 'campCookStart' })
    const finished = room.execute({ token: b, stage: 2, action: 'campCookFinish', recipeId: 'clam-butter-stew' })
    assert.equal(finished.campDinner.basket.items.length, 0)
    assert.equal(finished.campDinner.dishes.length, 1)
    assert.equal(finished.campDinner.dishes[0].pickedBy, 0)
    assert.equal(finished.campDinner.dishes[0].cookedBy, 1)

    // Player A sees the completed dish on the table on next sync
    const aSync = room.execute({ token: a, stage: 2, action: 'sync' })
    assert.equal(aSync.campDinner.dishes.length, 1)
    assert.equal(aSync.campDinner.dishes[0].dishName, '모닥불 조개 버터찜')
    assert.equal(aSync.campDinner.dishes[0].note, '조개 버터찜 부탁해!')

    // Both players add tasting reviews and persist across server restart
    const dishId = aSync.campDinner.dishes[0].id
    room.execute({ token: a, stage: 2, action: 'campAddReview', dishId, reviewText: '국물이 정말 시원해!', emoji: '😋' })
    room.execute({ token: b, stage: 2, action: 'campAddReview', dishId, reviewText: '다음에 또 해먹자', emoji: '💛' })
    room.close()
    room = createPairService(path)
    const afterReview = room.execute({ token: a, stage: 2, action: 'sync' })
    assert.equal(afterReview.campDinner.dishes[0].reviews.length, 2)
    assert.equal(afterReview.campDinner.dishes[0].reviews[0].emoji, '😋')
    assert.equal(afterReview.campDinner.dishes[0].reviews[1].text, '다음에 또 해먹자')
  } finally {
    room.close()
    try {
      unlinkSync(path)
    } catch {
      /* ignore cleanup */
    }
  }
})

test('custom dish name, tasting reviews, diary entry, and 6-slot overflow album swap', () => {
  let state = emptyCampDinnerState()
  const baseTime = Date.parse('2026-12-14T11:00:00Z')

  // Cook 7 dishes so the 7th displaces slot 0 into the past album without deleting it
  for (let i = 0; i < TABLE_SLOTS + 1; i++) {
    state = addIngredient(state, 'shrimp', 0, baseTime + i * 1000)
    state = addIngredient(state, 'garlic-butter', 0, baseTime + i * 1000 + 10)
    const customName = i === 0 ? '  우리 첫 바닷가 감바스  ' : undefined
    const res = completeCooking(state, 'gambas', 1, baseTime + i * 1000 + 20, () => `dish-${i}`, customName)
    state = res.state
  }

  assert.equal(state.dishes.length, TABLE_SLOTS + 1)
  assert.equal(visibleTableDishes(state.dishes).length, TABLE_SLOTS)
  const archived = albumDishes(state.dishes)
  assert.equal(archived.length, 1)
  assert.equal(archived[0].id, 'dish-0')
  assert.equal(archived[0].dishName, '우리 첫 바닷가 감바스')

  // Add tasting reviews and generate a valid Diary entry
  state = addDishReview(state, 'dish-0', 0, '노을 보며 먹어서 최고였어', '🌊', baseTime + 90000, () => 'rev-1')
  const reviewedDish = state.dishes.find((d) => d.id === 'dish-0')
  assert.equal(reviewedDish.reviews.length, 1)
  const entry = dishDiaryEntry(defaultProfiles(), reviewedDish, 0, '2026.12.14')
  assert.ok(validEntry(entry))
  assert.match(entry.text, /우리 첫 바닷가 감바스/)
  assert.match(entry.text, /노을 보며 먹어서 최고였어/)

  // Swap archived dish-0 back onto the table (displacing current occupant of slot 0)
  state = swapDishToTable(state, 'dish-0', 0)
  const onTableIds = visibleTableDishes(state.dishes).map((d) => d.id)
  assert.ok(onTableIds.includes('dish-0'))
  assert.equal(onTableIds.length, TABLE_SLOTS)
  assert.equal(albumDishes(state.dishes).length, 1)

  // Verify persistence round-trip through sanitizer
  const restored = sanitizeCampDinnerState(JSON.parse(JSON.stringify(state)))
  assert.equal(visibleTableDishes(restored.dishes).length, TABLE_SLOTS)
  assert.ok(visibleTableDishes(restored.dishes).some((d) => d.id === 'dish-0'))
  assert.equal(restored.dishes.find((d) => d.id === 'dish-0').reviews.length, 1)
})

test('pair SQLite service persists custom dish name and 6-slot album swap across restarts', () => {
  const path = join(tmpdir(), randomUUID() + '.sqlite')
  let room = createPairService(path)
  try {
    const run = (token, action = 'sync', data = {}) => room.execute({ token, stage: 2, action, ...data })
    const a = run(null, 'create', { role: 0 }).token
    const b = run(null, 'join', { code: run(a).invite }).token

    let firstDishId = ''
    for (let i = 0; i < TABLE_SLOTS + 1; i++) {
      run(a, 'campPick', { ingredientId: 'shrimp' })
      run(a, 'campPick', { ingredientId: 'garlic-butter' })
      const done = run(b, 'campCookFinish', {
        recipeId: 'gambas',
        customName: i === 0 ? '둘만의 첫 저녁' : `저녁 #${i + 1}`,
      })
      if (i === 0) firstDishId = done.campDinner.dishes[0].id
    }

    // First dish is now archived in the album; swap it back onto slot 0
    run(a, 'campSwapTableDish', { dishId: firstDishId, slotIndex: 0 })

    room.close()
    room = createPairService(path)
    const synced = room.execute({ token: b, stage: 2, action: 'sync' })
    assert.equal(synced.campDinner.dishes.length, TABLE_SLOTS + 1)
    const visible = visibleTableDishes(synced.campDinner.dishes)
    assert.equal(visible.length, TABLE_SLOTS)
    const restoredFirst = visible.find((d) => d.id === firstDishId)
    assert.ok(restoredFirst)
    assert.equal(restoredFirst.dishName, '둘만의 첫 저녁')
  } finally {
    room.close()
    try {
      unlinkSync(path)
    } catch {
      /* ignore cleanup */
    }
  }
})

test('stage-isolated baskets, exclusive recipes, and legacy localStorage migration to stage 2', () => {
  // Legacy localStorage payload (no baskets map, no dish.stage)
  const legacyPayload = {
    basket: {
      items: ['shrimp', 'garlic-butter'],
      pickedBy: 0,
      note: '기존 바닷가 메모',
      updatedAt: 1000,
      status: 'ready_to_cook',
    },
    dishes: [
      {
        id: 'legacy-dish',
        recipeId: 'gambas',
        dishName: '기존 감바스',
        ingredientsUsed: ['shrimp', 'garlic-butter'],
        pickedBy: 0,
        cookedBy: 1,
        cookedAt: 2000,
        tableSlotIndex: 0,
      },
    ],
    version: 3,
  }
  let state = sanitizeCampDinnerState(legacyPayload)
  assert.deepEqual(basketForStage(state, CAMP_STAGE).items, ['shrimp', 'garlic-butter'])
  assert.deepEqual(basketForStage(state, 0).items, [])
  assert.equal(state.dishes[0].stage, CAMP_STAGE)

  // Park (stage 0) exclusive ingredients & recipes
  assert.throws(() => addIngredient(state, 'shrimp', 0, 3000, 0))
  state = addIngredient(state, 'strawberry', 0, 3000, 0)
  state = addIngredient(state, 'milk-bread', 0, 3010, 0)
  state = addIngredient(state, 'whipped-cream', 0, 3020, 0)
  const parkRecipes = matchRecipes(basketForStage(state, 0).items, 0)
  assert.equal(parkRecipes[0].id, 'park-strawberry-sando')
  state = completeCooking(state, 'park-strawberry-sando', 1, 3050, () => 'park-1', undefined, 0).state

  // Han River (stage 1) exclusive ingredients & recipes
  state = addIngredient(state, 'han-noodle', 0, 4000, 1)
  state = addIngredient(state, 'egg-scallion', 0, 4010, 1)
  const hanRecipes = matchRecipes(basketForStage(state, 1).items, 1)
  assert.equal(hanRecipes[0].id, 'han-instant-ramen')
  state = completeCooking(state, 'han-instant-ramen', 1, 4050, () => 'han-1', undefined, 1).state

  // Resort (stage 3) config preset works cleanly too
  assert.equal(getStageCulinary(3).menuLabel, '리조트 다이닝')
  assert.equal(matchRecipes(['mango', 'coconut'], 3)[0].id, 'resort-mango-parfait')

  // Stages stay completely isolated
  assert.equal(dishesForStage(state, 0).length, 1)
  assert.equal(dishesForStage(state, 1).length, 1)
  assert.equal(dishesForStage(state, 2).length, 1)
  assert.equal(visibleTableDishes(state.dishes, 0).length, 1)
  assert.equal(visibleTableDishes(state.dishes, 1).length, 1)
  assert.equal(visibleTableDishes(state.dishes, 2).length, 1)
  assert.deepEqual(basketForStage(state, 2).items, ['shrimp', 'garlic-butter'])
})

test('SQLite migrates legacy camp_baskets and camp_dishes into stage 2 while isolating stage 0 and 1', () => {
  const path = join(tmpdir(), randomUUID() + '.sqlite')
  // Create a pre-migration legacy SQLite database without stage/onTable/reviews columns or camp_stage_baskets
  const legacyDb = new DatabaseSync(path)
  legacyDb.exec(`
    CREATE TABLE rooms(
      id TEXT PRIMARY KEY, first TEXT UNIQUE, second TEXT UNIQUE, invite TEXT UNIQUE,
      role INTEGER NOT NULL, stage INTEGER NOT NULL, revision INTEGER DEFAULT 0
    );
    CREATE TABLE camp_baskets(
      room TEXT PRIMARY KEY, items TEXT NOT NULL, pickedBy INTEGER,
      note TEXT NOT NULL DEFAULT '', updatedAt INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'picking', version INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE camp_dishes(
      id TEXT PRIMARY KEY, room TEXT NOT NULL, recipeId TEXT NOT NULL,
      dishName TEXT NOT NULL, ingredientsUsed TEXT NOT NULL,
      pickedBy INTEGER NOT NULL, cookedBy INTEGER NOT NULL,
      cookedAt INTEGER NOT NULL, note TEXT, tableSlotIndex INTEGER NOT NULL
    );
  `)
  legacyDb.close()

  let room = createPairService(path)
  try {
    const run = (token, action = 'sync', data = {}) => room.execute({ token, action, ...data })
    const a = run(null, 'create', { role: 0 }).token
    const b = run(null, 'join', { code: run(a).invite }).token

    // Pick & cook in Park (stage 0) and Han River (stage 1) independently
    run(a, 'campPick', { stage: 0, ingredientId: 'milk-bread' })
    run(a, 'campPick', { stage: 0, ingredientId: 'egg-salad' })
    run(b, 'campCookFinish', { stage: 0, recipeId: 'park-egg-sandwich' })

    run(a, 'campPick', { stage: 1, ingredientId: 'han-noodle' })
    run(a, 'campLeaveBasket', { stage: 1, note: '한강 라면 끓여줘!' })

    room.close()
    room = createPairService(path)

    const synced = room.execute({ token: b, action: 'sync' })
    assert.equal(synced.campDinner.dishes.length, 1)
    assert.equal(synced.campDinner.dishes[0].stage, 0)
    assert.equal(synced.campDinner.dishes[0].dishName, '폭신 에그 샌드위치')
    assert.deepEqual(synced.campDinner.baskets[1].items, ['han-noodle'])
    assert.equal(synced.campDinner.baskets[1].note, '한강 라면 끓여줘!')
    assert.deepEqual(synced.campDinner.baskets[0].items, [])
    assert.deepEqual(synced.campDinner.baskets[2].items, [])
  } finally {
    room.close()
    try {
      unlinkSync(path)
    } catch {
      /* ignore cleanup */
    }
  }
})
