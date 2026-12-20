import { hybrids, describeFlower, type Hybrid } from './flowerCatalog.ts'
import { insects, insectIndex, readMuseum, type Museum } from '../travel/insects.ts'
import type { Beds } from './garden.ts'
import type { Entry, Role, Profiles } from '../pair.ts'
import { arrange, blocked, type Placement, type Edit } from '../shop/gardenShop.ts'

export const seasons = ['봄', '여름', '가을', '겨울'] as const
export type Season = (typeof seasons)[number]
const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' })
export const gardenDay = (now: number) => calendar.format(now)
export function seasonAt(now: number): Season {
  const month = Number(gardenDay(now).slice(5, 7))
  if (month < 3 || month === 12) return '겨울'
  if (month < 6) return '봄'
  if (month < 9) return '여름'
  return '가을'
}
export const places = [
  { u: -1.58, v: 3.42, name: '왼쪽 돌길' },
  { u: -0.55, v: 4.44, name: '왼쪽 입구' },
  { u: 0.55, v: 4.44, name: '오른쪽 입구' },
  { u: 1.58, v: 3.42, name: '오른쪽 돌길' },
]
export const ornaments = {
  mushroom: '버섯 가족',
  rabbit: '토끼 인형',
  house: '새집',
  lamp: '별 등불',
  empty: '비우기',
}
export type Ornament = keyof typeof ornaments
export const stages = [
  { count: 0, label: '묘목' },
  { count: 1, label: '어린 나무' },
  { count: 3, label: '꽃나무' },
  { count: 7, label: '하트 열매 나무' },
]
type Tree = { name: string; date: string; counts: [number, number]; last: [string, string] }
export type GardenLife = { museum?:Museum; tree: Tree | null; unlocked: string[]; decor: Ornament[]; layout: Placement[] }
export type LifeChange =
 | {type:"donate";id:string}
  | {type:"observe";bed:number}
  | {type:"exhibit";bed:number;add:boolean}
  | Edit
  | { type: 'cross'; id: string }
  | { type: 'tree'; name: string; date: string; edit: boolean }
  | { type: 'care' }
  | { type: 'place'; slot: number; item: Ornament }

