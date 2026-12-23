import { islandTarget } from './travel/islandWalk.ts'
import { isHeart, type HeartMood } from './reflections.ts'
import type { Outfits, ImportData } from './shop/wardrobe.ts'
import type { LiveMoment, Moment } from './moments.ts'
import type { Outing } from './travel/nearby.ts'
import type { Basket, Plant } from './garden/flowers.ts'
import type { Beds, Gardening } from './garden/garden.ts'
import type { GardenLife, LifeChange } from './garden/gardenLife.ts'
import type { GoodId } from './shop/gardenShop.ts'
import type { CampDinnerState } from './cooking/campDinner.ts'
export type Role = 0 | 1
// Role identifies the member for the lifetime of the room, independent of appearance.
export const species = ['bear', 'raccoon', 'rabbit', 'cat'] as const
export type Species = (typeof species)[number]
export const animals = { bear: '곰', raccoon: '라쿤', rabbit: '토끼', cat: '고양이' }
export const temperaments = ['능청스러운', '다정한', '활발한', '차분한'] as const
export type Profile = {
  species: Species
  nickname: string
  personality: (typeof temperaments)[number]
}
export type Profiles = [Profile, Profile]
export function defaultProfile(id: Species): Profile {
  return { species: id, nickname: animals[id], personality: temperaments[species.indexOf(id)] }
}
export function defaultProfiles(first: Species = 'bear', second: Species = 'raccoon'): Profiles {
  return [defaultProfile(first), defaultProfile(second)]
}
export function validProfile(p?: Profile): p is Profile {
  return (
    !!p &&
    species.includes(p.species) &&
    temperaments.includes(p.personality) &&
    typeof p.nickname === 'string' &&
    p.nickname.trim().length > 0 &&
    p.nickname.length <= 12 &&
    !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(p.nickname)
  )
}
export type Point = [number, number]
export type Entry = {
  version?: number
  visibility?: 'shared' | 'private'
  mood?: HeartMood | null
  reply?: string | null
  id: string
  day: string
  kind: '일기' | '약속' | '사진'
  text: string
  time: string
  author: Role
  image?: string
}
export type Pair = {
  personalWallet?: import('./starWallet.ts').StarWallet
  pinkStars?: number
  rewards?: import('./seasonPass.ts').JourneyRewards
  spaces?: import('./spaces.ts').SpaceState
  daily: import('./daily.ts').Daily
  parcels: import('./parcels.ts').Parcel[]
  giftCost: number
  purchaseOffset?: number
  house: import('./home/home.ts').Home
  partnerHome: boolean
  encounter?: import('./characters/affection.ts').Encounter
  gardenVisit?: import('./garden/gardenVisit.ts').Visit
  role: Role
  profiles: Profiles
  hats: [boolean, boolean]
  outfits: Outfits
  inventory: number
  gardenItems: GoodId[]
  furniture: import('./shop/interior.ts').ProductId[]
  sharedFurniture: import('./shop/interior.ts').ProductId[]
  sharedItems: GoodId[]
  wallet: { earned: number; owned: boolean } | null
  invite: string
  departed?: boolean
  online: boolean
  revision: number
  positions: [Point, Point]
  outing: Outing
  basket: Basket
  garden: Plant | null
  beds: Beds
  life: GardenLife
  gardenPositions: [Point, Point]
  gardenEvents: (Gardening | null)[]
  museumGuest?: Point
  partnerGardening: boolean
  campDinner: CampDinnerState
  serverNow: number
  stage: number
  hug: number
  moment: LiveMoment | null
  partnerWalking: boolean
  proposal: {
    id: string
    from: Role
    name: Moment
    seconds: number
    bouquetNote?: string
    flowerId?: string
  } | null
  bond: { total: number; today: Moment[] }
  outcome: { id: number; text: string } | null
  entries: Entry[]
  version: number
}
export type RequestData = {
  contentVersion?: number
  requestId?: string
  targetTier?: 2 | 3
  starId?:string
  eventId?:string
  skyAim?:import('./travel/starAtlas.ts').Aim
  wishRound?:number
  beacon?:import('./seasonPass.ts').Beacon|null
  tripStop?:number
  milestone?:number
  prize?: import('./seasonPass.ts').Claim
  ribbon?: boolean
  light?: number
  spotId?:string
  pick?:string
  space?: import('./spaces.ts').SpaceAction
  place?: import('./characters/affection.ts').Encounter['place']
  answerDay?: string
  answer?: string
  wrap?: import('./parcels.ts').Wrap
  reply?: string
  atHome?: boolean
  houseChange?: import('./home/home.ts').HomeChange
  piece?: import('./shop/gardenShop.ts').Placement
  action: string
  flowerId?: string
  plantId?: string
  bed?: number
  gardening?: boolean
  sharedGarden?: boolean
  change?: LifeChange
  ingredientId?: string
  recipeId?: string
  customName?: string
  dishId?: string
  reviewText?: string
  emoji?: string
  slotIndex?: number
  index?: number
  note?: string
  moment?: Moment
  nearby?: boolean
  museumPoint?: Point
  walking?: boolean
  momentId?: number
  wallet?: ImportData & {
    purchaseOffset?: number
    earned: number
    gardenItems?: GoodId[]
    furniture?: import('./shop/interior.ts').ProductId[]
  }
  sharedHouse?: boolean
  item?: string
  wear?: boolean
  profile?: Profile
  id?: string
  code?: string
  role?: Role
  entry?: Entry
  point?: Point
  stage?: number
  destination?: number
}
export function startPoints(): [Point, Point] {
  return [
    [-0.95, 0.45],
    [0.95, 0.45],
  ]
}
export function limit(point: Point, stage: number, _stamps = 0): Point {
  return islandTarget(point, stage)
}
export function validEntryFields(e: Entry) {
  if (
    !e ||
    typeof e.text !== 'string' ||
    (e.mood != null && (e.kind !== '일기' || !isHeart(e.mood))) ||
    (!e.text.trim() && !isHeart(e.mood)) ||
    e.text.length > 1800 ||
    !['일기', '약속', '사진'].includes(e.kind)
  )
    return false
  if (typeof e.day !== 'string' || !/^\d{4}\.\d{2}\.\d{2}$/.test(e.day)) return false
  const day = e.day.replaceAll('.', '-')
  const d = new Date(day + 'T00:00Z')
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== day) return false
  if (typeof e.time !== 'string' || (e.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time))) return false
  return true
}
export function validEntry(e: Entry) {
  if (!validEntryFields(e)) return false
  return e.kind === '사진'
    ? typeof e.image === 'string' &&
        /^data:image\/webp;base64,UklGR[A-Za-z0-9+/=]+$/.test(e.image) &&
        e.image.length <= 240000
    : !e.image
}
