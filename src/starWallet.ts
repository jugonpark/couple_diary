import type { ProductId } from './shop/interior.ts'
import type { GoodId } from './shop/gardenShop.ts'
import type { Outfits } from './shop/wardrobe.ts'

export type StarWallet = {
  stars: number
  revision: number
  inventory: number
  outfits: Outfits
  furniture: ProductId[]
  gardenItems: GoodId[]
  purchaseOffset: number
  giftCost: number
  legacyXp: number
  canImport?: boolean
}
export const starRewards = { check: 10, focus: 30, discover: 10 }
export type StarEvent = { id: string; kind: keyof typeof starRewards }

export const focusMillis = 25 * 60 * 1000
export const paidTasks = 3
export type HomeActivity = Extract<
  import('./home/home.ts').HomeChange,
  { type: 'cook' | 'cast' | 'collect' | 'angle' | 'serve' | 'join' }
>
export type Command =
  | { kind: 'check' | 'add' | 'remove' | 'start' | 'pause' | 'resume' | 'finish' | 'reset'; key: string }
  | { kind: 'home'; change: HomeActivity; point?: import('./pair.ts').Point }
export type Activity = Command & { id: string }
