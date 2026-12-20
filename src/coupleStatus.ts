import { affectionLevel } from './game.ts'
import { gardenDay } from './garden/gardenLife.ts'
import type { Pair } from './pair.ts'

const titles = ['첫걸음', '다정한 사이', '마음 친구', '찰떡 단짝', '평생 여행자']
export function bondProgress(total: number) {
  const level = Math.min(titles.length, affectionLevel(total))
  const filled = level === titles.length ? 3 : total % 3
  return { level, title: titles[level - 1], filled, remaining: 3 - filled }
}

export function coupleDay(start: string | undefined, now: number) {
  if (!start) return null
  const today = gardenDay(now)
  if (start > today) return null
  const days = (Date.parse(today) - Date.parse(start)) / 86400000
  return Number.isInteger(days) ? days + 1 : null
}

export function partnerStatus(
  pair: Pick<Pair, 'online' | 'partnerHome' | 'partnerWalking' | 'partnerGardening'>,
  disconnected: boolean,
) {
  if (disconnected) return '연결 확인 중'
  if (!pair.online) return '오프라인'
  if (pair.partnerHome) return '둘만의 집에 있어요'
  if (pair.partnerGardening) return '정원을 돌보는 중'
  if (pair.partnerWalking) return '산책 중'
  return '접속 중'
}
