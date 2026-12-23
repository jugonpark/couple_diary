import { adjustment } from './pricing.ts'
import {
  beret,
  has,
  itemById,
  parseWardrobe,
  spent,
  wardrobe,
  wearItem,
  type Wardrobe,
  type Outfits,
} from './shop/wardrobe.ts'
import { good, gardenSpent, paidItems, type GoodId } from './shop/gardenShop.ts'
import { product, furnitureOwned, furnitureSpent, type ProductId } from './shop/interior.ts'
export const destinations = ['집 앞 공원', '한강 피크닉', '바닷가 캠핑']
export const goal = 3
import { deviceKey, viewer } from './account.ts'
import {starRewards,focusMillis,type Activity,type Command,type HomeActivity,type StarEvent} from './starWallet.ts'
export const key = 'our-trip-v1'
export const duration = (short: boolean) => (short ? 10000 : focusMillis)
export function dateKey(time: number) {
  const d = new Date(time)
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('.')
}
export type Shot = {
  id: number
  day: string
  stage: number
  tasks: string[]
  sessions: number
  seconds: number
  reason: '여행지 도착' | '일일 목표 달성'
}
type Todo = { rewardKey?:string; id: number; text: string; done: boolean }
export const careActions = { pet: '쓰다듬기', snack: '간식 주기', hello: '인사하기' }
export type Care = keyof typeof careActions
type Friendship = { total: number; day: string; done: (Care | 'journal')[] }
export function friendship(game: Game, friend: string): Friendship {
  const saved = game.friends[friend]
  if (saved?.day === game.day) return saved
  return { total: saved?.total ?? 0, day: game.day, done: [] }
}
export const affectionLevel = (total: number) => 1 + Math.floor(total / 3)
export type Game = {
  starEvents?:StarEvent[]
  commands?:Activity[]
  focusId?:string
  focusResult?:'credited'|'local'
  starRevision?:number
  travelXp?: number
  growthPoints?: Record<string,number>
  friends: Record<string, Friendship>
  day: string
  stage: number
  stars: number
  giftCost?: number
  purchaseOffset?: number
  gardenItems: GoodId[]
  furniture: ProductId[]
  wardrobe: Wardrobe
  gauge: number
  todos: Todo[]
  sessions: number
  seconds: number
  short: boolean
  remaining: number
  end: number | null
  serial: number
  queue: Shot[]
  photos: (Shot & { image: string })[]
}
export function initial(now: number): Game {
  return {
    day: dateKey(now),
    friends: {},
    stage: 0,
    stars: 0,
    gardenItems: [],
    furniture: [],
    wardrobe: wardrobe(),
    gauge: 0,
    todos: ['물 한 잔 마시기', '가볍게 산책하기', '오늘의 일기 쓰기'].map((text, id) => ({
      text,
      id,
      done: false,
    })),
    sessions: 0,
    seconds: 0,
    short: false,
    remaining: duration(false),
    end: null,
    serial: 3,
    queue: [],
    photos: [],
  }
}
export type Action =
  | { type: 'care'; friend: string; kind: Care | 'journal' }
  | { type: 'buy'; item: string }
  | { type: 'buyDecor'; item: string }
  | { type: 'buyFurniture'; item: string }
  | { type: 'wear'; item: string; role: 0 | 1; wear: boolean }
  | { type: 'buyBeret' }
  | { type: 'wearBeret'; role: 0 | 1; wear: boolean }
  | { type: 'add'; text: string }
  | { type: 'check' | 'remove' | 'deletePhoto'; id: number }
  | { type: 'test' | 'toggle' | 'reset' | 'start' | 'pause' | 'tick' }
  | { type: 'visit'; stage: number }
  | { type: 'lifeReward'; stars: number; change?:HomeActivity; point?:import('./pair.ts').Point }
  | { type: 'shot'; id: number; image: string }
export const completed = (g: Game) => g.todos.filter((t) => t.done)

