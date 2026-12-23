import { catalog as clothes } from './shop/wardrobe.ts'
import { catalog as furniture } from './shop/interior.ts'
import { goods } from './shop/gardenShop.ts'
import { flowers, hybrids } from './garden/flowerCatalog.ts'
import { stageCulinaryConfigs } from './cooking/campDinner.ts'
import { arrivals, conversations } from './seasonTalk.ts'
import { prizes } from './seasonPass.ts'
import { setPrice } from './pricing.ts'

export type Settings = Record<string, string | number>
export type Edition = { version: number; values: Settings }
export type Field = {
  key: string
  group: string
  title: string
  label: string
  value: string | number
  max: number
  min?: number
  date?: boolean
}
export const fields: Field[] = []
const setters = new Map<string, (v: string | number) => void>()
function field(
  group: string,
  id: string,
  title: string,
  obj: object,
  prop: string,
  label: string,
  max: number,
  min?: number,
  date = false,
) {
  const key = id + '.' + prop
  const value = Reflect.get(obj, prop)
  if (setters.has(key) || !['string', 'number'].includes(typeof value))
    throw Error('잘못된 콘텐츠 항목 ' + key)
  fields.push({ key, group, title, label, value, max, min, date })
  setters.set(key, (v) => {
    if (prop === 'price') setPrice(obj as { price: number }, Number(v))
    else Reflect.set(obj, prop, v)
  })
}
for (const [group, prefix, items] of [
  ['의상', 'wear', clothes],
  ['가구', 'home', furniture],
  ['정원 소품', 'garden', goods],
] as const) {
  for (const item of items) {
    const key = prefix + '.' + item.id
    field(group, key, item.name, item, 'name', '상품명', 24)
    if (item.price) field(group, key, item.name, item, 'price', prefix==='wear'?'별 조각 가격':'개인 별 조각 · 공동 핑크별 가격', 999, 1)
  }
}
for (const f of [...flowers, ...hybrids]) {
  const key = 'flower.' + f.id
  field('꽃', key, f.name, f, 'name', '꽃 이름', 20)
  field('꽃', key, f.name, f, 'meaning', '꽃말', 80)
  field('꽃', key, f.name, f, 'note', '설명', 180)
}
for (const c of Object.values(stageCulinaryConfigs)) {
  for (const i of c.ingredients)
    field('재료', 'ingredient.' + c.stage + '.' + i.id, c.placeName + ' · ' + i.name, i, 'name', '재료명', 24)
  for (const r of c.recipes) {
    const id = 'recipe.' + c.stage + '.' + r.id,
      title = c.placeName + ' · ' + r.name
    field('레시피', id, title, r, 'name', '요리 이름', 28)
    field('레시피', id, title, r, 'description', '설명', 180)
    field('레시피', id, title, r, 'cookingHint', '조리 안내', 180)
  }
}
const places = ['집 앞 공원', '한강', '바닷가', '공통']
for (const season of Object.keys(conversations) as (keyof typeof conversations)[]) {
  conversations[season].forEach((lines, stage) => {
    const title = season + ' · ' + places[stage]
    lines.forEach((_, i) =>
      field('대사', 'talk.' + season + '.' + stage, title, lines, String(i), '대사 ' + (i + 1), 50),
    )
    if (stage < 3) field('대사', 'arrival.' + season, title, arrivals[season], String(stage), '도착 인사', 50)
  })
}
const event = { title: '별빛 축제', start: '', end: '', ...prizes }
for (const [key, label] of Object.entries({ title: '행사 이름', start: '시작일', end: '종료일' }))
  field('이벤트', 'event', '기간 보상', event, key, label, 32, undefined, key !== 'title')
for (const [key, label] of Object.entries({ attendance: '출석', quest: '일일 미션', week: '주간 미션' }))
  field('이벤트', 'event', '기간 보상', event, key, label + (key==='attendance'?' 별 조각':' 핑크별'), 500, 1)

export function validate(values: unknown): Settings {
  if (!values || typeof values !== 'object' || Array.isArray(values)) throw Error('설정 형식을 확인하세요.')
  const valid: Settings = {}
  for (const [key, v] of Object.entries(values)) {
    const f = fields.find((x) => x.key === key)
    if (!f) throw Error('등록되지 않은 항목입니다.')
    if (typeof f.value === 'number') {
      if (!Number.isInteger(v) || v < f.min! || v > f.max) throw Error(f.label + ' 범위를 확인하세요.')
    } else if (
      typeof v !== 'string' ||
      v.length > f.max ||
      v !== v.trim() ||
      /[<>\x00-\x1f]/.test(v) ||
      (!f.date && !v) ||
      (f.date &&
        v &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(v) ||
          !Number.isFinite(Date.parse(v)) ||
          new Date(v).toISOString().slice(0, 10) !== v))
    )
      throw Error(f.label + ' 입력값을 확인하세요.')
    if (v !== f.value) valid[key] = v
  }
  const start = valid['event.start'],
    end = valid['event.end']
  if (!!start !== !!end || (start && start > end)) throw Error('시작일과 종료일을 순서대로 입력하세요.')
  return valid
}
export let edition: Edition = { version: 0, values: {} }
export function applyEdition(data: Edition) {
  const values = validate(data.values)
  for (const f of fields)
    if (Object.hasOwn(edition.values, f.key) || Object.hasOwn(values, f.key))
      setters.get(f.key)!(values[f.key] ?? f.value)
  edition = { version: data.version, values }
}
export function promotion(day: string, values: Settings = edition.values) {
  const start = values['event.start'],
    end = values['event.end']
  if (!start || !end || day < start || day > end) return null
  return {
    title: String(values['event.title'] ?? '별빛 축제'),
    end,
    prizes: {
      attendance: Number(values['event.attendance'] ?? prizes.attendance),
      quest: Number(values['event.quest'] ?? prizes.quest),
      week: Number(values['event.week'] ?? prizes.week),
    },
  }
}
