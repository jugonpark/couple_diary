import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpDown,
  BookHeart,
  ChefHat,
  Check,
  ChevronDown,
  Clock,
  Droplets,
  Flame,
  MapPin,
  MessageSquareHeart,
  Plus,
  Send,
  ShoppingBasket,
  Snowflake,
  Sparkles,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react'
import {
  BASKET_NOTE_LIMIT,
  DISH_NAME_LIMIT,
  MAX_BASKET_ITEMS,
  REVIEW_EMOJIS,
  REVIEW_TEXT_LIMIT,
  TABLE_SLOTS,
  albumDishes,
  categoryLabels,
  formatDinnerTime,
  getStageCulinary,
  ingredientById,
  matchRecipes,
  recipeById,
  roleDisplayName,
  spotById,
  visibleTableDishes,
  type CookTheme,
  type Recipe,
  type TableDishMemory,
} from './campDinner'
import { dishImage, ingredientImage } from './campDinnerArt'
import type { CampInteractTarget, CampScreenAnchor } from '../travel/campScene'
import type { CampDinnerController } from './campDinnerSync'
import type { Profiles, Role } from '../pair'
import './campDinner.css'

export type CampModalView =
  | { kind: 'spot'; spotId: string }
  | { kind: 'basket' }
  | { kind: 'table'; dishId?: string }

function RoleSwitcher({
  profiles,
  activeRole,
  onSwitch,
  isPaired,
}: {
  profiles: Profiles
  activeRole: Role
  onSwitch?: (role: Role) => void
  isPaired: boolean
}) {
  if (isPaired || !onSwitch) {
    return (
      <div className="camp-role-pill paired">
        <Users size={14} />
        <span>현재 역할 · {roleDisplayName(profiles, activeRole)}</span>
      </div>
    )
  }
  return (
    <div className="camp-role-switch" role="group" aria-label="로컬 역할 전환">
      <span className="camp-role-caption">역할 전환</span>
      {([0, 1] as Role[]).map((r) => (
        <button
          key={r}
          type="button"
          aria-pressed={activeRole === r}
          onClick={() => onSwitch(r)}
        >
          {r === 0 ? 'A' : 'B'} · {roleDisplayName(profiles, r)}
        </button>
      ))}
    </div>
  )
}

export interface CampAnchorStore {
  get: () => CampScreenAnchor | null
  subscribe: (listener: () => void) => () => void
}

