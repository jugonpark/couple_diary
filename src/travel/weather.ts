import { gardenDay, type Season } from '../garden/gardenLife.ts'
export const skies = ['맑음', '흐림', '비', '눈'] as const
export type Weather = (typeof skies)[number]
// A shared forecast for each three-hour Seoul time slot, independent of device locale.
export function weatherAt(now: number, season: Season): Weather {
  const slot = Math.floor((now + 9 * 3600000) / 10800000)
  const seed = Number(gardenDay(now).replaceAll('-', '')) + slot
  const roll = (Math.imul(seed, 2654435761) >>> 0) % 100
  if (roll < 48) return '맑음'
  if (roll < (season === '여름' ? 65 : 78)) return '흐림'
  return season === '겨울' ? '눈' : '비'
}
