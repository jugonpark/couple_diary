import type { Pair } from '../pair.ts'
import type { Parcel } from '../parcels.ts'
import { keepsakes } from '../spaces.ts'

export type Delivery = {
  id: string
  line: string
  wrap?: Pick<Parcel, 'paper' | 'ribbon'>
}

// The actor can notice a parcel without seeing its contents or opening it.
export function waitingAtDoor(
  pair: Pick<Pair, 'parcels' | 'role' | 'spaces' | 'departed'> | null,
  seen: string[],
): Delivery | undefined {
  if (!pair || pair.departed) return
  const mail = pair.spaces?.arrivals?.find((a) => a.kind === 'mail' && !a.seen)
  const gift = pair.spaces?.mail?.[0]?.gift
  if (mail && gift !== undefined) {
    const id = 'mail-' + pair.role + '-' + mail.id + '-' + mail.sent
    if (!seen.includes(id)) return { id, line: keepsakes[gift] + ' 편지가 왔어!' }
  }
  const present = pair.parcels.find((g) => g.sender !== pair.role && !g.opened && !seen.includes(g.id))
  if (present)
    return {
      id: present.id,
      line: '선물이야! 열어 볼까?',
      wrap: { paper: present.paper, ribbon: present.ribbon },
    }

  // Leave the inbox unread. A discovery only shows the event type, never the entry.
  const lines = {
    greet: '문 앞에 네 인사가 남아 있어!',
    water: '꽃잎이 촉촉해. 네가 물을 줬구나!',
    diary: '우리 달력에 새 이야기가 생겼어!',
    bottle: '바닷가 유리병에 네 마음이 담겼어!',
  }
  const trace = pair.spaces?.arrivals?.find((a) => !a.seen && a.kind !== 'mail')
  if (trace && trace.kind !== 'mail') {
    const id = ['trace', pair.role, trace.id, trace.sent].join('-')
    if (!seen.includes(id)) return { id, line: lines[trace.kind] }
  }
}
