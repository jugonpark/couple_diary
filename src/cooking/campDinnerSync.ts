import { useCallback, useEffect, useState } from 'react'
import {
  CAMP_STAGE,
  addDishReview,
  addIngredient,
  basketForStage,
  completeCooking,
  dishesForStage,
  emptyCampDinnerState,
  leaveBasketForPartner,
  markCooking,
  removeIngredient,
  sanitizeCampDinnerState,
  swapDishToTable,
  type CampDinnerState,
  type TableDishMemory,
} from './campDinner'
import type { Pair, RequestData, Role } from '../pair'

import { deviceKey } from '../account.ts'
export const CAMP_DINNER_STORAGE_KEY = 'our-trip-camp-dinner-v1'
const CHANNEL_NAME = 'our-trip-camp-dinner-sync'

export type CampDinnerResult = {
  ok: boolean
  error?: string
  dish?: TableDishMemory
}

/**
 * Sync repository interface.
 * Local mode uses localStorage + BroadcastChannel; Pair mode uses /api/pair (SQLite).
 * Future realtime backends (WebSocket / Supabase / Firebase) only need to implement this interface.
 */
export interface CampDinnerRepository {
  load(): CampDinnerState
  subscribe(listener: (state: CampDinnerState) => void): () => void
  pickIngredient(ingredientId: string, role: Role, stage?: number): Promise<CampDinnerResult>
  removeIngredient(index: number, role: Role, stage?: number): Promise<CampDinnerResult>
  leaveBasket(role: Role, note: string, stage?: number): Promise<CampDinnerResult>
  startCooking(role: Role, stage?: number): Promise<CampDinnerResult>
  finishCooking(recipeId: string, role: Role, customName?: string, stage?: number): Promise<CampDinnerResult>
  addReview(dishId: string, role: Role, text: string, emoji?: string): Promise<CampDinnerResult>
  swapToTable(dishId: string, slotIndex?: number): Promise<CampDinnerResult>
}

export function readLocalCampDinner(): CampDinnerState {
  try {
    const raw = localStorage.getItem(deviceKey(CAMP_DINNER_STORAGE_KEY))
    if (!raw) return emptyCampDinnerState()
    return sanitizeCampDinnerState(JSON.parse(raw))
  } catch {
    return emptyCampDinnerState()
  }
}