export function CampWorldHints({
  anchorStore,
  controller,
  profiles,
  activeRole,
  hovered,
  nearby,
  onOpen,
}: {
  anchorStore: CampAnchorStore
  controller: CampDinnerController
  profiles: Profiles
  activeRole: Role
  hovered: CampInteractTarget | null
  nearby: CampInteractTarget | null
  onOpen: (target: CampInteractTarget) => void
}) {
  const basket = controller.stageBasket
  const hasItems = basket.items.length > 0
  const partnerLeft =
    hasItems && basket.pickedBy !== null && basket.pickedBy !== activeRole && basket.status === 'ready_to_cook'
  const focus = hovered ?? nearby
  const active = !!focus || partnerLeft
  const [anchors, setAnchors] = useState<CampScreenAnchor | null>(() => (active ? anchorStore.get() : null))
  useEffect(() => {
    if (!active) {
      setAnchors(null)
      return
    }
    setAnchors(anchorStore.get())
    return anchorStore.subscribe(() => setAnchors(anchorStore.get()))
  }, [active, anchorStore])
  if (!active || !anchors) return null
  const config = getStageCulinary(controller.stage)
  const dishes = visibleTableDishes(controller.state.dishes, controller.stage)
  const pickerName = basket.pickedBy !== null ? roleDisplayName(profiles, basket.pickedBy) : ''

  // Show full compact tooltip only for the single hovered or nearby object.
  const isFocusBasket = focus?.kind === 'basket'
  const isFocusTable = focus?.kind === 'table'
  const focusSpot = focus?.kind === 'spot' ? spotById(focus.spotId) : undefined

  const focusPos = isFocusBasket
    ? anchors.basket
    : isFocusTable
      ? anchors.table
      : focusSpot
        ? anchors.spots[focusSpot.id]
        : null

  return (
    <div className="camp-world-hints" aria-label={`${config.placeName} 상호작용`}>
      {/* Subtle idle status dot on basket ONLY when partner left ingredients (and not currently focused) */}
      {partnerLeft && !isFocusBasket && (
        <div
          className="camp-pin-anchor"
          style={{ transform: `translate3d(${anchors.basket.x}px, ${anchors.basket.y}px, 0)` }}
        >
          <button
            type="button"
            className="camp-status-dot alert"
            aria-label={`${pickerName}님이 ${config.basketName}에 재료 ${basket.items.length}개를 남겨두었어요`}
            title={`${pickerName}님이 재료 ${basket.items.length}개를 남겼어요`}
            onClick={() => onOpen({ kind: 'basket' })}
          >
            <ShoppingBasket size={13} />
            <span className="camp-dot-count">{basket.items.length}</span>
          </button>
        </div>
      )}

      {/* Subtle idle dot on table ONLY when dishes are placed (and not currently focused) */}
      {dishes.length > 0 && !isFocusTable && (
        <div
          className="camp-pin-anchor"
          style={{ transform: `translate3d(${anchors.table.x}px, ${anchors.table.y}px, 0)` }}
        >
          <button
            type="button"
            className="camp-status-dot table"
            aria-label={`${config.tableName} 위 요리 ${dishes.length}개 보기`}
            title={`${config.tableName} 위 요리 ${dishes.length}개`}
            onClick={() => onOpen({ kind: 'table', dishId: dishes[0]?.id })}
          >
            <UtensilsCrossed size={12} />
            <span className="camp-dot-count">{dishes.length}</span>
          </button>
        </div>
      )}

      {/* Single compact tooltip on hover or character proximity */}
      {focus && focusPos && (
        <div
          className="camp-pin-anchor focused"
          style={{ transform: `translate3d(${focusPos.x}px, ${focusPos.y}px, 0)` }}
        >
          <button
            type="button"
            className={
              'camp-pin-btn' +
              (isFocusBasket && partnerLeft ? ' alert' : isFocusTable && dishes.length > 0 ? ' warm' : '')
            }
            onClick={() =>
              onOpen(
                isFocusTable ? { kind: 'table', dishId: focus.dishId ?? dishes[0]?.id } : focus,
              )
            }
          >
            {isFocusBasket && (
              <>
                <ShoppingBasket size={13} />
                <span>
                  {partnerLeft
                    ? `${pickerName}님이 남긴 ${config.basketName} (${basket.items.length})`
                    : hasItems
                      ? `${config.basketName} (${basket.items.length})`
                      : config.basketName}
                </span>
              </>
            )}
            {isFocusTable && (
              <>
                <UtensilsCrossed size={13} />
                <span>{dishes.length > 0 ? `${config.tableName} (${dishes.length})` : config.tableName}</span>
              </>
            )}
            {focusSpot && (
              <>
                <Sparkles size={12} />
                <span>{focusSpot.name}</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  )
}

export function CampDinnerHud({
  controller,
  profiles,
  activeRole,
  isPaired,
  open,
  setOpen,
  onSwitchRole,
  onOpen,
}: {
  controller: CampDinnerController
  profiles: Profiles
  activeRole: Role
  isPaired: boolean
  open: boolean
  setOpen: (next: boolean) => void
  onSwitchRole?: (role: Role) => void
  onOpen: (target: CampInteractTarget) => void
}) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const config = getStageCulinary(controller.stage)
  const basket = controller.stageBasket
  const dishes = controller.stageDishes
  const partnerWaiting =
    basket.items.length > 0 &&
    basket.pickedBy !== null &&
    basket.pickedBy !== activeRole &&
    basket.status === 'ready_to_cook'

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !(e.target as Element).closest("#trip-menu") && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, setOpen])

  function choose(target: CampInteractTarget) {
    setOpen(false)
    onOpen(target)
  }

  return (
    <div ref={wrapRef} className="camp-menu-wrap" role="region" aria-label={`${config.menuLabel} 메뉴`}>
      <button
        type="button"
        className={'camp-menu-trigger glass' + (partnerWaiting ? ' pulse' : '')}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen(!open)}
      >
        <ChefHat size={18} />
        <span>{config.menuLabel}</span>
        {(basket.items.length > 0 || dishes.length > 0) && (
          <em className={'camp-menu-badge' + (partnerWaiting ? ' alert' : '')}>
            {partnerWaiting ? '!' : basket.items.length || dishes.length}
          </em>
        )}
        <ChevronDown size={15} className={open ? 'rot' : ''} />
      </button>

      {open && (
        <div className="camp-menu-panel glass" role="menu">
          <div className="camp-menu-head">
            <b>{config.placeName} · {config.menuLabel}</b>
            <button type="button" aria-label="메뉴 닫기" onClick={() => setOpen(false)}>
              <X size={15} />
            </button>
          </div>

          <div className="camp-menu-actions">
            <button
              type="button"
              role="menuitem"
              className={'camp-menu-item' + (partnerWaiting ? ' highlight' : '')}
              onClick={() => choose({ kind: 'basket' })}
            >
              <ShoppingBasket size={16} />
              <span className="camp-menu-item-text">
                <b>{config.basketName} & 만들기</b>
                <small>
                  {partnerWaiting
                    ? `${roleDisplayName(profiles, basket.pickedBy!)}님이 재료를 남겨두었어요`
                    : basket.items.length > 0
                      ? `재료 ${basket.items.length}개 담겨 있어요`
                      : '재료를 확인하고 함께 만들어요'}
                </small>
              </span>
              <span className="camp-menu-count">{basket.items.length}</span>
            </button>

            <button
              type="button"
              role="menuitem"
              className="camp-menu-item"
              onClick={() => choose({ kind: 'table', dishId: dishes[0]?.id })}
            >
              <UtensilsCrossed size={16} />
              <span className="camp-menu-item-text">
                <b>{config.tableName} 기억</b>
                <small>
                  {dishes.length > 0
                    ? `완성된 요리 ${dishes.length}개가 놓여 있어요`
                    : '완성된 요리가 여기에 남아요'}
                </small>
              </span>
              <span className="camp-menu-count">{dishes.length}</span>
            </button>
          </div>

          <div className="camp-menu-spots">
            <small className="camp-menu-sublabel">
              <MapPin size={12} />
              재료 포인트 바로가기
            </small>
            <div className="camp-menu-spot-grid">
              {config.spots.map((spot) => (
                <button
                  key={spot.id}
                  type="button"
                  role="menuitem"
                  onClick={() => choose({ kind: 'spot', spotId: spot.id })}
                >
                  {spot.name}
                </button>
              ))}
            </div>
          </div>

          <div className="camp-menu-footer">
            <RoleSwitcher
              profiles={profiles}
              activeRole={activeRole}
              onSwitch={onSwitchRole}
              isPaired={isPaired}
            />
          </div>
        </div>
      )}
    </div>
  )
}

