import type { Role } from './pair.ts'
import { itemById } from './shop/wardrobe.ts'
export const papers = { peach: '복숭아', mint: '민트', sky: '하늘빛' }
export const ribbons = { berry: '산딸기', honey: '꿀빛', lilac: '라일락' }
export type Wrap = { paper: keyof typeof papers; ribbon: keyof typeof ribbons; letter: string }
export type Parcel = {
  id: string
  sender: Role
  sent: number
  opened: number | null
  item: string
  price: number
} & Wrap
export function validWrap(w: Wrap | undefined): w is Wrap {
  return (
    !!w &&
    typeof w.paper === 'string' &&
    Object.hasOwn(papers, w.paper) &&
    typeof w.ribbon === 'string' &&
    Object.hasOwn(ribbons, w.ribbon) &&
    typeof w.letter === 'string' &&
    w.letter.length <= 300
  )
}
// Wardrobe totals already count opened gifts as purchases. Charge their sender instead.
export function giftCost(parcels: Parcel[], role: Role) {
  return parcels.reduce(
    (sum, g) => sum + (g.sender === role ? g.price : g.opened ? -(itemById(g.item)?.price ?? 0) : 0),
    0,
  )
}
