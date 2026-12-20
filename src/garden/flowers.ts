import { destinations } from '../game.ts'
import { canUseFlower, describeFlower, flowerById, type Flower } from './flowerCatalog.ts'
import type { Entry, Profiles, Role } from '../pair.ts'
import { plots, type Beds } from './garden.ts'
import { readLife, type GardenLife } from './gardenLife.ts'

export const stems = 3
export const noteLimit = 120
export type Basket = { flowers: number; bouquets: number; received: number }
export const emptyBasket = (): Basket => ({ flowers: 0, bouquets: 0, received: 0 })

export function bouquetMemory(
  profiles: Profiles,
  from: Role,
  stage: number,
  day: string,
  note: string,
  flower?: Flower,
): Entry {
  const sender = profiles[from].nickname
  const other = profiles[1 - from].nickname
  const title = '💐 ' + destinations[stage] + '에서 꽃다발을 선물했어요.\n' + sender + ' → ' + other
  return {
    id: '',
    kind: '일기',
    author: from,
    day,
    time: '',
    text:
      title + (flower ? '\n' + describeFlower(flower) : '') + (note.trim() ? '\n“' + note.trim() + '”' : ''),
  }
}

export const growMs = 15_000
export type Plant = { id: string; flowerId: string; planter: Role; bloomAt: number | null }
export type GardenCommand =
  { action: 'plant'; flowerId: string } | { action: 'water' | 'harvest'; plantId: string }

// A new planting has a new ID, so delayed commands cannot affect its successor.
export function tendGarden(
  plant: Plant | null,
  input: GardenCommand,
  role: Role,
  now: number,
  unlocked: string[] = [],
): Plant | null {
  if (input.action === 'plant') {
    if (plant) throw Error('이미 자라는 꽃이 있어요.')
    if (!canUseFlower(input.flowerId, unlocked)) throw Error('도감에서 꽃을 다시 골라 주세요.')
    return { id: crypto.randomUUID(), flowerId: input.flowerId, planter: role, bloomAt: null }
  }
  if (!plant || input.plantId !== plant.id) throw Error('정원의 꽃이 바뀌었어요. 다시 확인해 주세요.')
  if (input.action === 'water') {
    if (plant.planter === role) throw Error('꽃을 심은 친구의 짝이 물을 줄 수 있어요.')
    if (plant.bloomAt !== null) throw Error('이미 물을 줬어요.')
    return { ...plant, bloomAt: now + growMs }
  }
  if (plant.bloomAt === null || plant.bloomAt > now) throw Error('꽃이 다 피면 수확해 주세요.')
  return null
}

export function gardenMemory(profiles: Profiles, plant: Plant, author: Role, day: string): Entry {
  const flower = flowerById(plant.flowerId)
  const text =
    '🌱 둘만의 정원에서 함께 키운 꽃을 수확했어요.\n심기 · ' +
    profiles[plant.planter].nickname +
    '   물 주기 · ' +
    profiles[1 - plant.planter].nickname
  return {
    id: crypto.randomUUID(),
    author,
    day,
    time: '',
    kind: '일기',
    text: text + (flower ? '\n' + describeFlower(flower) : ''),
  }
}

export type PersonalDiary = {
  house?: import('../home/home.ts').Home
  entries: Entry[]
  basket: Basket
  garden: Plant | null
  beds: Beds
  life: GardenLife
}
export function readDiary(raw: string | null): PersonalDiary {
  const saved = JSON.parse(raw || '[]')
  // Legacy personal journals contained only the entries array.
  if (Array.isArray(saved))
    return {
      entries: saved,
      basket: emptyBasket(),
      garden: null,
      beds: plots.map(() => null),
      life: readLife(),
    }
  if (!Array.isArray(saved?.entries)) throw Error('저장된 다이어리를 확인해 주세요.')
  const basket = emptyBasket()
  for (const k of Object.keys(basket) as (keyof Basket)[]) {
    const n = saved.basket?.[k]
    if (Number.isSafeInteger(n) && n >= 0) basket[k] = n
  }
  const beds = plots.map((_, i) => {
    const g = Array.isArray(saved.beds) ? saved.beds[i] : i === 0 ? saved.garden : null
    return g &&
      typeof g.id === 'string' &&
      typeof g.flowerId === 'string' &&
      (g.planter === 0 || g.planter === 1) &&
      (g.bloomAt === null || Number.isSafeInteger(g.bloomAt))
      ? g
      : null
  })
  return {
    entries: saved.entries,
    basket,
    garden: beds[0],
    beds,
    life: readLife(saved.life),
    house: saved.house,
  }
}

export function updateBasket(diary: PersonalDiary, action: 'pick' | 'craft' | Entry): PersonalDiary | null {
  const basket = { ...diary.basket }
  let entries = diary.entries
  if (action === 'pick') basket.flowers++
  else if (action === 'craft') {
    if (basket.flowers < stems) return null
    basket.flowers -= stems
    basket.bouquets++
  } else {
    if (!basket.bouquets) return null
    basket.bouquets--
    basket.received++
    entries = [{ ...action, id: crypto.randomUUID() }, ...entries]
  }
  return { ...diary, entries, basket }
}
