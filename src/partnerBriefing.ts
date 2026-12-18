import type { Pair } from './pair.ts'

export type BriefingTarget = 'day' | 'inbox' | 'garden' | 'house'

export type BriefingItem = {
  id: string
  target: BriefingTarget
  text: string
}

/**
 * Summarizes asynchronous partner activity waiting for the current member
 * (unanswered daily question, unopened parcel gifts, garden flowers waiting for water,
 * or a partner currently cooking/waiting in the shared house).
 */
export function partnerBriefing(pair: Pair | null): BriefingItem[] {
  if (!pair || pair.invite) return []
  const items: BriefingItem[] = []
  const partner = pair.profiles[1 - pair.role]?.nickname || '짝꿍'

  if (pair.daily?.today?.partnerReady && !pair.daily.today.memory) {
    items.push({
      id: 'daily:' + pair.daily.today.day,
      target: 'day',
      text: `${partner}의 오늘의 질문 답변이 도착했어요`,
    })
  }

  const unreadParcels = pair.parcels.filter((p) => p.sender !== pair.role && !p.opened).length
  if (unreadParcels > 0) {
    items.push({
      id: 'parcel:' + unreadParcels,
      target: 'inbox',
      text: `새 선물 ${unreadParcels}개가 선물함에 도착했어요`,
    })
  }

  const waitingBeds = pair.beds.filter((b) => b && b.bloomAt === null && b.planter !== pair.role).length
  if (waitingBeds > 0) {
    items.push({
      id: 'garden:' + waitingBeds,
      target: 'garden',
      text: `${partner}이(가) 심은 꽃 ${waitingBeds}송이가 물을 기다려요`,
    })
  }

  if (pair.house?.cooking && pair.house.cooking.chef !== pair.role && !pair.house.cooking.joined) {
    items.push({
      id: 'house:cooking:' + pair.house.cooking.recipe,
      target: 'house',
      text: `${partner}이(가) 둘만의 집에서 함께 요리하길 기다려요`,
    })
  }

  return items
}
