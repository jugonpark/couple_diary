import type { Entry, Role, Profile } from '../pair.ts'
import { recipeById } from '../cooking/campDinner.ts'
import { gardenDay } from '../garden/gardenLife.ts'
import { angle, type Angling, type FishingState } from '../travel/angling.ts'
import { ornaments, available, byId, found, fedToday } from '../travel/wildlife.ts'
import { collect, fishing, biteDelay, biteEnd } from '../travel/trails.ts'
import {
  yardLayout,
  initialYard,
  sanitizeIslandTier,
  validateYardInventory,
  validateYardProps,
  type IslandTier,
  type YardInventoryItem,
  type YardPlacedProp,
  type YardSpot,
} from './yard.ts'
import { decodeStep } from './homeZone.ts'
import { rooms, type Room } from '../shop/interior.ts'
import type { Mood } from '../feelings.ts'
import { validEntry } from '../pair.ts'
import {
  product,
  positions,
  renovate,
  conflict,
  type ProductId,
  type Renovation,
  type Plan,
} from '../shop/interior.ts'

export const furniture = {
  stove: '주방',
  windowSeat: '소파',
  bed: '침대',
  plants: '화분',
  table: '식탁',
  shelf: '책장',
}
export type Piece = keyof typeof furniture
export const pieces = Object.keys(furniture) as Piece[]
export const themes = { peach: '살구빛', mint: '숲속 민트', violet: '라일락' }
export type Theme = keyof typeof themes
export const dishes = ['surf-and-turf-skewer', 'gambas', 'camp-platter', 'clam-butter-stew']
export type Leisure = 'tv' | 'rain'
export type Activity = Piece | 'auto' | Leisure | ProductId
import {collection,setDisplay,type Display,type DisplayChange} from './display.ts'
export type Home = Plan & {
  display?: Display
  yard?: number
  yardSpots?: YardSpot[]
  yardRevision?: number
  islandTier?: IslandTier
  yardProps?: YardPlacedProp[]
  yardInventory?: YardInventoryItem[]
  steps?: Partial<Record<Role, { x: number; z: number; room: Room }>>
  messages?: { author: Role; time: number; text: string }[]
  marks?: Record<string, number>
  casts?: Partial<Record<Role,{stage:number;at:number}>>
  supperDay?: string
  rare?: Record<string,number>
  fishingState?: FishingState
  fishNames?: Record<string,string>
  decorTank?: number[]
  tank?: string[]
  fish?: { meals: number; fed: string; by?: number }
  lastDate?: Partial<Record<Leisure, string>>
  layout: Piece[]
  theme: Theme
  activities: [Activity, Activity]
  cooking: null | { recipe: string; start: number; end: number; chef: Role; joined: boolean }
  meal: string | null
}
export type HomeChange =
  | DisplayChange
  | { type: 'yard'; index: number; spot?: YardSpot; revision?: number }
  | {
      type: 'yardProp'
      op: 'place' | 'move'
      prop: Omit<YardPlacedProp, 'owner'>
      revision: number
    }
  | { type: 'yardProp'; op: 'remove'; id: string; revision: number }
  | { type: 'step'; room: Room; x: number; z: number }
  | { type: 'message'; text: string }
  | { type: 'cast'; stage:number }
  | { type: 'collect'; stage: number; site: number; retry?:boolean }
  | Renovation
  | { type: 'use'; value: ProductId }
  | Angling
  | {type:'nameFish'; id:string; name:string}
  | {type:'decorateTank'; slot:number; ornament:number}
  | { type: 'stock'; id: string; add: boolean }
  | { type: 'feed' }
  | { type: 'portrait'; image: string }
  | { type: 'leisure'; value: Leisure }
  | { type: 'swap'; a: Piece; b: Piece; from: number; to: number }
  | { type: 'theme'; value: Theme }
  | { type: 'act'; value: Piece | 'auto' }
  | { type: 'cook'; recipe: string }
  | { type: 'join' | 'serve'; start: number }
