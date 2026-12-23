import { publicRoom, type RoomView } from '../spaces.ts'
import { product, type ProductId } from '../shop/interior.ts'
import {
  DEFAULT_ISLAND_TIER,
  initialYard,
  partitionYardPropsForTier,
  sanitizeIslandTier,
  validateYardInventory,
  validateYardProps,
  yardLayout,
  type IslandTier,
  type YardInventoryItem,
  type YardPlacedProp,
} from './yard.ts'
import type { Home } from './home.ts'

export type Part = 'home' | 'yard'
export type Interior = Omit<RoomView, 'yard' | 'yardSpots' | 'islandTier' | 'yardProps'>
export type Yard = Required<Pick<RoomView, 'yard' | 'yardSpots'>> & {
  yardProps?: YardPlacedProp[]
  yardInventory?: YardInventoryItem[]
}
export type Layouts = {
  home: { version: number; value: Interior } | null
  yard: { version: number; value: Yard } | null
  islandTier?: IslandTier
}

// Project the editable geometry only. Never copy purchases, frames, messages, activity, or server-managed islandTier.
export function interior(input: Interior): Interior {
  if (
    !input ||
    (input.expanded !== undefined && typeof input.expanded !== 'boolean') ||
    (input.places !== undefined && !Array.isArray(input.places))
  )
    throw Error('집 배치를 확인해 주세요.')
  const { layout, theme, expanded, places } = publicRoom({
    layout: input.layout,
    theme: input.theme,
    expanded: input.expanded,
    places: input.places,
  })
  return { layout, theme, expanded, places }
}
export function yardPlan(input: Yard, serverTier: IslandTier = DEFAULT_ISLAND_TIER): Yard {
  if (!input || !Number.isInteger(input.yard) || input.yard < 0 || input.yard > 15)
    throw Error('마당 소품을 확인해 주세요.')
  if ('islandTier' in input && (input as Record<string, unknown>).islandTier !== undefined)
    throw Error('섬 확장 단계는 배치 저장으로 바꿀 수 없어요.')
  const spots = yardLayout(input.yardSpots, input.yard)
  const result: Yard = { yard: input.yard, yardSpots: spots }
  if (input.yardProps !== undefined) {
    result.yardProps = validateYardProps(input.yardProps, {
      tier: sanitizeIslandTier(serverTier),
      expectedOwner: 'personal',
      spots,
      mask: input.yard,
    })
  }
  if (input.yardInventory !== undefined) {
    result.yardInventory = validateYardInventory(input.yardInventory, {
      expectedOwner: 'personal',
      placedIds: new Set((result.yardProps ?? []).map((p) => p.id)),
    })
  }
  return result
}
export function snapshotLayout(home: Home, part: Part) {
  if (part === 'home')
    return interior({
      layout: home.layout,
      theme: home.theme,
      expanded: home.expanded,
      places: home.places,
    })
  const tier = sanitizeIslandTier(home.islandTier)
  return yardPlan(
    {
      yard: home.yard ?? 3,
      yardSpots: home.yardSpots ?? initialYard,
      ...(home.yardProps !== undefined ? { yardProps: home.yardProps } : {}),
      ...(home.yardInventory !== undefined ? { yardInventory: home.yardInventory } : {}),
    },
    tier,
  )
}
export function applyLayout(home: Home, part: Part, saved: Layouts, owned: ProductId[]): Home {
  if (part === 'yard' && saved.yard) {
    // Server-managed islandTier comes ONLY from the top-level server metadata, never from yard layout payload.
    const tier =
      saved.islandTier !== undefined ? sanitizeIslandTier(saved.islandTier) : sanitizeIslandTier(home.islandTier)
    const mergedYard: Yard = {
      ...saved.yard.value,
      ...(saved.yard.value.yardProps === undefined && home.yardProps !== undefined
        ? { yardProps: home.yardProps }
        : {}),
      ...(saved.yard.value.yardInventory === undefined && home.yardInventory !== undefined
        ? { yardInventory: home.yardInventory }
        : {}),
    }
    // Safe migration: locked-zone or over-cap props are stowed into yardInventory so they are NEVER lost on restore/re-save!
    let safeYard: Yard = mergedYard
    if (mergedYard.yardProps !== undefined) {
      const { active, stowed } = partitionYardPropsForTier(
        mergedYard.yardProps,
        tier,
        mergedYard.yardSpots,
        mergedYard.yard,
      )
      const activeIds = new Set(active.map((p) => p.id))
      const combinedInv: YardInventoryItem[] = []
      const seenInv = new Set<string>()
      for (const item of [...(mergedYard.yardInventory ?? []), ...stowed]) {
        if (!item || activeIds.has(item.id) || seenInv.has(item.id)) continue
        seenInv.add(item.id)
        combinedInv.push(item)
      }
      safeYard = {
        ...mergedYard,
        yardProps: active,
        ...(combinedInv.length || mergedYard.yardInventory !== undefined
          ? { yardInventory: combinedInv }
          : {}),
      }
    }
    const nextYard = yardPlan(safeYard, tier)
    return {
      ...home,
      ...nextYard,
      ...(saved.islandTier !== undefined ? { islandTier: tier } : {}),
      yardRevision: (home.yardRevision ?? 0) + 1,
    }
  }
  if (part === 'home' && saved.home) {
    const next = interior(saved.home.value)
    if (home.cooking) throw Error('요리가 끝나면 집 배치를 불러와 주세요.')
    if (next.places?.some((s) => product(s.item) && !owned.includes(s.item as ProductId)))
      throw Error('이 기기에서 보유가 확인되지 않은 가구가 있어 기존 배치를 유지했어요.')
    return { ...home, ...next, revision: (home.revision ?? 0) + 1 }
  }
  throw Error('계정에 저장된 배치가 없어요.')
}
