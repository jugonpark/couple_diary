import { basePrice } from '../pricing.ts'
export const labels = { hat: '머리', face: '얼굴', neck: '목', back: '등', hand: '손' }
export type Slot = keyof typeof labels
export const slots = Object.keys(labels) as Slot[]
// Stable bit positions, independent of display order. Bit zero preserves the original 0/1 beret saves.
function product(
  bit: number,
  id: string,
  slot: Slot,
  name: string,
  price: number,
  width: number,
  ratio: number,
) {
  return { flag: 2 ** bit, id, slot, name, price, width, ratio, url: '/characters/' + id + '.svg' }
}
export const catalog = [
  product(0, 'beret', 'hat', '딸기별 베레모', 50, 0.45, 0.5625),
  product(1, 'straw', 'hat', '햇살 밀짚모자', 90, 0.68, 0.5),
  product(2, 'beanie', 'hat', '민트 방울 비니', 80, 0.5, 0.65),
  product(3, 'crown', 'hat', '달빛 왕관', 150, 0.36, 0.7),
  product(4, 'daisy', 'hat', '들꽃 화관', 120, 0.58, 0.36),
  product(5, 'round', 'face', '동그란 안경', 50, 0.42, 0.46),
  product(6, 'shades', 'face', '노을 선글라스', 80, 0.47, 0.42),
  product(7, 'hearts', 'face', '하트 안경', 120, 0.47, 0.45),
  product(8, 'sticker', 'face', '별 스티커', 60, 0.09, 1),
  product(9, 'scarf', 'neck', '산딸기 목도리', 100, 0.41, 0.77),
  product(10, 'check', 'neck', '소풍 체크 스카프', 120, 0.36, 0.67),
  product(11, 'bell', 'neck', '방울 목걸이', 150, 0.32, 0.62),
  product(12, 'bow', 'neck', '나비넥타이', 80, 0.24, 0.62),
  product(13, 'picnic', 'back', '소풍 가방', 100, 0.34, 1.06),
  product(14, 'post', 'back', '편지 가방', 130, 0.39, 0.84),
  product(15, 'wings', 'back', '구름 날개', 200, 0.96, 0.46),
  product(16, 'tulip', 'hand', '봄빛 튤립', 50, 0.19, 1.95),
  product(17, 'coffee', 'hand', '따뜻한 커피', 70, 0.19, 1.32),
  product(18, 'camera', 'hand', '필름 카메라', 150, 0.27, 0.78),
  product(19, 'balloon', 'hand', '하트 풍선', 100, 0.32, 3.65),
]
// Render-only layer. Never serialize this bit into the shop inventory.
export const starRibbon = product(20, 'star-ribbon', 'neck', '별빛 커플 케이프', 0, 0.51, 0.57)
export function dressed(outfits: Outfits, ribbons?: [boolean, boolean]): Outfits {
  if (!ribbons) return outfits
  const apply = (role: 0 | 1) => (ribbons[role] ? wearItem(outfits[role], starRibbon, true) : outfits[role])
  return [apply(0), apply(1)]
}
export type Product = (typeof catalog)[number]
export type Outfits = [number, number]
export const beret = catalog[0]
export const itemById = (id: unknown) => catalog.find((item) => item.id === id)
export const has = (mask: number, item: Product) => !!(mask & item.flag)
export const spent = (mask: number) =>
  catalog.reduce((sum, item) => sum + (has(mask, item) ? basePrice(item) : 0), 0)
const all = catalog.reduce((m, p) => m | p.flag, 0)
export function validMask(mask: number) {
  return Number.isInteger(mask) && mask >= 0 && mask <= all
}
export function wearItem(mask: number, item: Product, wear: boolean) {
  if (!wear) return mask & ~item.flag
  for (const other of catalog) if (item.slot === other.slot) mask &= ~other.flag
  return mask | item.flag
}
export function validOutfit(mask: number, inventory: number) {
  return (
    validMask(mask) &&
    !(mask & ~inventory) &&
    catalog.every((p) => !has(mask, p) || wearItem(mask, p, true) === mask)
  )
}
export type Wardrobe = { inventory: number; outfits: Outfits; owned: boolean; wearing: [boolean, boolean] }
export function wardrobe(inventory = 0, outfits: Outfits = [0, 0]): Wardrobe {
  return {
    inventory,
    outfits,
    owned: has(inventory, beret),
    wearing: [has(outfits[0], beret), has(outfits[1], beret)],
  }
}
export type ImportData = {
  owned: boolean
  wearing: [boolean, boolean]
  inventory?: number
  outfits?: Outfits
}
export function parseWardrobe(w?: ImportData): Wardrobe | null {
  if (
    !w ||
    typeof w.owned !== 'boolean' ||
    !Array.isArray(w.wearing) ||
    w.wearing.length !== 2 ||
    !w.wearing.every((x) => typeof x === 'boolean')
  )
    return null
  if (w.inventory === undefined && w.outfits === undefined)
    return wardrobe(Number(w.owned), [Number(w.owned && w.wearing[0]), Number(w.owned && w.wearing[1])])
  const { inventory, outfits } = w
  if (
    inventory === undefined ||
    !validMask(inventory) ||
    !Array.isArray(outfits) ||
    outfits.length !== 2 ||
    !outfits.every((m) => validOutfit(m, inventory))
  )
    return null
  return wardrobe(inventory, outfits)
}