function validDate(date: string) {
  return (
    typeof date === 'string' &&
    /^[1-9]\d{3}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0, 10) === date
  )
}
function validName(name: string) {
  return typeof name === 'string' && !!name.trim() && name.length <= 14 && !/[\u0000-\u001f]/.test(name)
}
function isItem(item: string): item is Ornament {
  return typeof item === 'string' && Object.hasOwn(ornaments, item)
}
export function readLife(raw?: Partial<GardenLife> | null): GardenLife {
  const t = raw?.tree
  const tree =
    t &&
    validDate(t.date) &&
    validName(t.name) &&
    Array.isArray(t.counts) &&
    t.counts.length === 2 &&
    t.counts.every((n) => Number.isSafeInteger(n) && n >= 0) &&
    Array.isArray(t.last) &&
    t.last.length === 2 &&
    t.last.every((d) => d === '' || validDate(d))
      ? t
      : null
  const decor = places.map((_, i) => {
    const item = raw?.decor?.[i]
    return item && isItem(item) ? item : 'empty'
  })
  const layout: Placement[] = Array.isArray(raw?.layout)
    ? raw.layout.filter((p) => typeof p?.id === 'string' && p.id !== 'new' && !blocked(p, []))
    : decor.flatMap((item, i) =>
        item === 'empty' ? [] : [{ id: 'slot-' + i, item, u: places[i].u, v: places[i].v, turn: 0 }],
      )
  return {
    tree,
    ...(raw?.museum?{museum:readMuseum(raw.museum)}:{}),
    decor,
    layout,
    unlocked: hybrids
      .filter((f) => Array.isArray(raw?.unlocked) && raw.unlocked.includes(f.id))
      .map((f) => f.id),
  }
}
export const rounds = (tree: Tree) => Math.min(...tree.counts)
export function level(tree: Tree | null) {
  return tree ? stages.filter((s) => s.count <= rounds(tree)).length : 0
}
export function bloomingParents(recipe: Hybrid, beds: Beds, now: number) {
  return recipe.parents.map((id) =>
    beds.findIndex((p) => p?.flowerId === id && p.bloomAt !== null && p.bloomAt <= now),
  )
}
export function changeLife(
  current: GardenLife,
  beds: Beds,
  change: LifeChange,
  role: Role,
  profiles: Profiles,
  now: number,
  owned: string[] = [],
  aquatic: {id:string;name:string}[] = [],
): { life: GardenLife; entry?: Entry } {
  const day = gardenDay(now)
  const life = structuredClone(current)
  const tree = life.tree
  let text = ''
  switch (change?.type) {
    case 'donate': {
      const m=life.museum=readMuseum(life.museum)
      const donations=m.donations??=[]
      const name=aquatic.find(s=>s.id===change.id)?.name ?? insects.find((_,i)=>m.seen[i] && change.id==='bug-'+i)?.name
      if(!name)throw Error('먼저 채집하거나 관찰해 주세요.')
      if(donations.some(d=>d.id===change.id))throw Error('이미 기증한 생물이에요.')
      donations.push({id:change.id,role})
      text='자연사 박물관에 '+name+' 기증 · 함께 기증한 생물 '+donations.length+'종'
      break
    }
    case 'observe':
    case 'exhibit': {
      const i=change.bed
      if(!insectIndex(i))throw Error('화단을 확인해 주세요.')
      const m=life.museum=readMuseum(life.museum)
      if(change.type==='observe'){
        if(m.seen[i]&(1<<role))throw Error('이미 관찰한 친구예요.')
        m.seen[i]|=1<<role
        text='정원 관찰 일기 · '+(i+1)+'번 화단에서 만난 '+insects[i].name+(m.seen[i]===3?' 둘이 모두 발견했어요!':'')
      }else{
        if(!m.seen[i]||typeof change.add!=='boolean')throw Error('먼저 관찰해 주세요.')
        if(!change.add)m.display=m.display.filter(n=>n!==i)
        else if(!m.display.includes(i)){
          if(m.display.length>=3)throw Error('전시 중인 곤충 하나를 내려 주세요.')
          m.display.push(i)
        }
      }
      break
    }
    case 'store':
    case 'arrange': {
      life.layout = arrange(life.layout, change, owned)
      const index = places.findIndex((_, i) => change.previous?.id === 'slot-' + i)
      if (index >= 0) life.decor[index] = 'empty'
      break
    }
    case 'cross': {
      const f = hybrids.find((f) => f.id === change.id)
      if (!f || life.unlocked.includes(f.id)) throw Error('아직 발견하지 않은 조합을 골라 주세요.')
      if (bloomingParents(f, beds, now).includes(-1))
        throw Error('두 꽃이 모두 피면 수확하기 전에 새 꽃을 발견해 주세요.')
      life.unlocked.push(f.id)
      text = '✨ 둘만의 정원에서 희귀 꽃을 발견했어요.\n' + describeFlower(f)
      break
    }
    case 'tree': {
      if (!validName(change.name) || !validDate(change.date))
        throw Error('나무 이름과 기념일을 확인해 주세요.')
      if (change.edit !== !!tree) throw Error('나무 정보가 바뀌었어요. 다시 확인해 주세요.')
      life.tree = {
        name: change.name.trim(),
        date: change.date,
        counts: tree?.counts ?? [0, 0],
        last: tree?.last ?? ['', ''],
      }
      if (!tree) text = '🌱 기념일 나무 ‘' + life.tree.name + '’을 심었어요.\n우리의 기념일 · ' + change.date
      break
    }
    case 'care': {
      if (!tree) throw Error('기념일 나무를 먼저 심어 주세요.')
      if (tree.last[role] >= day) throw Error('오늘은 이미 돌봤어요.')
      const before = level(tree)
      tree.last[role] = day
      tree.counts[role]++
      if (level(tree) > before)
        text =
          '🌳 ' +
          profiles[0].nickname +
          ' ♥ ' +
          profiles[1].nickname +
          '의 기념일 나무 ‘' +
          tree.name +
          '’\n함께 ' +
          rounds(tree) +
          '번 돌봐서 ' +
          stages[level(tree) - 1].label +
          '로 자랐어요.'
      break
    }
    case 'place': {
      const { slot, item } = change
      if (!Number.isInteger(slot) || slot < 0 || slot >= places.length || !isItem(item))
        throw Error('장식과 위치를 다시 골라 주세요.')
      const id = 'slot-' + slot
      life.layout = life.layout.filter((p) => p.id !== id)
      if (item !== 'empty') {
        const piece = { id: 'new', item, u: places[slot].u, v: places[slot].v, turn: 0 }
        life.layout = arrange(life.layout, { type: 'arrange', piece }, owned)
        life.layout[life.layout.length - 1].id = id
      }
      life.decor[slot] = item
      break
    }
    default:
      throw Error('정원 작업을 다시 확인해 주세요.')
  }
  return {
    life,
    entry: text
      ? { id: crypto.randomUUID(), author: role, kind: '일기', day: day.replaceAll('-', '.'), time: '', text }
      : undefined,
  }
}