function CookingMiniGame({
  recipe,
  theme,
  busy,
  onCancel,
  onFinish,
}: {
  recipe: Recipe
  theme: CookTheme
  busy: boolean
  onCancel: () => void
  onFinish: (customName?: string) => Promise<void>
}) {
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [heatPos, setHeatPos] = useState(15)
  const [heatFeedback, setHeatFeedback] = useState('')
  const [heatHit, setHeatHit] = useState(false)
  const [flips, setFlips] = useState(0)
  const [sizzle, setSizzle] = useState(false)
  const [customName, setCustomName] = useState('')
  const dirRef = useRef(1)
  const targetFlips = 4

  useEffect(() => {
    if (step !== 1 || heatHit) return
    let raf = 0
    let last = performance.now()
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      setHeatPos((prev) => {
        let next = prev + dirRef.current * dt * 92
        if (next >= 94) {
          next = 94
          dirRef.current = -1
        } else if (next <= 6) {
          next = 6
          dirRef.current = 1
        }
        return next
      })
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [step, heatHit])

  function checkHeat() {
    if (heatHit) return
    if (heatPos >= 34 && heatPos <= 68) {
      setHeatHit(true)
      setHeatFeedback(theme.step1Success)
      window.setTimeout(() => setStep(2), 520)
    } else {
      setHeatFeedback(theme.step1Retry)
    }
  }

  function doFlip() {
    setSizzle(true)
    window.setTimeout(() => setSizzle(false), 220)
    setFlips((prev) => {
      const next = prev + 1
      if (next >= targetFlips) {
        window.setTimeout(() => setStep(3), 420)
      }
      return next
    })
  }

  const gaugeScale = 0.8 + (heatPos / 100) * 0.65
  const inSweetZone = heatPos >= 34 && heatPos <= 68
  const ThemeIcon =
    theme.kind === 'picnic'
      ? Sparkles
      : theme.kind === 'boil'
        ? Droplets
        : theme.kind === 'chill'
          ? Snowflake
          : Flame

  return (
    <div className={'cook-game theme-' + theme.kind}>
      <div className={'cook-header' + (heatHit && step === 1 ? ' sparkle' : '')}>
        <div className={'cook-art-wrap' + (sizzle ? ' sizzle' : '')}>
          <img src={dishImage(recipe)} alt={recipe.name} className={sizzle ? 'bounce' : ''} />
          {sizzle && (
            <span className="sizzle-sparks" aria-hidden>
              <i />
              <i />
              <i />
            </span>
          )}
        </div>
        <div>
          <span className="cook-step-badge">STEP {step} / 3</span>
          <h3>{recipe.name}</h3>
          <p>{recipe.cookingHint}</p>
        </div>
      </div>

      {step === 1 && (
        <div className="cook-stage">
          <div className="cook-stage-title">
            <ThemeIcon size={18} />
            <span>{theme.step1Title}</span>
          </div>
          <div className="flame-preview" aria-hidden>
            <ThemeIcon
              size={30}
              className={'flame-live' + (inSweetZone ? ' sweet' : '') + (heatHit ? ' locked' : '')}
              style={{ transform: `scale(${gaugeScale.toFixed(2)})` }}
            />
            {heatHit && <Sparkles size={20} className="flame-burst" />}
          </div>
          <div className="heat-track" aria-label="조리 게이지" style={{ background: theme.trackGradient }}>
            <div className="heat-sweet" />
            <div className="heat-cursor" style={{ left: heatPos + '%' }} />
          </div>
          <p className="cook-hint">{heatFeedback || theme.step1Hint}</p>
          <div className="cook-actions">
            <button type="button" className="secondary" disabled={heatHit} onClick={onCancel}>
              레시피 다시 고르기
            </button>
            <button type="button" className="primary" disabled={heatHit} onClick={checkHeat}>
              <ThemeIcon size={16} />
              {heatHit ? '성공!' : theme.step1Action}
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="cook-stage">
          <div className="cook-stage-title">
            <ChefHat size={18} />
            <span>{theme.step2Title} ({Math.min(flips, targetFlips)} / {targetFlips})</span>
          </div>
          <div className="flip-progress">
            {Array.from({ length: targetFlips }, (_, i) => (
              <span key={i} className={i < flips ? 'done' : ''} />
            ))}
          </div>
          <p className="cook-hint">{sizzle ? theme.step2ActiveHint : theme.step2Hint}</p>
          <div className="cook-actions">
            <button
              type="button"
              className="primary full"
              disabled={flips >= targetFlips}
              onClick={doFlip}
            >
              <Sparkles size={16} />
              {flips >= targetFlips ? theme.step2Done : theme.step2Action}
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="cook-stage">
          <div className="cook-stage-title">
            <UtensilsCrossed size={18} />
            <span>{theme.step3Title}</span>
          </div>
          <label className="memo-field">
            <span>오늘의 요리 이름 짓기 (선택 · 비우면 기본 이름 사용)</span>
            <input
              type="text"
              maxLength={DISH_NAME_LIMIT}
              placeholder={recipe.name}
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
            />
          </label>
          <p className="cook-hint">{theme.step3Hint}</p>
          <div className="cook-actions">
            <button
              type="button"
              className="primary full"
              disabled={busy}
              onClick={() => void onFinish(customName)}
            >
              <Check size={17} />
              {busy ? '올려두는 중...' : theme.step3Action}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export function CampDinnerModal({
  view,
  setView,
  controller,
  profiles,
  activeRole,
  isPaired,
  onSwitchRole,
  onNotify,
  onDishFinished,
  onSaveToDiary,
}: {
  view: CampModalView
  setView: (next: CampModalView) => void
  controller: CampDinnerController
  profiles: Profiles
  activeRole: Role
  isPaired: boolean
  onSwitchRole?: (role: Role) => void
  onNotify: (msg: string) => void
  onDishFinished?: (dishName: string, cookerRole: Role) => void
  onSaveToDiary?: (dish: TableDishMemory) => Promise<boolean>
}) {
  const config = getStageCulinary(controller.stage)
  const basket = controller.stageBasket
  const stageDishes = controller.stageDishes
  const allDishes = controller.state.dishes
  const [memo, setMemo] = useState(basket.note)
  const [selectedRecipeId, setSelectedRecipeId] = useState<string>('')
  const [cookingRecipe, setCookingRecipe] = useState<Recipe | null>(null)
  const [tableTab, setTableTab] = useState<'table' | 'album'>('table')
  const [albumScope, setAlbumScope] = useState<'stage' | 'all'>('stage')
  const [reviewText, setReviewText] = useState('')
  const [reviewEmoji, setReviewEmoji] = useState<string>('😋')
  const [savingDiary, setSavingDiary] = useState(false)

  useEffect(() => {
    setMemo(basket.note)
  }, [basket.note])

  const unlockedRecipes = matchRecipes(basket.items, controller.stage)
  useEffect(() => {
    if (!unlockedRecipes.some((r) => r.id === selectedRecipeId)) {
      setSelectedRecipeId(unlockedRecipes[0]?.id ?? '')
    }
  }, [basket.items.join(','), selectedRecipeId, controller.stage])

  const onTableList = visibleTableDishes(allDishes, controller.stage)
  const stageArchivedList = albumDishes(allDishes, controller.stage)
  const albumDisplayList = albumScope === 'all' ? allDishes : stageArchivedList

  const selectedDish: TableDishMemory | undefined =
    view.kind === 'table'
      ? allDishes.find((d) => d.id === view.dishId) ?? onTableList[0] ?? stageDishes[0]
      : undefined

  async function handlePick(ingredientId: string) {
    const res = await controller.pickIngredient(ingredientId, activeRole)
    if (res.ok) {
      const ing = ingredientById(ingredientId)
      if (ing) onNotify(`${ing.name}을(를) ${config.basketName}에 담았어요!`)
    }
  }

  async function handleLeaveBasket() {
    const res = await controller.leaveBasket(activeRole, memo)
    if (res.ok) {
      onNotify(`${config.basketName}에 재료를 남겨두었어요! 이제 상대방이 만들 수 있어요.`)
      setView({ kind: 'basket' })
    }
  }

  async function handleStartCook() {
    const recipe = unlockedRecipes.find((r) => r.id === selectedRecipeId)
    if (!recipe) return
    const res = await controller.startCooking(activeRole)
    if (res.ok) {
      setCookingRecipe(recipe)
    }
  }

  async function handleFinishCook(customName?: string) {
    if (!cookingRecipe) return
    const res = await controller.finishCooking(cookingRecipe.id, activeRole, customName)
    if (res.ok) {
      const finalName = customName?.trim() || res.dish?.dishName || cookingRecipe.name
      setCookingRecipe(null)
      setTableTab('table')
      onDishFinished?.(finalName, activeRole)
      onNotify(`‘${finalName}’ 완성! ${config.tableName} 위에 소품으로 놓였어요.`)
      setView({ kind: 'table', dishId: res.dish?.id })
    }
  }

  async function handleAddReview() {
    if (!selectedDish) return
    const res = await controller.addReview(selectedDish.id, activeRole, reviewText, reviewEmoji)
    if (res.ok) {
      setReviewText('')
      onNotify('식탁 기억에 한 줄 시식평을 남겼어요!')
    }
  }

  async function handleSwapToTable(dish: TableDishMemory) {
    if (dish.stage !== controller.stage) return
    const res = await controller.swapToTable(dish.id)
    if (res.ok) {
      setTableTab('table')
      setView({ kind: 'table', dishId: dish.id })
      onNotify(`‘${dish.dishName}’을(를) ${config.tableName}에 다시 올려두었어요!`)
    }
  }

  async function handleSaveDiary(dish: TableDishMemory) {
    if (!onSaveToDiary || savingDiary) return
    setSavingDiary(true)
    try {
      const ok = await onSaveToDiary(dish)
      if (ok) onNotify(`다이어리에 ${getStageCulinary(dish.stage).placeName} 추억을 남겼어요!`)
    } finally {
      setSavingDiary(false)
    }
  }

  return (
    <div className="camp-modal">
      <div className="camp-modal-top">
        <div className="camp-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={view.kind === 'spot'}
            onClick={() => {
              setCookingRecipe(null)
              setView({
                kind: 'spot',
                spotId:
                  view.kind === 'spot' && config.spots.some((s) => s.id === view.spotId)
                    ? view.spotId
                    : config.spots[0].id,
              })
            }}
          >
            재료 고르기
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view.kind === 'basket'}
            onClick={() => setView({ kind: 'basket' })}
          >
            {config.basketName} ({basket.items.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view.kind === 'table'}
            onClick={() => {
              setCookingRecipe(null)
              setView({ kind: 'table', dishId: onTableList[0]?.id ?? stageDishes[0]?.id })
            }}
          >
            식탁 기억 ({stageDishes.length})
          </button>
        </div>
        <RoleSwitcher
          profiles={profiles}
          activeRole={activeRole}
          onSwitch={onSwitchRole}
          isPaired={isPaired}
        />
      </div>

      {controller.error && <p className="camp-error" role="alert">{controller.error}</p>}

      {/* ------------------------------------------------------------------ */}
      {/* VIEW 1: INGREDIENT SPOT PICKER (STEP 1)                            */}
      {/* ------------------------------------------------------------------ */}
      {view.kind === 'spot' && (() => {
        const spot = config.spots.find((s) => s.id === view.spotId) ?? config.spots[0]
        const spotIngredients = config.ingredients.filter((i) => spot.ingredientIds.includes(i.id))
        return (
          <div className="camp-section">
            <div className="spot-switcher">
              {config.spots.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={s.id === spot.id}
                  onClick={() => setView({ kind: 'spot', spotId: s.id })}
                >
                  {s.name}
                </button>
              ))}
            </div>
            <div className="spot-banner">
              <span className="spot-cat">{categoryLabels[spot.category]}</span>
              <h3>{spot.name}</h3>
              <p>{spot.subtitle}</p>
            </div>
            <div className="ingredient-grid">
              {spotIngredients.map((item) => {
                const count = basket.items.filter((id) => id === item.id).length
                return (
                  <article key={item.id} className="ingredient-card">
                    <img src={ingredientImage(item)} alt={item.name} />
                    <div className="ingredient-info">
                      <div className="ingredient-title">
                        <b>{item.name}</b>
                        {count > 0 && <span className="count-pill">{count}개 담김</span>}
                      </div>
                      <p>{item.description}</p>
                    </div>
                    <button
                      type="button"
                      className="pick-btn"
                      disabled={controller.busy || basket.items.length >= MAX_BASKET_ITEMS}
                      onClick={() => void handlePick(item.id)}
                    >
                      <Plus size={15} />담기
                    </button>
                  </article>
                )
              })}
            </div>

            <div className="basket-draft">
              <div className="basket-draft-head">
                <strong>
                  <ShoppingBasket size={16} />
                  공용 바구니 ({basket.items.length} / {MAX_BASKET_ITEMS})
                </strong>
                {basket.pickedBy !== null && (
                  <small>{roleDisplayName(profiles, basket.pickedBy)}님이 고르는 중</small>
                )}
              </div>
              {basket.items.length === 0 ? (
                <p className="empty-inline">원하는 재료를 담아 두면 상대방이 바로 확인하고 요리할 수 있어요.</p>
              ) : (
                <>
                  <div className="basket-chips">
                    {basket.items.map((id, idx) => {
                      const ing = ingredientById(id)
                      if (!ing) return null
                      return (
                        <span key={`${id}-${idx}`} className="basket-chip">
                          <img src={ingredientImage(ing)} alt="" />
                          {ing.name}
                          <button
                            type="button"
                            aria-label={`${ing.name} 빼기`}
                            onClick={() => void controller.removeItem(idx, activeRole)}
                          >
                            <X size={12} />
                          </button>
                        </span>
                      )
                    })}
                  </div>
                  <label className="memo-field">
                    <span>상대방에게 남길 한 줄 메모 (선택)</span>
                    <input
                      type="text"
                      maxLength={BASKET_NOTE_LIMIT}
                      placeholder="예: 오늘 밤엔 따뜻한 감바스 어때?"
                      value={memo}
                      onChange={(e) => setMemo(e.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    className="primary full"
                    disabled={controller.busy}
                    onClick={() => void handleLeaveBasket()}
                  >
                    <Check size={16} />
                    바구니에 남겨두기
                  </button>
                </>
              )}
            </div>
          </div>
        )
      })()}

      {/* ------------------------------------------------------------------ */}
      {/* VIEW 2: SHARED BASKET & COOKING (STEP 2)                           */}
      {/* ------------------------------------------------------------------ */}
      {view.kind === 'basket' && (
        <div className="camp-section">
          {cookingRecipe ? (
            <CookingMiniGame
              recipe={cookingRecipe}
              theme={config.cookTheme}
              busy={controller.busy}
              onCancel={() => setCookingRecipe(null)}
              onFinish={handleFinishCook}
            />
          ) : basket.items.length === 0 ? (
            <div className="camp-empty">
              <ShoppingBasket size={34} />
              <h3>{config.basketName}가 비어 있어요</h3>
              <p>
                {config.placeName} 곳곳의 재료 포인트를 둘러보며
                <br />
                함께 만들고 싶은 재료를 담아 남겨두세요.
              </p>
              <button
                type="button"
                className="primary"
                onClick={() => setView({ kind: 'spot', spotId: config.spots[0].id })}
              >
                재료 고르러 가기
              </button>
            </div>
          ) : (
            <>
              <div className="basket-status-card">
                <div className="basket-status-top">
                  <span className={'status-badge ' + basket.status}>
                    {basket.status === 'ready_to_cook'
                      ? '요리 대기 중'
                      : basket.status === 'cooking'
                        ? '조리 중'
                        : '재료 고르는 중'}
                  </span>
                  {basket.pickedBy !== null && (
                    <small>
                      재료 고른 사람 · <b>{roleDisplayName(profiles, basket.pickedBy)}</b>
                    </small>
                  )}
                </div>
                <div className="basket-chips">
                  {basket.items.map((id, idx) => {
                    const ing = ingredientById(id)
                    if (!ing) return null
                    return (
                      <span key={`${id}-${idx}`} className="basket-chip">
                        <img src={ingredientImage(ing)} alt="" />
                        {ing.name}
                        <button
                          type="button"
                          aria-label={`${ing.name} 빼기`}
                          onClick={() => void controller.removeItem(idx, activeRole)}
                        >
                          <X size={12} />
                        </button>
                      </span>
                    )
                  })}
                </div>
                {basket.note && (
                  <blockquote className="basket-memo">
                    <MessageSquareHeart size={15} />
                    <span>“{basket.note}”</span>
                  </blockquote>
                )}
              </div>

              <div className="recipe-picker">
                <h4>{config.placeName}에서 만들 수 있는 메뉴</h4>
                <div className="recipe-list">
                  {unlockedRecipes.map((recipe) => (
                    <button
                      key={recipe.id}
                      type="button"
                      className="recipe-card"
                      aria-pressed={selectedRecipeId === recipe.id}
                      onClick={() => setSelectedRecipeId(recipe.id)}
                    >
                      <img src={dishImage(recipe)} alt="" />
                      <div className="recipe-copy">
                        <div className="recipe-head">
                          <b>{recipe.name}</b>
                          <span className={recipe.isBasic ? 'tag basic' : 'tag combo'}>
                            {recipe.isBasic ? '기본 요리' : '조합 요리'}
                          </span>
                        </div>
                        <p>{recipe.description}</p>
                      </div>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="primary full"
                  disabled={!selectedRecipeId || controller.busy}
                  onClick={() => void handleStartCook()}
                >
                  <ChefHat size={17} />
                  {roleDisplayName(profiles, activeRole)} 역할로 직접 요리하기
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* VIEW 3: TABLE DISH MEMORY VIEWER & PAST TABLE ALBUM (STEP 3)       */}
      {/* ------------------------------------------------------------------ */}
      {view.kind === 'table' && (
        <div className="camp-section">
          {allDishes.length > 0 && (
            <div className="table-subtabs" role="tablist" aria-label="식탁 전시 및 앨범">
              <button
                type="button"
                role="tab"
                aria-selected={tableTab === 'table'}
                onClick={() => setTableTab('table')}
              >
                {config.tableName} ({onTableList.length} / {TABLE_SLOTS})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tableTab === 'album'}
                onClick={() => setTableTab('album')}
              >
                지난 식탁 앨범 ({albumScope === 'all' ? allDishes.length : stageArchivedList.length})
              </button>
            </div>
          )}

          {tableTab === 'album' ? (
            <div className="album-panel">
              <div className="album-filter-row" role="group" aria-label="앨범 장소 필터">
                <button
                  type="button"
                  aria-pressed={albumScope === 'stage'}
                  onClick={() => setAlbumScope('stage')}
                >
                  현재 장소 ({stageArchivedList.length})
                </button>
                <button
                  type="button"
                  aria-pressed={albumScope === 'all'}
                  onClick={() => setAlbumScope('all')}
                >
                  전체 장소 ({allDishes.length})
                </button>
              </div>
              {albumDisplayList.length === 0 ? (
                <div className="camp-empty compact">
                  <UtensilsCrossed size={26} />
                  <h3>아직 보관된 지난 요리가 없어요</h3>
                  <p>
                    {albumScope === 'stage'
                      ? `${config.tableName} 6자리가 모두 차면 이전 요리들이 이곳에 보관돼요.`
                      : '다른 여행지에서 만든 추억 요리도 이곳에 모두 모여요.'}
                  </p>
                </div>
              ) : (
                <div className="album-list">
                  {albumDisplayList.map((dish) => {
                    const dishPlace = getStageCulinary(dish.stage)
                    const isHere = dish.stage === controller.stage
                    const canSwap = isHere && dish.onTable === false
                    return (
                      <article key={dish.id} className="album-row">
                        <img src={dishImage(dish.recipeId)} alt={dish.dishName} />
                        <div className="album-row-body">
                          <div className="album-row-title">
                            <b>{dish.dishName}</b>
                            <span className="album-place-badge">{dishPlace.placeName}</span>
                          </div>
                          <small>
                            {roleDisplayName(profiles, dish.pickedBy)} · {roleDisplayName(profiles, dish.cookedBy)} |{' '}
                            {formatDinnerTime(dish.cookedAt)}
                          </small>
                        </div>
                        <div className="album-row-actions">
                          <button
                            type="button"
                            className="secondary sm"
                            onClick={() => {
                              setView({ kind: 'table', dishId: dish.id })
                              setTableTab('table')
                            }}
                          >
                            기록
                          </button>
                          {canSwap && (
                            <button
                              type="button"
                              className="primary sm"
                              disabled={controller.busy}
                              onClick={() => void handleSwapToTable(dish)}
                            >
                              <ArrowUpDown size={13} />
                              식탁에 올리기
                            </button>
                          )}
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </div>
          ) : !selectedDish ? (
            <div className="camp-empty">
              <UtensilsCrossed size={34} />
              <h3>아직 {config.tableName}이(가) 비어 있어요</h3>
              <p>
                둘이 재료를 고르고 함께 만들면
                <br />
                완성된 요리가 이곳 {config.tableName} 위에 소품과 기록으로 남아요.
              </p>
              <button
                type="button"
                className="primary"
                onClick={() => setView({ kind: 'spot', spotId: config.spots[0].id })}
              >
                첫 메뉴 준비하기
              </button>
            </div>
          ) : (
            <>
              <article className="memory-hero">
                <img src={dishImage(selectedDish.recipeId)} alt={selectedDish.dishName} />
                <div className="memory-hero-body">
                  <span className="memory-slot-tag">
                    {getStageCulinary(selectedDish.stage).placeName} ·{' '}
                    {selectedDish.onTable === false
                      ? '지난 식탁 앨범 보관 중'
                      : `자리 #${selectedDish.tableSlotIndex + 1}`}
                  </span>
                  <h3>{selectedDish.dishName}</h3>
                  <p>{recipeById(selectedDish.recipeId)?.description}</p>
                  <div className="memory-time">
                    <Clock size={14} />
                    <span>{formatDinnerTime(selectedDish.cookedAt)}</span>
                  </div>
                </div>
              </article>

              <div className="memory-meta-grid">
                <div className="memory-meta-box">
                  <small>재료를 고른 사람</small>
                  <strong>{roleDisplayName(profiles, selectedDish.pickedBy)}</strong>
                </div>
                <div className="memory-meta-box">
                  <small>요리한 사람</small>
                  <strong>{roleDisplayName(profiles, selectedDish.cookedBy)}</strong>
                </div>
              </div>

              {selectedDish.note && (
                <blockquote className="basket-memo">
                  <MessageSquareHeart size={15} />
                  <span>“{selectedDish.note}”</span>
                </blockquote>
              )}

              <div className="memory-ingredients">
                <h4>사용한 재료</h4>
                <div className="basket-chips">
                  {selectedDish.ingredientsUsed.map((id, i) => {
                    const ing = ingredientById(id)
                    if (!ing) return null
                    return (
                      <span key={`${id}-${i}`} className="basket-chip readonly">
                        <img src={ingredientImage(ing)} alt="" />
                        {ing.name}
                      </span>
                    )
                  })}
                </div>
              </div>

              {/* Reviews & Reactions */}
              <div className="memory-reviews">
                <h4>한 줄 시식평 & 반응</h4>
                {(selectedDish.reviews ?? []).length > 0 && (
                  <ul className="review-list">
                    {(selectedDish.reviews ?? []).map((rev) => (
                      <li key={rev.id} className="review-item">
                        {rev.emoji && <span className="review-emoji">{rev.emoji}</span>}
                        <div className="review-body">
                          <b>{roleDisplayName(profiles, rev.author)}</b>
                          {rev.text && <p>{rev.text}</p>}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="review-composer">
                  <div className="emoji-row" role="group" aria-label="이모지 반응">
                    {REVIEW_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        aria-pressed={reviewEmoji === em}
                        onClick={() => setReviewEmoji(em)}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                  <div className="review-input-row">
                    <input
                      type="text"
                      maxLength={REVIEW_TEXT_LIMIT}
                      placeholder={`${roleDisplayName(profiles, activeRole)}님의 한 줄 시식평을 남겨보세요`}
                      value={reviewText}
                      onChange={(e) => setReviewText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !controller.busy) {
                          e.preventDefault()
                          void handleAddReview()
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="primary sm"
                      disabled={controller.busy || (!reviewText.trim() && !reviewEmoji)}
                      onClick={() => void handleAddReview()}
                    >
                      <Send size={13} />
                      남기기
                    </button>
                  </div>
                </div>
              </div>

              <div className="memory-footer-actions">
                {selectedDish.onTable === false && selectedDish.stage === controller.stage && (
                  <button
                    type="button"
                    className="secondary"
                    disabled={controller.busy}
                    onClick={() => void handleSwapToTable(selectedDish)}
                  >
                    <ArrowUpDown size={15} />
                    식탁에 다시 올리기
                  </button>
                )}
                {onSaveToDiary && (
                  <button
                    type="button"
                    className="secondary diary-save-btn"
                    disabled={savingDiary}
                    onClick={() => void handleSaveDiary(selectedDish)}
                  >
                    <BookHeart size={16} />
                    {savingDiary ? '저장 중...' : '다이어리에 추억 남기기'}
                  </button>
                )}
              </div>

              {onTableList.length > 1 && (
                <div className="memory-history">
                  <h4>현재 식탁에 놓인 요리 ({onTableList.length})</h4>
                  <div className="memory-history-list">
                    {onTableList.map((dish) => (
                      <button
                        key={dish.id}
                        type="button"
                        aria-pressed={dish.id === selectedDish.id}
                        onClick={() => setView({ kind: 'table', dishId: dish.id })}
                      >
                        <img src={dishImage(dish.recipeId)} alt="" />
                        <span>
                          <b>{dish.dishName}</b>
                          <small>
                            자리 #{dish.tableSlotIndex + 1} · {formatDinnerTime(dish.cookedAt)}
                          </small>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