export function writeLocalCampDinner(state: CampDinnerState): boolean {
  try {
    localStorage.setItem(deviceKey(CAMP_DINNER_STORAGE_KEY), JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

export function createLocalCampDinnerRepository(): CampDinnerRepository {
  const channel =
    typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(deviceKey(CHANNEL_NAME)) : null
  const listeners = new Set<(state: CampDinnerState) => void>()

  function broadcast(next: CampDinnerState) {
    listeners.forEach((fn) => fn(next))
    try {
      channel?.postMessage(next)
    } catch {
      /* Ignore channel post errors in restricted contexts. */
    }
  }

  function mutate(
    fn: (current: CampDinnerState, now: number) => { state: CampDinnerState; dish?: TableDishMemory },
  ): CampDinnerResult {
    try {
      const current = readLocalCampDinner()
      const { state: next, dish } = fn(current, Date.now())
      if (!writeLocalCampDinner(next)) {
        return { ok: false, error: '브라우저 저장 공간을 확인해 주세요.' }
      }
      broadcast(next)
      return { ok: true, dish }
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : '요리 상태를 저장하지 못했어요.',
      }
    }
  }

  return {
    load: readLocalCampDinner,
    subscribe(listener) {
      listeners.add(listener)
      const onStorage = (e: StorageEvent) => {
        if (e.key === deviceKey(CAMP_DINNER_STORAGE_KEY)) listener(readLocalCampDinner())
      }
      const onChannel = (e: MessageEvent) => {
        listener(sanitizeCampDinnerState(e.data))
      }
      window.addEventListener('storage', onStorage)
      channel?.addEventListener('message', onChannel)
      return () => {
        listeners.delete(listener)
        window.removeEventListener('storage', onStorage)
        channel?.removeEventListener('message', onChannel)
      }
    },
    async pickIngredient(ingredientId, role, stage = CAMP_STAGE) {
      return mutate((current, now) => ({ state: addIngredient(current, ingredientId, role, now, stage) }))
    },
    async removeIngredient(index, role, stage = CAMP_STAGE) {
      return mutate((current, now) => ({ state: removeIngredient(current, index, role, now, stage) }))
    },
    async leaveBasket(role, note, stage = CAMP_STAGE) {
      return mutate((current, now) => ({ state: leaveBasketForPartner(current, role, note, now, stage) }))
    },
    async startCooking(_role, stage = CAMP_STAGE) {
      return mutate((current, now) => ({ state: markCooking(current, now, stage) }))
    },
    async finishCooking(recipeId, role, customName, stage = CAMP_STAGE) {
      return mutate((current, now) =>
        completeCooking(current, recipeId, role, now, undefined, customName, stage),
      )
    },
    async addReview(dishId, role, text, emoji) {
      return mutate((current, now) => ({ state: addDishReview(current, dishId, role, text, emoji, now) }))
    },
    async swapToTable(dishId, slotIndex) {
      return mutate((current) => ({ state: swapDishToTable(current, dishId, slotIndex) }))
    },
  }
}

const localRepo = createLocalCampDinnerRepository()

export function useCampDinner(
  pair: Pair | null,
  command: (request: RequestData) => Promise<boolean>,
  stage: number = CAMP_STAGE,
) {
  const [localState, setLocalState] = useState<CampDinnerState>(() => localRepo.load())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (pair) return
    setLocalState(localRepo.load())
    return localRepo.subscribe(setLocalState)
  }, [Boolean(pair)])

  const state: CampDinnerState = pair?.campDinner ?? localState
  const stageBasket = basketForStage(state, stage)
  const stageDishes = dishesForStage(state, stage)

  const runPair = useCallback(
    async (request: RequestData): Promise<CampDinnerResult> => {
      setBusy(true)
      setError('')
      try {
        const ok = await command(request)
        return { ok, error: ok ? undefined : '요청을 처리하지 못했어요.' }
      } finally {
        setBusy(false)
      }
    },
    [command],
  )

  const pickIngredient = useCallback(
    async (ingredientId: string, role: Role): Promise<CampDinnerResult> => {
      if (pair) return runPair({ action: 'campPick', ingredientId, stage })
      const res = await localRepo.pickIngredient(ingredientId, role, stage)
      setError(res.error ?? '')
      return res
    },
    [pair, runPair, stage],
  )

  const removeItem = useCallback(
    async (index: number, role: Role): Promise<CampDinnerResult> => {
      if (pair) return runPair({ action: 'campRemove', index, stage })
      const res = await localRepo.removeIngredient(index, role, stage)
      setError(res.error ?? '')
      return res
    },
    [pair, runPair, stage],
  )

  const leaveBasket = useCallback(
    async (role: Role, note: string): Promise<CampDinnerResult> => {
      if (pair) return runPair({ action: 'campLeaveBasket', note, stage })
      const res = await localRepo.leaveBasket(role, note, stage)
      setError(res.error ?? '')
      return res
    },
    [pair, runPair, stage],
  )

  const startCooking = useCallback(
    async (role: Role): Promise<CampDinnerResult> => {
      if (pair) return runPair({ action: 'campCookStart', stage })
      const res = await localRepo.startCooking(role, stage)
      setError(res.error ?? '')
      return res
    },
    [pair, runPair, stage],
  )

  const finishCooking = useCallback(
    async (recipeId: string, role: Role, customName?: string): Promise<CampDinnerResult> => {
      if (pair) return runPair({ action: 'campCookFinish', recipeId, customName, stage })
      const res = await localRepo.finishCooking(recipeId, role, customName, stage)
      setError(res.error ?? '')
      return res
    },
    [pair, runPair, stage],
  )

  const addReview = useCallback(
    async (dishId: string, role: Role, text: string, emoji?: string): Promise<CampDinnerResult> => {
      if (pair) return runPair({ action: 'campAddReview', dishId, reviewText: text, emoji, stage })
      const res = await localRepo.addReview(dishId, role, text, emoji)
      setError(res.error ?? '')
      return res
    },
    [pair, runPair, stage],
  )

  const swapToTable = useCallback(
    async (dishId: string, slotIndex?: number): Promise<CampDinnerResult> => {
      if (pair) return runPair({ action: 'campSwapTableDish', dishId, slotIndex, stage })
      const res = await localRepo.swapToTable(dishId, slotIndex)
      setError(res.error ?? '')
      return res
    },
    [pair, runPair, stage],
  )

  return {
    state,
    stage,
    stageBasket,
    stageDishes,
    busy,
    error,
    setError,
    pickIngredient,
    removeItem,
    leaveBasket,
    startCooking,
    finishCooking,
    addReview,
    swapToTable,
  }
}

export type CampDinnerController = ReturnType<typeof useCampDinner>