export const newHome = (): Home => ({
  layout: [...pieces],
  theme: 'peach',
  activities: ['auto', 'auto'],
  cooking: null,
  meal: null,
})
export function readHome(data?: Home): Home {
  if (
    !data ||
    !Array.isArray(data.layout) ||
    data.layout.length !== 6 ||
    !pieces.every((p) => data.layout.includes(p)) ||
    !Object.hasOwn(themes, data.theme) ||
    !Array.isArray(data.activities) ||
    data.activities.length !== 2 ||
    !data.activities.every(
      (p) => p === 'auto' || p === 'rain' || p === 'tv' || pieces.includes(p as Piece) || !!product(p),
    )
  )
    return newHome()
  if (
    data.cooking &&
    (!dishes.includes(data.cooking.recipe) ||
      !Number.isFinite(data.cooking.end) ||
      !Number.isFinite(data.cooking.start))
  )
    return newHome()
  if (data.islandTier !== undefined) data.islandTier = sanitizeIslandTier(data.islandTier)
  return data
}
export function changeHome(
  current: Home,
  change: HomeChange,
  role: Role,
  now: number,
  owned: ProductId[] = [],
  shared = false,
  bothPresent = true,
  displayAccess?: {photoAllowed:(id:string)=>boolean;bottle:boolean},
): { home: Home; entry?: Entry; stars?: number } {
  const home = structuredClone(current)
  const c = home.cooking
  const working = c && (role === c.chef || c.joined)
  if (['act', 'use', 'leisure', 'join', 'cook'].includes(change.type) && home.steps) delete home.steps[role]
  if (
    !shared &&
    home.steps &&
    (change.type === 'leisure' || (change.type === 'use' && change.value === 'mirror'))
  )
    delete home.steps[(1 - role) as Role]
  switch (change.type) {
    case 'step': {
      const { room, x, z } = change
      if (working) throw Error('먼저 요리를 마쳐 주세요.')
      const decoded = decodeStep({ room, x, z }, !!home.expanded)
      if (!decoded)
        throw Error('걸어갈 수 있는 바닥이나 산책로를 골라 주세요.')
      home.activities[role] = 'auto'
      home.steps ??= {}
      home.steps[role] = { x: decoded.x, z: decoded.z, room: decoded.room }
      break
    }
    case 'message': {
      if (!shared || typeof change.text !== 'string' || !change.text.trim() || change.text.length > 240)
        throw Error('240자 이내로 적어 주세요.')
      const messages = (home.messages ??= [])
      if (messages.some((m) => m.author === role && now - m.time < 400))
        throw Error('잠시 뒤 다시 보내 주세요.')
      messages.push({ author: role, time: now, text: change.text.trim() })
      home.messages = messages.slice(-50)
      break
    }
    case 'cast': {
      if(!shared)role=0
      if(![0,1,2].includes(change.stage)||(((home.marks?.[change.stage+'-'+fishing]??0)&(1<<role))&&!available(home,change.stage,fishing,role,now)))throw Error('이곳에서 낚시를 마쳤어요.')
      home.casts??={}
      home.casts[role]={stage:change.stage,at:now}
      break
    }
    case 'collect': {
      if(change.site===fishing){
        const who=shared?role:0
        const cast=home.casts?.[who]
        if(!cast||cast.stage!==change.stage||now-cast.at<biteDelay||now-cast.at>=biteEnd)throw Error('찌가 잠길 때 낚아채 주세요.')
        delete home.casts![who]
      }
      if (!shared) role = 0
      const bonus = available(home,change.stage,change.site,role,now)
      let find:string
      if(change.retry){
        if(!bonus || !((home.marks?.[change.stage+'-'+change.site]??0)&(1<<role))) throw Error('희귀 생물의 등장 조건을 확인해 주세요.')
        find = '희귀 발견 · '+bonus.name
      } else {
        find = collect(home, change.stage, change.site, role)
        if(bonus) find += ' · 희귀 발견! '+bonus.name
      }
      if(bonus){
        home.rare ??= {}
        home.rare[bonus.id]=found(home,bonus)|(1<<role)
      }
      return {
        home,
        stars: 10,
        entry: {
          author: role,
          id: '',
          day: gardenDay(now).replaceAll('-', '.'),
          time: '',
          kind: '일기',
          text: ['공원', '한강', '바닷가'][change.stage] + ' 산책 · ' + find,
        },
      }
    }
    case 'expand':
    case 'remove':
    case 'place': {
      if (c && (change.type === 'expand' || change.spot?.item === 'stove'))
        throw Error('요리를 마친 뒤 주방을 옮겨 주세요.')
      renovate(home, change, owned)
      if (change.type === 'remove')
        for (const i of [0, 1]) if (home.activities[i] === change.spot.item) home.activities[i] = 'auto'
      break
    }
    case 'use': {
      const item = change.value
      if (!product(item) || !positions(home).some((s) => s.item === item))
        throw Error('먼저 집에 가구를 놓아 주세요.')
      if (working || (!shared && item === 'mirror' && c)) throw Error('먼저 요리를 마쳐 주세요.')
      home.activities[role] = item
      if (!shared && item === 'mirror') home.activities[1 - role] = item
      break
    }
    case 'angle':
      return angle(home,change,shared?role:0,now,shared)
    case 'nameFish':
    case 'decorateTank':
    case 'stock': {
      if (home.activities[role] !== 'aquarium' || !positions(home).some(s=>s.item==='aquarium'))
        throw Error('수족관으로 와 주세요.')
      if(change.type==='decorateTank'){
        const {slot,ornament}=change
        if(!Number.isInteger(slot)||slot<0||slot>2||!Number.isInteger(ornament)||!ornaments[ornament])throw Error('장식이나 위치를 다시 골라 주세요.')
        home.decorTank??=[0,0,0]
        home.decorTank[slot]=ornament
        break
      }
      const s=byId.get(change.id)
      if(!s?.fish || !found(home,s))throw Error('두 사람이 잡은 물고기만 넣을 수 있어요.')
      if(change.type==='nameFish'){
        if(typeof change.name!=='string'||change.name.trim().length>12||/[\x00-\x1f]/.test(change.name)) throw Error('이름은 12자까지 쓸 수 있어요.')
        home.fishNames??={}
        if(change.name.trim())home.fishNames[s.id]=change.name.trim()
        else delete home.fishNames[s.id]
        break
      }
      const tank=home.tank??=[]
      if(change.add){
        if(tank.includes(s.id)||tank.length>=3)throw Error('수족관에 빈자리가 있는지 확인해 주세요.')
        tank.push(s.id)
      }else home.tank=tank.filter(id=>id!==s.id)
      break
    }
    case 'feed': {
      if (home.activities[role] !== 'aquarium' || !positions(home).some((s) => s.item === 'aquarium'))
        throw Error('수족관으로 와 주세요.')
      const fed = gardenDay(now)
      if (fedToday(home,fed,role,shared)) throw Error('오늘은 이미 먹이를 줬어요.')
      const by = (home.fish?.fed===fed ? home.fish.by??0 : 0) | (1<<role)
      home.fish = { fed, by, meals: (home.fish?.meals ?? 0) + 1 }
      break
    }
    case 'portrait': {
      if (
        !bothPresent ||
        !home.activities.every((a) => a === 'mirror') ||
        !positions(home).some((s) => s.item === 'mirror')
      )
        throw Error('둘 다 거울 앞에 서 주세요.')
      const entry: Entry = {
        id: '',
        author: role,
        day: gardenDay(now).replaceAll('-', '.'),
        time: '',
        kind: '사진',
        text: '🪞 둘만의 집 · 달빛 거울 앞에서 함께 찍은 사진',
        image: change.image,
      }
      if (!validEntry(entry)) throw Error('사진을 다시 찍어 주세요.')
      return { home, entry }
    }
    case 'leisure': {
      if (working || (!shared && c)) throw Error('먼저 요리를 마쳐 주세요.')
      const value = change.value
      if (value !== 'tv' && value !== 'rain') throw Error('활동을 다시 골라 주세요.')
      home.activities[role] = value
      if (!shared) home.activities[1 - role] = value
      const day = gardenDay(now).replaceAll('-', '.')
      if (bothPresent && home.activities[1 - role] === value && home.lastDate?.[value] !== day) {
        home.lastDate = { ...home.lastDate, [value]: day }
        return {
          home,
          entry: {
            id: '',
            author: role,
            day,
            kind: '일기',
            time: '',
            text:
              value === 'tv'
                ? '📺 둘만의 집 · 소파에 나란히 앉아 TV를 보며 웃었어요.'
                : '🌧 둘만의 집 · 창가에 앉아 함께 빗소리를 들었어요.',
          },
        }
      }
      break
    }
    case 'swap': {
      const { a, b, from, to } = change
      if (
        !pieces.includes(a) ||
        !pieces.includes(b) ||
        a === b ||
        !Number.isInteger(from) ||
        !Number.isInteger(to) ||
        home.layout[from] !== a ||
        home.layout[to] !== b
      )
        throw Error('배치가 바뀌었어요. 다시 골라 주세요.')
      if (c && (a === 'stove' || b === 'stove')) throw Error('요리를 마친 뒤 주방을 옮겨 주세요.')
      if (home.places) {
        const first = home.places.find((p) => p.item === a)!,
          second = home.places.find((p) => p.item === b)!
        const rest = home.places.filter((p) => p !== first && p !== second)
        for (const s of [
          { ...first, item: b },
          { ...second, item: a },
        ]) {
          if (conflict(s, rest, !!home.expanded)) throw Error('자리가 좁아요. 자유 배치를 이용해 주세요.')
          rest.push(s)
        }
        home.places = rest
      }
      home.revision = (home.revision ?? 0) + 1
      home.layout[from] = b
      home.layout[to] = a
      break
    }
    case 'display':
      if(!displayAccess)throw Error('전시할 공간을 먼저 확인해 주세요.')
      home.display=setDisplay(home.display,change,collection(home.marks,displayAccess.bottle),displayAccess.photoAllowed)
      break
    case 'yard':
      if(!Number.isInteger(change.index)||change.index<0||change.index>=4) throw Error('마당 소품을 확인해 주세요.')
      if (change.revision !== undefined && change.revision !== (home.yardRevision ?? 0))
        throw Error('마당이 바뀌었어요. 새 위치를 확인한 뒤 다시 놓아 주세요.')
      {
        const spots = [...(home.yardSpots ?? initialYard)]
        const bit = 1 << change.index
        if (change.spot !== undefined) {
          if (!change.spot) throw Error('위치를 확인해 주세요.')
          spots[change.index] = change.spot
          home.yard = (home.yard ?? 3) | bit
        } else home.yard = (home.yard ?? 3) ^ bit
        home.yardSpots = yardLayout(spots, home.yard, home.yardProps)
        home.yardRevision = (home.yardRevision ?? 0) + 1
      }
      break
    case 'yardProp': {
      if (
        typeof change.revision !== 'number' ||
        !Number.isSafeInteger(change.revision) ||
        change.revision !== (home.yardRevision ?? 0)
      )
        throw Error('마당이 바뀌었어요. 새 위치를 확인한 뒤 다시 놓아 주세요.')
      const owner = shared ? 'shared' : 'personal'
      const tier = sanitizeIslandTier(home.islandTier)
      const currentProps = Array.isArray(home.yardProps) ? [...home.yardProps] : []
      const currentInv = Array.isArray(home.yardInventory) ? [...home.yardInventory] : []
      let nextProps: YardPlacedProp[]
      let nextInv: YardInventoryItem[] = currentInv
      if (change.op === 'remove') {
        const target = currentProps.find((p) => p.id === change.id)
        if (typeof change.id !== 'string' || !target)
          throw Error('치울 마당 소품을 찾을 수 없어요.')
        nextProps = currentProps.filter((p) => p.id !== change.id)
        // Stow into yardInventory so the item is preserved and can be re-placed later!
        if (!currentInv.some((s) => s.id === target.id)) {
          nextInv = [...currentInv, { id: target.id, item: target.item, owner }]
        }
      } else if (change.op === 'place') {
        if (!change.prop || typeof change.prop !== 'object') throw Error('마당 소품 정보를 확인해 주세요.')
        if (currentProps.some((p) => p.id === change.prop.id)) throw Error('이미 배치된 소품이에요.')
        const stowed = currentInv.find((s) => s.id === change.prop.id)
        if (!stowed) throw Error('보유한 마당 소품만 놓을 수 있어요.')
        if (change.prop.item !== stowed.item) throw Error('보관 중인 소품의 종류가 맞지 않아요.')
        nextInv = currentInv.filter((s) => s.id !== stowed.id)
        nextProps = [...currentProps, { ...change.prop, item: stowed.item, owner }]
      } else if (change.op === 'move') {
        if (!change.prop || typeof change.prop !== 'object') throw Error('마당 소품 정보를 확인해 주세요.')
        const idx = currentProps.findIndex((p) => p.id === change.prop.id)
        if (idx < 0) throw Error('옮길 마당 소품을 찾을 수 없어요.')
        const existing = currentProps[idx]
        if (change.prop.item !== undefined && change.prop.item !== existing.item)
          throw Error('이동할 소품의 종류는 바꿀 수 없어요.')
        nextProps = currentProps.map((p, i) =>
          i === idx
            ? { id: existing.id, item: existing.item, owner, x: change.prop.x, z: change.prop.z, turn: change.prop.turn }
            : p,
        )
      } else {
        throw Error('마당 배치 동작을 확인해 주세요.')
      }
      home.yardProps = validateYardProps(nextProps, {
        tier,
        expectedOwner: owner,
        spots: home.yardSpots ?? initialYard,
        mask: home.yard ?? 3,
      })
      home.yardInventory = validateYardInventory(nextInv, {
        expectedOwner: owner,
        placedIds: new Set(home.yardProps.map((p) => p.id)),
      })
      home.yardRevision = (home.yardRevision ?? 0) + 1
      break
    }
    case 'theme':
      if (typeof change.value !== 'string' || !Object.hasOwn(themes, change.value))
        throw Error('테마를 확인해 주세요.')
      home.theme = change.value
      break
    case 'act':
      if (working) throw Error('먼저 요리를 마쳐 주세요.')
      if (change.value !== 'auto' && (!pieces.includes(change.value) || change.value === 'stove'))
        throw Error('가구를 다시 골라 주세요.')
      home.activities[role] = change.value
      break
    case 'cook':
      if (c || !dishes.includes(change.recipe)) throw Error('주방과 메뉴를 다시 확인해 주세요.')
      home.cooking = { recipe: change.recipe, start: now, end: now + 10000, chef: role, joined: false }
      home.activities[role] = 'stove'
      break
    case 'join':
      if (!c || c.start !== change.start || c.chef === role || c.joined || now >= c.end)
        throw Error('이미 요리가 끝났거나 참여한 요리예요.')
      c.joined = true
      c.end = now + Math.ceil((c.end - now) * 0.6)
      home.activities[role] = 'stove'
      break
    case 'serve': {
      if (!c || c.start !== change.start || now < c.end)
        throw Error('요리 상태가 바뀌었어요. 다시 확인해 주세요.')
      home.cooking = null
      home.meal = c.recipe
      home.activities[c.chef] = 'table'
      if (c.joined) home.activities[1 - c.chef] = 'table'
      const entry: Entry = {
        id: '',
        day: gardenDay(now).replaceAll('-', '.'),
        kind: '일기',
        time: '',
        author: role,
        text:
          '🏡 둘만의 집 · ' +
          recipeById(c.recipe)!.name +
          '\n' +
          (c.joined ? '둘이 함께 요리하고 식탁에 차렸어요.' : '따뜻한 한 끼를 식탁에 차렸어요.'),
      }
      const stars = home.supperDay === entry.day ? 0 : c.joined ? 20 : 10
      home.supperDay = entry.day
      return { home, entry, stars }
    }
    default:
      throw Error('집에서 할 일을 다시 골라 주세요.')
  }
  return { home }
}
const favorites = { bear: 'table', raccoon: 'plants', rabbit: 'windowSeat', cat: 'shelf' } as const
export function routine(
  profile: Profile,
  mood: Mood,
  turn: number,
  meal: string | null,
  placed: ProductId[] = [],
): Piece | ProductId {
  if (placed.length && turn % 2 === 0 && mood !== 'sleepy') {
    const favorite = { bear: 'fridge', raccoon: 'mirror', rabbit: 'speaker', cat: 'aquarium' } as const
    const feeling = { bright: 'speaker', fond: 'mirror', gentle: 'aquarium', peaceful: 'pouf' } as const
    const choice = turn % 4 === 0 ? feeling[mood] : favorite[profile.species]
    return placed.includes(choice) ? choice : placed[Math.floor(turn / 2) % placed.length]
  }
  if (turn % 3 === 0)
    return mood === 'sleepy'
      ? 'bed'
      : mood === 'gentle' || mood === 'fond'
        ? 'windowSeat'
        : mood === 'bright'
          ? 'plants'
          : 'shelf'
  if (turn % 3 === 1) return favorites[profile.species]
  return meal ? 'table' : profile.personality === '활발한' ? 'plants' : 'windowSeat'
}