function award(g: Game, kind: 'check' | 'focus' | 'test') {
  if(kind!=='test')g=activity(g,kind)
  const gauge = g.gauge + (kind === 'check' ? 15 : 25)
  const tasks = completed(g).map((t) => t.text)
  const snapshots: Shot[] = []
  let { stage, serial } = g
  function plan(reason: Shot['reason']) {
    while (g.photos.some(photo => photo.id === serial + 1)) serial++
    snapshots.push({
      id: ++serial,
      reason,
      stage,
      day: g.day,
      tasks,
      sessions: g.sessions,
      seconds: g.seconds,
    })
  }
  if (kind !== 'test' && tasks.length + g.sessions === goal) plan('일일 목표 달성')
  if (gauge >= 100) {
    stage = (stage + 1) % destinations.length
    plan('여행지 도착')
  }
  return {
    ...g,
    gauge: gauge % 100,
    stage,
    serial,
    queue: g.queue.concat(snapshots),
  }
}
function rollover(g: Game, now: number) {
  const day = dateKey(now)
  return day === g.day ? g : { ...g, day, todos: g.todos.filter((t) => !t.done), sessions: 0, seconds: 0 }
}
// XP is granted by activities. A deposit, gift, purchase or balance refresh never grants XP.
const experience={check:10,focus:30,discover:10}
function activity(g:Game,kind:StarEvent['kind'],stars=starRewards[kind]):Game {
  return {...g,stars:g.stars+(viewer?0:stars),travelXp:travelExperience(g)+experience[kind]}
}
function enqueue(g:Game,command:Command):Game{
  return viewer?{...g,commands:[...(g.commands??[]),{...command,id:crypto.randomUUID()}]}:g
}
function timer(g:Game,kind:'finish'|'pause'|'reset'):Game{
  if(!g.focusId)return viewer&&kind==='finish'?{...g,focusResult:'local'}:g
  const next=enqueue(g,{kind,key:g.focusId})
  return kind==='pause'?next:{...next,focusId:undefined}
}
export function update(prev: Game, action: Action, now: number): Game {
  let g = prev
  if (g.end !== null && g.end <= now) {
    g = rollover(timer(g,'finish'), g.end)
    const length = duration(g.short)
    g = award(
      { ...g, end: null, remaining: length, sessions: g.sessions + 1, seconds: g.seconds + length / 1000 },
      'focus',
    )
  }
  g = rollover(g, now)
  switch (action.type) {
    case 'care': {
      const f = friendship(g, action.friend)
      if (f.done.includes(action.kind)) return g
      const next = { ...f, total: f.total + 1, done: [...f.done, action.kind] }
      return { ...g, friends: { ...g.friends, [action.friend]: next } }
    }
    case 'buyFurniture': {
      const p = product(action.item)
      if (!p || g.furniture.includes(p.id) || g.stars < p.price) return g
      return { ...g, stars: g.stars - p.price, purchaseOffset: (g.purchaseOffset ?? 0) + adjustment(p), furniture: [...g.furniture, p.id] }
    }
    case 'buyDecor': {
      const item = good(action.item)
      if (!item?.price || g.gardenItems.includes(item.id) || g.stars < item.price) return g
      return { ...g, stars: g.stars - item.price, purchaseOffset: (g.purchaseOffset ?? 0) + adjustment(item), gardenItems: [...g.gardenItems, item.id] }
    }
    case 'buy':
    case 'buyBeret': {
      const item = action.type === 'buyBeret' ? beret : itemById(action.item)
      const { inventory, outfits } = g.wardrobe
      if (!item || has(inventory, item) || g.stars < item.price) return g
      return { ...g, stars: g.stars - item.price, purchaseOffset: (g.purchaseOffset ?? 0) + adjustment(item), wardrobe: wardrobe(inventory | item.flag, outfits) }
    }
    case 'wear':
    case 'wearBeret': {
      const item = action.type === 'wearBeret' ? beret : itemById(action.item)
      const { inventory } = g.wardrobe
      if (!item || !has(inventory, item)) return g
      const outfits: Outfits = [...g.wardrobe.outfits]
      outfits[action.role] = wearItem(outfits[action.role], item, action.wear)
      return { ...g, wardrobe: wardrobe(inventory, outfits) }
    }
    case 'tick':
      return g
    case 'lifeReward':
      if(action.change)g=enqueue(g,{kind:'home',change:action.change,point:action.point?.slice() as typeof action.point})
      return action.stars>0?activity(g,'discover',action.stars):g
    case 'test':
      return award(g, 'test')
    case 'visit':
      return destinations[action.stage] ? { ...g, stage: action.stage } : g
    case 'toggle':
      g=timer(g,'reset')
      return { ...g, short: !g.short, end: null, remaining: duration(!g.short) }
    case 'start':
      if(viewer&&!g.short&&g.end===null){
        const key=g.focusId??crypto.randomUUID()
        g=enqueue({...g,focusId:key,focusResult:undefined},{kind:g.focusId?'resume':'start',key})
      }
      return g.end === null ? { ...g, end: now + g.remaining } : g
    case 'pause':
      if(g.end!==null)g=timer(g,'pause')
      return g.end === null ? g : { ...g, end: null, remaining: g.end - now }
    case 'reset':
      g=timer(g,'reset')
      return { ...g, end: null, remaining: duration(g.short) }
    case 'add': {
      const text = action.text.trim().slice(0, 60)
      if (!text) return g
      const rewardKey=viewer?crypto.randomUUID():undefined
      if(rewardKey)g=enqueue(g,{kind:'add',key:rewardKey})
      return { ...g, serial: g.serial + 1, todos: [...g.todos, { id: g.serial + 1, text, done: false, rewardKey }] }
    }
    case 'check': {
      const todo=g.todos.find(t=>t.id===action.id&&!t.done)
      if(!todo)return g
      if(todo.rewardKey||todo.id<=2)g=enqueue(g,{kind:'check',key:todo.rewardKey??String(todo.id)})
      return award(
        { ...g, todos: g.todos.map((t) => (t.id === action.id ? { ...t, done: true } : t)) },
        'check',
      )
    }
    case 'remove': {
      const todo=g.todos.find(t=>t.id===action.id&&!t.done)
      if(todo&&(todo.rewardKey||todo.id<=2))g=enqueue(g,{kind:'remove',key:todo.rewardKey??String(todo.id)})

      return { ...g, todos: g.todos.filter((t) => t.id !== action.id || t.done) }
    }
    case 'deletePhoto':
      return { ...g, photos: g.photos.filter((p) => p.id !== action.id) }
    case 'shot': {
      const shot = g.queue[0]
      if (!shot || shot.id !== action.id) return g
      return { ...g, photos: [{ ...shot, image: action.image }, ...g.photos], queue: g.queue.slice(1) }
    }
  }
}
export function restore(now: number) {
  const raw = localStorage.getItem(deviceKey(key))
  if (!raw) return initial(now)
  const g: Game = JSON.parse(raw)
  if (
    !Array.isArray(g.todos) ||
    !Array.isArray(g.queue) ||
    !Array.isArray(g.photos) ||
    !destinations[g.stage]
  )
    throw Error()
  g.wardrobe = parseWardrobe(g.wardrobe) ?? wardrobe()
  g.gardenItems = paidItems(g.gardenItems)
  g.furniture = furnitureOwned(g.furniture)
  if (!Number.isSafeInteger(g.purchaseOffset)) delete g.purchaseOffset
  g.friends ??= {}
  // Backfill only pre-XP saves. Never recalculate an existing level from the wallet.
  g.travelXp ??= wallet(g).earned
  return update(g, { type: 'tick' }, now)
}
export function wallet(g: Game) {
  return {
    earned:
      g.stars +
      (g.giftCost ?? 0) +
      (g.purchaseOffset ?? 0) +
      spent(g.wardrobe.inventory) +
      gardenSpent(g.gardenItems) +
      furnitureSpent(g.furniture),
    ...(g.purchaseOffset ? { purchaseOffset: g.purchaseOffset } : {}),
    furniture: g.furniture,
    gardenItems: g.gardenItems,
    ...g.wardrobe,
  }
}

// Spending stars never lowers a traveler's level.
export function travelExperience(game:Game) {
  return game.travelXp ?? 0
}
export function traveler(game: Game) {
  const earned = travelExperience(game)
  return { level: 1 + Math.floor(earned / 50), progress: earned % 50 }
}
