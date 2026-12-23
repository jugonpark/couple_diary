import { dirname } from 'node:path'
import { current as readContent } from './contentStore.ts'
import { promotion } from '../src/content.ts'
import { saveOnce, withPhotoTransaction } from './database/saveOnce.ts'
import { initializePairSchema } from './database/pairSchema.ts'
import { Postgres } from './database/postgres.ts'
import {starStore} from './stars.ts'
import type { ClientConfig } from 'pg'
import { destination as walkTarget } from '../src/travel/movement.ts'
import { beaconWalkRadius } from '../src/travel/travelCoast.ts'
import { journeyRewards } from './journeyRewards.ts'
import { unlocked } from '../src/seasonPass.ts'
import { online } from './online.ts'
import { digest, HttpError } from './accounts.ts'
import {skySeason,skies,focused,scopeSpot,type Discovery} from '../src/travel/starAtlas.ts'
import {eventFor,eventTitle} from '../src/travel/celestial.ts'
import { createPhotoStorage } from './database/photoStorage.ts'
import { randomBytes, randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { beret, has, itemById, parseWardrobe, spent, wearItem, type Outfits } from '../src/shop/wardrobe.ts'
import { giftCost, validWrap, type Parcel } from '../src/parcels.ts'
import { answerLimit, questionView, isDailyRecord, type DailyRow } from '../src/daily.ts'
import { duration, type Moment } from '../src/moments.ts'
import { encounterSeconds, type Encounter } from '../src/characters/affection.ts'
import { rooms,positions as furniturePlan } from '../src/shop/interior.ts'
import { resolveRoleLocation } from '../src/home/homeZone.ts'
import {firstStroll,handPositions,sampleWalk,startHolding,steer,type HandRoute} from '../src/characters/handWalk.ts'
import {meetingPoint} from '../src/travel/nearby.ts'
import {
  bouquetMemory,
  emptyBasket,
  noteLimit,
  stems,
  tendGarden,
  gardenMemory,
  type Plant,
  type Basket,
} from '../src/garden/flowers.ts'
import { flowerById, canUseFlower } from '../src/garden/flowerCatalog.ts'
import { aquaticCollection } from '../src/travel/wildlife.ts'
import { extensions, museumLimit } from '../src/travel/museum.ts'
import { readLife, changeLife } from '../src/garden/gardenLife.ts'
import { surprise } from '../src/feelings.ts'
import { good, gardenSpent, paidItems, type GoodId } from '../src/shop/gardenShop.ts'
import { product, furnitureOwned, furnitureSpent } from '../src/shop/interior.ts'
import { ISLAND_EXPAND_COST, yardCatalogItem } from '../src/shop/yardCatalog.ts'
import { sanitizeIslandTier, validateYardInventory, type IslandTier } from '../src/home/yard.ts'
import { gardenStart, gardenLimit, inReach, newBeds, validBed, type Gardening } from '../src/garden/garden.ts'
import {
  CAMP_STAGE,
  addDishReview,
  addIngredient,
  basketForStage,
  completeCooking,
  leaveBasketForPartner,
  markCooking,
  removeIngredient,
  sanitizeCampDinnerState,
  swapDishToTable,
  type CampDinnerState,
  type DishReview,
  type TableDishMemory,
} from '../src/cooking/campDinner.ts'
import { interact, outing, togetherHere, plazas, onPlaza, type Outing } from '../src/travel/nearby.ts'
import {
  startPoints,
  validEntry,
  defaultProfiles,
  validProfile,
  type Profile,
  type Point,
  type Entry,
  type Role,
  type RequestData,
} from '../src/pair.ts'

import { visitSpots, atSpot, visitEntry, type Visit } from '../src/garden/gardenVisit.ts'
import { replyLimit } from '../src/reflections.ts'
import { samePiece } from '../src/shop/gardenShop.ts'
type Live = {
  encounter?: Encounter
  atHome: [number, number]
  gardenVisit?: Visit
  gardenPositions: [Point, Point]
  visitors: Partial<Record<Role,{point:Point;time:number}>>
  gardening: [number, number]
  gardenEvents: (Gardening | null)[]
  positions: [Point, Point]
  seen: [number, number]
  meteor?:number
  beacon: ({point:NonNullable<RequestData['beacon']>;time:number}|null)[]
  walking: [number, number]
  outing: Outing
  proposal?: {
    id: string
    name: Moment
    from: Role
    until: number
    nearby?: boolean
    bouquetNote?: string
    flowerId?: string
  }
  outcome?: { id: number; text: string; until: number }
  hug: number
  version: number
  moment?: { name: Moment; id: number; start: number; nearby?: boolean; bouquetFrom?: Role; walk?:HandRoute; credited?:boolean }
}
type Room = {
  id: string
  first: string
  second: string | null
  invite: string | null
  role: Role
  stage: number
  revision: number
}

const dayInSeoul = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' })
const timeout = 6500
import { changeHome, readHome } from '../src/home/home.ts'
import { nearbySite, stamps, fishing } from '../src/travel/trails.ts'
import {choosePart,partIds} from '../src/spaces.ts'
import {spaceStore} from './spaces.ts'
export function createPairService(file: string, options?: { uploadsDir?: string; postgres?: ClientConfig }) {
  const content = () => file === ':memory:' ? {version:0,values:{} as import('../src/content.ts').Settings} : readContent(dirname(file))
  const db = options?.postgres ? new Postgres(options.postgres) : new DatabaseSync(file)
  if (db instanceof DatabaseSync) {
    db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;')
    initializePairSchema(db)
  }
  const legacy = db.prepare(
    "SELECT SUM((length(image)-23)/4*3 - CASE WHEN image LIKE '%==' THEN 2 WHEN image LIKE '%=' THEN 1 ELSE 0 END) AS bytes FROM entries WHERE image LIKE 'data:image/webp;base64,%'",
  ).get()
  const photos = createPhotoStorage(file, options?.uploadsDir, Number(legacy?.bytes ?? 0))
  const readProfiles = db.prepare('SELECT member,species,nickname,personality FROM profiles WHERE room=?')
  const getBasket = db.prepare('SELECT flowers,bouquets,received FROM baskets WHERE room=? AND member=?')
  const readGarden = db.prepare('SELECT bed,id,flowerId,planter,bloomAt FROM garden_beds WHERE room=?')
  const getLife = db.prepare('SELECT data FROM garden_life WHERE room=?')
  const getHome = db.prepare('SELECT data FROM homes WHERE room=?')
  const putHome = db.prepare('INSERT INTO homes(room,data) VALUES(?,?) ON CONFLICT(room) DO UPDATE SET data=excluded.data')
  const spaces=spaceStore(db)
  const starsBank=starStore(db)
  function houseFor(id: string) {
    const saved = getHome.get(id) as { data: string } | undefined
    return readHome(saved && JSON.parse(saved.data))
  }
  const putLife = db.prepare('INSERT INTO garden_life(room,data) VALUES(?,?) ON CONFLICT(room) DO UPDATE SET data=excluded.data')
  function lifeFor(room: string) {
    const row = getLife.get(room) as { data: string } | undefined
    return readLife(row ? JSON.parse(row.data) : null)
  }
  function gardenFor(room: string) {
    const beds = newBeds()
    for (const { bed, ...plant } of readGarden.all(room) as (Plant & { bed: number })[])
      if (validBed(bed)) beds[bed] = plant
    return beds
  }
  const readCampBaskets = db.prepare(
    'SELECT stage,items,pickedBy,note,updatedAt,status,version FROM camp_stage_baskets WHERE room=?',
  )
  const readCampDishes = db.prepare(
    'SELECT id,stage,recipeId,dishName,ingredientsUsed,pickedBy,cookedBy,cookedAt,note,tableSlotIndex,onTable,reviews FROM camp_dishes WHERE room=? ORDER BY cookedAt DESC, rowid DESC',
  )
  const writeCampStageBasket = db.prepare(
    'INSERT INTO camp_stage_baskets(room,stage,items,pickedBy,note,updatedAt,status,version) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(room,stage) DO UPDATE SET items=excluded.items,pickedBy=excluded.pickedBy,note=excluded.note,updatedAt=excluded.updatedAt,status=excluded.status,version=excluded.version',
  )
  const insertCampDish = db.prepare(
    'INSERT INTO camp_dishes(id,room,stage,recipeId,dishName,ingredientsUsed,pickedBy,cookedBy,cookedAt,note,tableSlotIndex,onTable,reviews) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
  )
  const updateCampDishPlacement = db.prepare(
    'UPDATE camp_dishes SET onTable=?, tableSlotIndex=? WHERE id=? AND room=?',
  )
  const updateCampDishReviews = db.prepare('UPDATE camp_dishes SET reviews=? WHERE id=? AND room=?')
  function campDinnerFor(room: string): CampDinnerState {
    const basketRows = readCampBaskets.all(room) as {
      stage: number
      items: string
      pickedBy: number | null
      note: string
      updatedAt: number
      status: string
      version: number
    }[]
    const baskets: Record<number, unknown> = {}
    let maxVersion = 0
    for (const b of basketRows) {
      baskets[b.stage] = {
        items: JSON.parse(b.items),
        pickedBy: b.pickedBy,
        note: b.note,
        updatedAt: b.updatedAt,
        status: b.status,
      }
      if (b.version > maxVersion) maxVersion = b.version
    }
    const dishRows = readCampDishes.all(room) as {
      id: string
      stage: number
      recipeId: string
      dishName: string
      ingredientsUsed: string
      pickedBy: number
      cookedBy: number
      cookedAt: number
      note: string | null
      tableSlotIndex: number
      onTable: number
      reviews: string
    }[]
    const dishes: TableDishMemory[] = dishRows.map((d) => ({
      id: d.id,
      stage: typeof d.stage === 'number' ? d.stage : CAMP_STAGE,
      recipeId: d.recipeId,
      dishName: d.dishName,
      ingredientsUsed: JSON.parse(d.ingredientsUsed) as string[],
      pickedBy: d.pickedBy as Role,
      cookedBy: d.cookedBy as Role,
      cookedAt: d.cookedAt,
      note: d.note ?? undefined,
      tableSlotIndex: d.tableSlotIndex,
      onTable: d.onTable !== 0,
      reviews: JSON.parse(d.reviews || '[]') as DishReview[],
    }))
    return sanitizeCampDinnerState({
      baskets,
      dishes,
      version: maxVersion || dishes.length,
    })
  }
  const addMemory = db.prepare(
    'INSERT INTO entries(id,room,day,kind,time,author,text,image) VALUES(?,?,?,?,?,?,?,?)',
  )
  const revise = db.prepare('UPDATE rooms SET revision=revision+1 WHERE id=?')
  function storeMemory(room: string, entry: Entry) {
    addMemory.run(
      entry.id || randomUUID(),
      room,
      entry.day,
      entry.kind,
      entry.time,
      entry.author,
      entry.text,
      entry.image ?? null,
    )
    revise.run(room)
  }
  const collectFlower = db.prepare(
    'INSERT INTO baskets(room,member,flowers) VALUES(?,?,?) ON CONFLICT(room,member) DO UPDATE SET flowers=baskets.flowers+excluded.flowers',
  )
  const wrapFlowers = db.prepare(
    'UPDATE baskets SET flowers=flowers-?, bouquets=bouquets+1 WHERE room=? AND member=? AND flowers>=?',
  )
  const deliver = db.prepare(
    'UPDATE baskets SET bouquets=bouquets-1 WHERE room=? AND member=? AND bouquets>0',
  )
  const receive = db.prepare(
    'INSERT INTO baskets(room,member,received) VALUES(?,?,1) ON CONFLICT(room,member) DO UPDATE SET received=baskets.received+1',
  )
  function profilesFor(room: string) {
    const profiles = defaultProfiles()
    for (const { member, species, nickname, personality } of readProfiles.all(room) as (Profile & {
      member: Role
    })[]) {
      profiles[member] = { species, nickname, personality }
    }
    return profiles
  }
  const saveProfile = db.prepare(
    'INSERT INTO profiles(room,member,species,nickname,personality) VALUES(?,?,?,?,?) ON CONFLICT(room,member) DO UPDATE SET species=excluded.species,nickname=excluded.nickname,personality=excluded.personality',
  )
  const balance = db.prepare('SELECT w.member,w.earned,w.owned,w.wearing,COALESCE(o.delta,0) AS delta FROM wardrobes w LEFT JOIN purchase_offsets o ON w.room=o.room AND w.member=o.member WHERE w.room=?')
  const readOffset = db.prepare('SELECT delta FROM purchase_offsets WHERE room=? AND member=?')
  const addOffset = db.prepare('INSERT INTO purchase_offsets(room,member,delta) VALUES(?,?,?) ON CONFLICT(room,member) DO UPDATE SET delta=purchase_offsets.delta+excluded.delta')
  const mailbox = db.prepare(
    'SELECT id,sender,item,price,paper,ribbon,letter,sent,opened FROM parcels WHERE room=? ORDER BY sent DESC',
  )
  const credit = db.prepare(
    'INSERT INTO wardrobes VALUES(?,?,?,?,?) ON CONFLICT(room,member) DO UPDATE SET earned=CASE WHEN wardrobes.earned>excluded.earned THEN wardrobes.earned ELSE excluded.earned END',
  )
  const currentOwner = db.prepare('SELECT earned,owned,wearing FROM wardrobes WHERE room=? AND member=?')
  const getGoods = db.prepare('SELECT member,item FROM garden_goods WHERE room=?')
  const getFurniture = db.prepare('SELECT member,item FROM furniture_goods WHERE room=?')
  const addFurniture = db.prepare('INSERT INTO furniture_goods VALUES(?,?,?) ON CONFLICT DO NOTHING')
  function furnitureFor(room: string, role?: Role) {
    return furnitureOwned(
      getFurniture
        .all(room)
        .filter((r) => role === undefined || r.member === role)
        .map((r) => r.item),
    )
  }
  const addGood = db.prepare('INSERT INTO garden_goods(room,member,item) VALUES(?,?,?) ON CONFLICT DO NOTHING')
  function goodsFor(room: string, role?: Role) {
    const rows = getGoods.all(room) as { member: Role; item: GoodId }[]
    return paidItems(rows.filter((r) => role === undefined || r.member === role).map((r) => r.item))
  }
  const purchase = db.prepare(
    'UPDATE wardrobes SET owned=owned | ? WHERE room=? AND member=? AND owned=? AND earned>=?',
  )
  const wear = db.prepare(
    'UPDATE wardrobes SET wearing=? WHERE room=? AND member=? AND wearing=? AND (owned & ?) != 0',
  )
  const active = new Map<string, Live>()
  let nextSweep = 0
  const reward = db.prepare('INSERT INTO bond_rewards VALUES(?,?,?) ON CONFLICT DO NOTHING')
  const readLetters=db.prepare('SELECT round,first,second,memory FROM star_letters WHERE room=?')
  function letters(room:string){
    return (readLetters.get(room) as {round:number;first?:string;second?:string;memory?:string}|undefined)??{round:1}
  }
  function wishView(room:string, role:Role){
    const row=letters(room)
    return {round:row.round,mine:row[role?'second':'first']??undefined,ready:!!row[role?'first':'second'],memory:row.memory??undefined}
  }
  const skyBook=db.prepare('SELECT event,day FROM sky_collection WHERE room=? ORDER BY rowid DESC')
  const lamp=db.prepare('SELECT target FROM sky_lamps WHERE room=?')
  const collect=db.prepare(`INSERT INTO sky_collection VALUES(?,?,?) ON CONFLICT(room,event)
    DO UPDATE SET day=excluded.day WHERE excluded.day BETWEEN sky_collection.event AND ? AND sky_collection.day NOT BETWEEN sky_collection.event AND ?`)
  const observations=db.prepare('SELECT id,role,day FROM star_discoveries WHERE room=? ORDER BY rowid')
  const discover=db.prepare('INSERT INTO star_discoveries(room,id,role,day) VALUES(?,?,?,?) ON CONFLICT DO NOTHING')
  const journeys = journeyRewards(db)
  const points = db.prepare('SELECT COUNT(*) AS total FROM bond_rewards WHERE room=?')
  const collected = db.prepare('SELECT moment FROM bond_rewards WHERE room=? AND day=?')
  const readAnswers = db.prepare('SELECT role,prompt,answer,memory FROM daily_answers WHERE room=? AND day=?')
  const submitAnswer = db.prepare('INSERT INTO daily_answers(room,day,role,prompt,answer) VALUES(?,?,?,?,?)')
  const loadPositions = db.prepare('SELECT * FROM last_positions WHERE room=?')
  const savePositions = db.prepare('INSERT INTO last_positions(room,stage,path,garden) VALUES(?,?,?,?) ON CONFLICT(room) DO UPDATE SET stage=excluded.stage,path=excluded.path,garden=excluded.garden')
  const readSouvenirs = db.prepare(
    'SELECT spot_id,pick_a,pick_b,result_id,updated_at FROM shared_souvenirs WHERE pair_id=? ORDER BY updated_at DESC',
  )
  const getSouvenir = db.prepare(
    'SELECT spot_id,pick_a,pick_b,result_id,updated_at FROM shared_souvenirs WHERE pair_id=? AND spot_id=?',
  )
  const putSouvenir = db.prepare(
    'INSERT INTO shared_souvenirs(pair_id,spot_id,pick_a,pick_b,result_id,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(pair_id,spot_id) DO UPDATE SET pick_a=excluded.pick_a,pick_b=excluded.pick_b,result_id=excluded.result_id,updated_at=excluded.updated_at',
  )
  function souvenirsFor(pairId: string) {
    return (
      readSouvenirs.all(pairId) as {
        spot_id: string
        pick_a: string | null
        pick_b: string | null
        result_id: string | null
        updated_at: number
      }[]
    ).map((r) => ({
      spotId: r.spot_id,
      pickA: r.pick_a,
      pickB: r.pick_b,
      resultId: r.result_id,
      updatedAt: r.updated_at,
    }))
  }
  function execute(
    input: RequestData & {
      token?: string
      revision?: number
      visibility?: 'private' | 'shared'
      spotId?: string
      pick?: string
    },
    member?: string,
    accountId?: string,
  ) {
    const { action, token, code, point } = input
    const entry = input.entry && { ...input.entry }
    if (action === 'create' || action === 'join') {
      if (input.profile !== undefined && !validProfile(input.profile))
        throw Error('캐릭터 선택을 확인해 주세요.')
      const secret = randomBytes(32).toString('hex')
      if (action === 'create') {
        if (input.role !== 0 && input.role !== 1) throw Error('캐릭터를 선택해 주세요.')
        const invite = randomBytes(9).toString('hex').toUpperCase()
        db.prepare('INSERT INTO rooms(id,first,invite,role,stage) VALUES(?,?,?,?,0)').run(
          randomUUID(),
          digest(secret),
          invite,
          input.role,
        )
      } else {
        if (
          typeof code !== 'string' ||
          !/^[A-F0-9]{18}$/.test(code) ||
          !db
            .prepare('UPDATE rooms SET second=?,invite=NULL WHERE invite=? AND second IS NULL')
            .run(digest(secret), code).changes
        )
          throw Error('초대 코드를 확인해 주세요. 한 번 사용한 코드는 다시 쓸 수 없어요.')
      }
      if (input.profile) {
        const saved = db
          .prepare('SELECT id,role FROM rooms WHERE first=? OR second=?')
          .get(digest(secret), digest(secret)) as Room
        saveProfile.run(
          saved.id,
          action === 'create' ? saved.role : 1 - saved.role,
          input.profile.species,
          input.profile.nickname.trim(),
          input.profile.personality,
        )
      }
      return { token: secret }
    }
    if (!member && (typeof token !== 'string' || token.length !== 64)) throw Error('연결 정보가 필요해요.')
    const hash = member ?? digest(token!)
    const row = db.prepare('SELECT * FROM rooms WHERE first=? OR second=?').get(hash, hash) as
      Room | undefined
    if (!row) throw Error('연결된 방을 찾을 수 없어요.')
    const role = (row.first === hash ? row.role : 1 - row.role) as Role
    const me=accountId?{id:accountId,member:hash}:undefined
    if((action==='buyFurniture' && input.sharedHouse!==undefined && typeof input.sharedHouse!=='boolean') ||
       (action==='buyDecor' && input.sharedGarden!==undefined && typeof input.sharedGarden!=='boolean'))
      throw Error('구매할 공간을 다시 확인해 주세요.')
    if(me)starsBank.account(me)
    const otherAccount=()=>{
      const member=row.first===hash?row.second:row.first
      if(!member || member.startsWith('left:'))return
      const id=db.prepare('SELECT id FROM accounts WHERE member=?').get(member)?.id
      if(id)return starsBank.account({id:String(id),member})
    }
    const now = Date.now()
    if (now >= nextSweep) {
      nextSweep = now + 60_000
      for (const [id, room] of active)
        if (room.seen.every(stamp => now - stamp > 30 * 60_000)) active.delete(id)
    }
    let live = active.get(row.id)
    if (!live) {
      const saved = loadPositions.get(row.id)
      live = {
        atHome: [0, 0],
        positions: saved?.stage === row.stage ? JSON.parse(String(saved.path)) : startPoints(),
        visitors:{},
        gardening: [0, 0],
        gardenPositions: saved ? JSON.parse(String(saved.garden)) : gardenStart(),
        gardenEvents: [null, null],
        outing: outing(),
        seen: [0, 0],
        beacon:[null,null],walking: [0, 0],
        hug: 0,
        version: now,
      }
      active.set(row.id, live)
    }
    const today = dayInSeoul.format(now)
    function prices(){
      const edition = content()
      if ((input.contentVersion ?? 0) !== edition.version) throw Error('운영 설정이 바뀌었어요. 새로고침 후 다시 시도해 주세요.')
      return edition.values
    }
    const priceFor = (kind:string,item:{id:string;price:number}) => Number(prices()[kind+'.'+item.id+'.price'] ?? item.price)
    const adjust = (amount:number) => { if(amount) addOffset.run(row.id,role,amount) }
    const yesterday = dayInSeoul.format(now - 86400000)
    const question = (day: string) => questionView(day, readAnswers.all(row.id, day) as DailyRow[], role)
    const end = (text: string) => {
      if (!live.moment && !live.proposal) return
      live.moment = undefined
      live.proposal = undefined
      live.outcome = { id: live.version + 1, text, until: now + 3200 }
    }
    // Check the previous heartbeat first. A reconnect cannot revive an old invitation.
    const recent = (stamp: number) => stamp > 0 && now - stamp < timeout
    if (!live.walking.every(recent)) end('산책 연결이 끊겨 교감을 마쳤어요.')
    for (const i of [0, 1]) if (!recent(live.walking[i])) live.outing.seats[i] = null
    live.seen[role] = now
    const departed = row.first.startsWith('left:') || !!row.second?.startsWith('left:')
    const online = !departed && recent(live.seen[1 - role])
    if (action === 'sync' && typeof input.atHome === 'boolean') live.atHome[role] = input.atHome ? now : 0
    if (action === 'sync' && typeof input.gardening === 'boolean') {
      const pos=input.museumPoint
      if(pos!==undefined){
        if(input.gardening||!Array.isArray(pos)||pos.length!==2||!pos.every(Number.isFinite))throw Error('박물관 위치를 확인해 주세요.')
        live.visitors[role]={point:museumLimit(pos,pos[0]>9.6?extensions(lifeFor(row.id).museum?.donations?.length??0):0),time:now}
      }else delete live.visitors[role]
      live.gardening[role] = input.gardening ? now : 0
    }
    const guest=live.visitors[(1-role) as Role]
    const present = (place: Encounter['place']) => {
      if (place === 'garden') return live.gardening.every(recent)
      if (!live.atHome.every(recent)) return false
      const home = houseFor(row.id)
      const loc0 = resolveRoleLocation(home, 0)
      const loc1 = resolveRoleLocation(home, 1)
      return loc0.zone === 'indoor' && loc1.zone === 'indoor' && loc0.room === place && loc1.room === place
    }
    const encounter=live.encounter
    if(encounter){
      if(!present(encounter.place)||departed)live.encounter=undefined
      else if(now>=encounter.until){
        if(encounter.start!==null)reward.run(row.id,dayInSeoul.format(encounter.until),encounter.name)
        if(encounter.walk)encounter.until=Number.MAX_SAFE_INTEGER
        else live.encounter=undefined
      }
    }
    const visit = live.gardenVisit
    if (visit && (now - visit.at > (visit.active ? 4500 : 45000) || !recent(live.gardening[visit.from])))
      live.gardenVisit = undefined
    if (action === 'sync' && typeof input.walking === 'boolean') {
      live.walking[role] = input.walking ? now : 0
      if (!input.walking) {
        live.outing.seats[role] = null
        end('산책을 끝내 교감을 마쳤어요.')
      }
    }
    if (live.proposal && now >= live.proposal.until) end('제안 시간이 지났어요.')
    if (live.moment) {
      const { name, start } = live.moment
      const finish = start + duration[name] * 1000
      // Both walkers must check in after the last frame. No reward on interrupted scenes.
      if (!live.moment.credited && live.walking.every((stamp) => stamp >= finish)) {
        const granted = reward.run(row.id, dayInSeoul.format(finish), name).changes
        if(live.moment.walk)live.moment.credited=true
        else end(granted ? '둘이 함께 해냈어요! 교감도 +1' : '오늘 이미 교감도를 받은 동작이에요.')
      }
    }
    const parcels = () => mailbox.all(row.id) as Parcel[]
    const totalSpent = (mask: number) => {
      return (
        Number(readOffset.get(row.id,role)?.delta ?? 0) +
        spent(mask) +
        giftCost(parcels(), role) +
        gardenSpent(goodsFor(row.id, role)) +
        furnitureSpent(furnitureFor(row.id, role))
      )
    }
    const bondTotal = () => Number(points.get(row.id)?.total)
    if(action==='sync' && row.second && !departed){
      const b=input.beacon
      if(b===null) live.beacon[role]=null
      else if(b){
        if(!unlocked(bondTotal(),4)||typeof b.deck!=='boolean'||!Number.isFinite(b.x)||!Number.isFinite(b.z)||Math.hypot(b.x,b.z)>(b.deck?2.5:beaconWalkRadius+1e-6))throw Error('등대섬 위치를 확인해 주세요.')
        const previous=live.beacon[role]
        const event=b.deck&&eventFor(b.event)
        live.beacon[role]={point:{x:b.x,z:b.z,deck:b.deck,...(event?{event:event.day}:{})},time:now}
        if(event && (previous?.point.event!==event.day || !recent(previous.time) || dayInSeoul.format(previous.time)!==today) &&
          live.beacon.every(v=>v?.point.event===event.day && recent(v.time))){
          const until=event.end??event.day
          collect.run(row.id,event.day,today,until,until)
        }
        journeys.stamp(row.id,3)
       }
      if(!b&&typeof input.tripStop==='number'&&input.tripStop<3)journeys.stamp(row.id,input.tripStop)
    }
    const partnerBeacon=live.beacon[1-role]
    if(action==='skyLamp'){
      const target=input.item
      if(!row.second||departed||typeof target!=='string'||(target!==''&&
        !(eventFor(target)&&skyBook.all(row.id).some(e=>e.event===target))&&
        !(Object.values(skies).flat().some(s=>s.id===target)&&observations.all(row.id).some(s=>s.id===target))))
        throw Error('우리 도감에 모은 별빛만 켤 수 있어요.')
      db.prepare('INSERT INTO sky_lamps(room,target) VALUES(?,?) ON CONFLICT(room) DO UPDATE SET target=excluded.target').run(row.id,target)
    }else if(action==='discoverStar'){
      const visitor=live.beacon[role]
      const aim=input.skyAim
      if(!row.second||departed||!visitor?.point.deck||!recent(visitor.time)||!unlocked(bondTotal(),4)||
        Math.hypot(visitor.point.x-scopeSpot.x,visitor.point.z-scopeSpot.z)>.32)
        throw Error('전망대 망원경에 가까이 다가가 주세요.')
      const season=skySeason(today), atlas=skies[season]
      const star=aim&&Number.isFinite(aim.x)&&Number.isFinite(aim.y)&&focused(aim,today)
      if(star&&input.starId!==star.id)throw Error("계절이 바뀌었어요. 밤하늘을 다시 확인해 주세요.")
      if(!star)throw Error('별빛을 렌즈 가운데에 맞춰 주세요.')
      db.exec('BEGIN IMMEDIATE')
      try{
        const added=discover.run(row.id,star.id,role,today).changes
        if(added&&observations.all(row.id).filter(r=>atlas.some(s=>s.id===r.id)).length===atlas.length*2){
          storeMemory(row.id,{id:'atlas-'+randomUUID(),author:role,kind:'일기',day:today.replaceAll('-','.'),time:'',
            text:'별빛 등대섬 · '+season+'밤의 우리 둘의 별자리 도감\n둘이 전망대 망원경으로 '+atlas.length+'개의 별자리를 모두 찾았다.\n'+atlas.map(s=>s.name).join(' · ')})
          row.revision++
        }
        db.exec('COMMIT')
      }catch(e){db.exec('ROLLBACK');throw e}
    }else if(action==='sealWish'||action==='openWishes'){
      const visitor=live.beacon[role]
      if(!row.second||departed||!visitor?.point.deck||!recent(visitor.time)||!unlocked(bondTotal(),4))
        throw Error('등대 전망대에서 소원 편지를 열어 주세요.')
      db.exec('BEGIN IMMEDIATE')
      try{
        const w=letters(row.id)
        if(action==='sealWish'){
          const round=w.memory?w.round+1:w.round
          const mine=role?'second':'first'
          const text=typeof input.note==='string'?input.note.trim():''
          if(input.wishRound!==round||(!w.memory&&w[mine]))throw Error('이미 봉인한 편지예요. 다시 확인해 주세요.')
          if(!text||text.length>240)throw Error('소원을 1~240자로 적어 주세요.')
          if(w.memory)db.prepare('DELETE FROM star_letters WHERE room=?').run(row.id)
          db.prepare('INSERT INTO star_letters(room,round,'+mine+') VALUES(?,?,?) ON CONFLICT(room) DO UPDATE SET '+mine+'=excluded.'+mine).run(row.id,round,text)
        }else{
          if(w.round!==input.wishRound)throw Error('편지 번호를 확인해 주세요.')
          if(!w.memory){
            if(!w.first||!w.second)throw Error('두 통이 모두 도착하면 열 수 있어요.')
            const profiles=profilesFor(row.id)
            const id='wish-'+randomUUID()
            storeMemory(row.id,{id,day:today.replaceAll('-','.'),author:role,kind:'일기',time:'',
              text:['별빛 등대섬 · 우리의 '+w.round+'번째 소원',profiles[0].nickname+'의 소원\n'+w.first,profiles[1].nickname+'의 소원\n'+w.second].join('\n\n')})
            db.prepare('UPDATE star_letters SET memory=?,first=NULL,second=NULL WHERE room=?').run(id,row.id)
            row.revision++
          }
        }
        db.exec('COMMIT')
      }catch(e){db.exec('ROLLBACK');throw e}
    }else if(action==='meteor'){
      const visitor=live.beacon[role]
      if(departed||!row.second||!visitor?.point.deck||!recent(visitor.time))throw Error('전망대에 올라가서 별똥별을 불러 주세요.')
      live.meteor=now
    }else if (action === 'redeemPassport'||action === 'claimPrize' || action === 'wearRibbon' || action === 'lightStar') {
      if (!row.second || departed) throw Error('커플 연결을 확인해 주세요.')
      journeys.act(row.id, role, today, bondTotal(), input, () => {
        storeMemory(row.id, {
          id:'daily-'+randomUUID(), author:role, kind:'일기', day:today.replaceAll('-','.'), time:'',
          text:'별빛 등대섬 · 우리가 고른 여섯 개의 별로 하트 별자리를 완성했다. 멀리 있어도 같은 하늘 아래에서 ♥',
        })
        row.revision++
      },action==='claimPrize'?promotion(today,prices())?.prizes:undefined,amount=>{
        if(action==='claimPrize' && input.prize==='attendance'){
          if(me)starsBank.reward('account',me.id,amount,'attendance','attendance:'+today)
          else if(!db.prepare('UPDATE wardrobes SET earned=earned+? WHERE room=? AND member=?').run(amount,row.id,role).changes)throw Error('별 조각을 먼저 동기화해 주세요.')
        }else starsBank.reward('room',row.id,amount,action+':'+(input.prize??input.milestone))
      })
    } else if (action === 'answerDay') {
      const { answerDay: day, answer } = input
      if (!row.second) throw Error('상대가 방에 참여하면 시작할 수 있어요.')
      if (day !== today && day !== yesterday)
        throw Error('날짜가 바뀌었어요. 오늘의 질문을 다시 열어 주세요.')
      if (typeof answer !== 'string' || !answer.trim() || answer.length > answerLimit)
        throw Error('답변을 240자 이내로 적어 주세요.')
      db.exec('BEGIN IMMEDIATE')
      try {
        const q = question(day)
        if (day !== today && !q.partnerReady && !q.mine) throw Error('어제 시작한 질문만 이어 쓸 수 있어요.')
        if (q.mine && q.mine !== answer.trim()) throw Error('이미 보낸 답변은 바꿀 수 없어요.')
        if (!q.mine) {
          submitAnswer.run(row.id, day, role, q.prompt, answer.trim())
          const both = question(day)
          if (both.partner) {
            const id = 'daily-' + randomUUID()
            const names = profilesFor(row.id)
            const replies = names.map((p, i) => p.nickname + ' · ' + (i === role ? both.mine : both.partner))
            storeMemory(row.id, {
              id,
              author: role,
              kind: '일기',
              day: day.replaceAll('-', '.'),
              time: '',
              text: [q.prompt, ...replies].join('\n\n'),
            })
            db.prepare('UPDATE daily_answers SET memory=? WHERE room=? AND day=?').run(id, row.id, day)
            row.revision++
            reward.run(row.id, day, 'daily:question')
          }
        }
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    } else if (action === 'sync' && input.wallet && !me) {
      // This local game imports the owner's cumulative rewards, never adds repeated balances.
      const w = parseWardrobe(input.wallet)
      const earned = input.wallet.earned
      const items = paidItems(input.wallet.gardenItems)
      const furnishings = furnitureOwned(input.wallet.furniture)
      const received = parcels().reduce(
        (mask, g) => (g.sender !== role && g.opened ? mask | (itemById(g.item)?.flag ?? 0) : mask),
        0,
      )
      const offset = input.wallet.purchaseOffset ?? 0
      const base = w ? spent(w.inventory & ~received) + gardenSpent(items) + furnitureSpent(furnishings) : 0
      if (
        !w || !Number.isSafeInteger(offset) || Math.abs(offset)>40000 ||
        (offset !== 0 && (base===0 || base+offset<1)) ||
        !Number.isSafeInteger(earned) || earned < base+offset
      )
        throw Error('별 조각 기록을 확인해 주세요.')
      if ((items.length || furnishings.length || offset) && !currentOwner.get(row.id, role)) {
        db.exec('BEGIN IMMEDIATE')
        try {
          credit.run(row.id, role, earned, w.inventory, w.outfits[role])
          adjust(offset)
          for (const item of items) addGood.run(row.id, role, item)
          for (const item of furnishings) addFurniture.run(row.id, role, item)
          db.exec('COMMIT')
        } catch (e) {
          db.exec('ROLLBACK')
          throw e
        }
      } else credit.run(row.id, role, earned, w.inventory, w.outfits[role])
    } else if(action==='handStep'){
      if(!Array.isArray(point)||point.length!==2||!point.every(Number.isFinite))throw Error('이동할 곳을 확인해 주세요.')
      const e=live.encounter
      const m=live.moment
      if(e?.walk && input.id===e.id){
        e.walk=steer(e.walk,now,point,{place:e.place,plan:furniturePlan(houseFor(row.id)),decor:lifeFor(row.id).layout})
      }else if(m?.walk && input.momentId===m.id){
        m.walk=steer(m.walk,now,point,{place:'travel',stage:row.stage,stamps:stamps(houseFor(row.id))})
      }else throw Error('손잡기가 끝났어요.')
    } else if(action==='encounter'){
      const {place,moment:name}=input
      if(!place || (place!=='garden' && !Object.hasOwn(rooms,place)) || (name!=='hold'&&name!=='hug'&&name!=='kiss')) throw Error('장소와 동작을 다시 선택해 주세요.')
      if(!present(place)||departed) throw Error('둘이 같은 공간에 들어오면 제안할 수 있어요.')
      if(live.encounter||live.gardenVisit||live.moment||live.proposal|| (place!=='garden'&&houseFor(row.id).cooking)) throw Error('진행 중인 활동을 먼저 마쳐 주세요.')
      if(place!=='living'&&place!=='garden'&&!houseFor(row.id).expanded) throw Error('아직 열리지 않은 방이에요.')
      live.encounter={id:randomUUID(),place,name,from:role,start:null,until:now+20000}
    } else if(action==='joinEncounter'||action==='endEncounter'){
      const event=live.encounter
      if(!event||event.id!==input.id) throw Error('이미 끝난 제안이에요.')
      if(action==='endEncounter'){
        if(event.walk&&now>=event.walk.at){
          const stops=handPositions(sampleWalk(event.walk,now).center,profilesFor(row.id))
          if(event.place==='garden')live.gardenPositions=stops
          else{
            let home=houseFor(row.id)
            for(const i of [0,1] as const)home=changeHome(home,{type:'step',room:event.place,x:stops[i][0],z:stops[i][1]},i,now).home
            putHome.run(row.id,JSON.stringify(home))
          }
        }
        live.encounter=undefined
      }
      else {
        if(event.from===role||event.start!==null) throw Error('상대방만 수락할 수 있어요.')
        event.start=now
        event.until=now+encounterSeconds*1000
        if(event.name==='hold')event.walk=startHolding(event,furniturePlan(houseFor(row.id)),lifeFor(row.id).layout)
      }
    } else if(action==='space'){
      if(!row.second||departed)throw Error('먼저 커플로 연결해 주세요.')
      if (input.space?.kind === 'mail') {
        if (!spaces.state(row,role).guestRoom) throw Error('공개된 집에만 편지를 남길 수 있어요.')
        saveOnce(db, photos, row.id, hash, input, () => spaces.act(row, role, input.space))
      } else spaces.act(row,role,input.space)
    } else if (action === 'house') {
      if(live.encounter && live.encounter.place!=='garden' && input.houseChange?.type!=='message') throw Error('교감을 먼저 마쳐 주세요.')
      if (!input.houseChange) throw Error('할 일을 골라 주세요.')
      if(input.houseChange.type==='angle'){
        const {stage,mode}=input.houseChange
        const atPier=(i:number)=>recent(live.walking[i]) && nearbySite(row.stage,fishing,live.positions[i])
        if(stage!==row.stage||!atPier(role)||live.moment||live.proposal)throw Error('산책 중에 낚시터로 와 주세요.')
        if(mode!=='cast'&&mode!=='catch'&&(!row.second||!atPier(1-role)))throw Error('둘이 같은 부두에 서야 해요.')
      }
      if (
        (input.houseChange.type === 'collect' || input.houseChange.type === 'cast') &&
        (input.houseChange.stage !== row.stage ||
          !recent(live.walking[role]) ||
          !nearbySite(row.stage, input.houseChange.type === 'cast' ? fishing : input.houseChange.site, live.positions[role]))
      )
        throw Error('산책 중에 표시된 장소로 다가가 주세요.')
      const change = input.houseChange
      withPhotoTransaction(db,photos,storePhoto=>{
        const before = houseFor(row.id)
        const { home, entry, stars } = changeHome(
          before,
          change,
          role,
          now,
          furnitureFor(row.id),
          true,
          recent(live.atHome[1 - role]),
          change.type==='display'?{
            photoAllowed:id=>!!db.prepare("SELECT 1 FROM entries WHERE id=? AND room=? AND visibility='shared' AND kind='사진' AND image IS NOT NULL").get(id,row.id),
            bottle:spaces.state(row,role).bottle.every(v=>v!==null)
          }:undefined,
        )
        putHome.run(row.id, JSON.stringify(home))
        if(stars && !departed)starsBank.reward('room',row.id,stars,'house:'+change.type)
        if (entry) {
          if (entry.image) entry.image = storePhoto(entry.image)!
          storeMemory(row.id, entry)
          row.revision++
        }
      })
    } else if (action === 'sendParcel' || action === 'openParcel') {
      db.exec('BEGIN IMMEDIATE')
      try {
        if(departed && action==='sendParcel')throw Error('커플 연결을 확인해 주세요.')
        const owner = currentOwner.get(row.id, role)
        if (!me && !owner) throw Error('별 조각을 먼저 동기화해 주세요.')
        if (action === 'sendParcel') {
          const item = itemById(input.item)
          const wrap = input.wrap
          if (!item || !validWrap(wrap)) throw Error('소품과 포장을 확인해 주세요.')
          const partner=otherAccount()
          const other = partner ? {owned:partner.inventory} : currentOwner.get(row.id, 1 - role)
          if (!row.second || !other) throw Error('상대가 방에 참여해 옷장을 연결하면 보낼 수 있어요.')
          if (!parcels().some((g) => g.sender === role && g.item === item.id)) {
            if (has(Number(other.owned), item)) throw Error('이미 상대의 옷장에 있는 소품이에요.')
            const price = priceFor('wear',item)
            if(me)starsBank.change('account',me.id,w=>{
              w.giftCost+=price
              return {reason:'send:'+item.id,amount:-price}
            })
            else if (Number(owner!.earned) < totalSpent(Number(owner!.owned)) + price)
              throw Error('별 조각이 부족해요.')
            db.prepare(
              'INSERT INTO parcels(id,room,sender,item,price,paper,ribbon,letter,sent) VALUES(?,?,?,?,?,?,?,?,?)',
            ).run(
              randomUUID(),
              row.id,
              role,
              item.id,
              price,
              wrap.paper,
              wrap.ribbon,
              wrap.letter.trim(),
              now,
            )
          }
        } else {
          const gift = parcels().find((g) => g.id === input.id && g.sender !== role)
          const item = itemById(gift?.item)
          if (!gift || !item) throw Error('내게 온 선물을 확인해 주세요.')
          if (!gift.opened) {
            if(me)starsBank.change('account',me.id,w=>{
              if(!has(w.inventory,item))w.giftCost-=item.price
              w.inventory|=item.flag
              return {reason:'open:'+item.id,amount:0,key:'parcel:'+gift.id}
            })
            else db.prepare('UPDATE wardrobes SET owned=owned | ? WHERE room=? AND member=?').run(
              item.flag,
              row.id,
              role,
            )
            db.prepare('UPDATE parcels SET opened=? WHERE id=?').run(now, gift.id)
          }
        }
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    } else if (action === 'expandIsland') {
      if (!row.second || departed) throw new HttpError('커플 연결을 확인해 주세요.', 400)
      const reqId = input.requestId
      if (typeof reqId !== 'string' || reqId.length < 4 || reqId.length > 80)
        throw new HttpError('요청 식별자를 확인해 주세요.', 400)
      const targetTier = input.targetTier
      if (targetTier !== undefined && targetTier !== 2 && targetTier !== 3)
        throw new HttpError('확장 단계를 확인해 주세요.', 400)
      const key = 'island:shared:expand:' + reqId
      starsBank.change('room', row.id, (w) => {
        const prior = db
          .prepare("SELECT reason FROM star_entries WHERE scope='room' AND owner=? AND receipt=?")
          .get(row.id, key) as { reason: string } | undefined
        if (prior) {
          if (targetTier !== undefined && prior.reason !== 'shared:island:expand:' + targetTier)
            throw new HttpError('같은 요청 번호로 다른 단계를 확장할 수 없어요.', 409)
          return
        }
        const home = houseFor(row.id)
        const currentTier = sanitizeIslandTier(home.islandTier)
        if (currentTier >= 3) throw new HttpError('이미 최대 단계까지 확장된 섬이에요.', 400)
        const nextTier = (currentTier + 1) as 2 | 3
        if (targetTier !== undefined && targetTier !== nextTier) {
          if (currentTier >= targetTier)
            throw new HttpError('이미 해당 단계까지 확장된 섬이에요.', 409)
          throw new HttpError('이전 단계를 먼저 확장해 주세요.', 400)
        }
        const cost = ISLAND_EXPAND_COST[nextTier]
        if (w.stars < cost) throw new HttpError('핑크별이 부족해요.', 400)
        home.islandTier = nextTier
        putHome.run(row.id, JSON.stringify(home))
        row.revision++
        return { reason: 'shared:island:expand:' + nextTier, amount: -cost, key }
      })
    } else if (action === 'buyYardProp') {
      if (!row.second || departed) throw new HttpError('커플 연결을 확인해 주세요.', 400)
      const reqId = input.requestId
      if (typeof reqId !== 'string' || reqId.length < 4 || reqId.length > 80)
        throw new HttpError('요청 식별자를 확인해 주세요.', 400)
      const catalog = yardCatalogItem(input.item)
      if (!catalog) throw new HttpError('등록되지 않은 마당 소품이에요.', 400)
      const key = 'yardProp:shared:' + reqId
      const issuedId = 'ys-' + digest(row.id + ':' + reqId).slice(0, 12)
      starsBank.change('room', row.id, (w) => {
        const prior = db
          .prepare("SELECT reason FROM star_entries WHERE scope='room' AND owner=? AND receipt=?")
          .get(row.id, key) as { reason: string } | undefined
        if (prior) {
          if (prior.reason !== 'shared:yardProp:' + catalog.id)
            throw new HttpError('같은 요청 번호로 다른 상품을 구매할 수 없어요.', 409)
          return
        }
        const home = houseFor(row.id)
        const serverTier = sanitizeIslandTier(home.islandTier)
        if (catalog.tier > serverTier)
          throw new HttpError(`${catalog.tier}단계 섬 확장 후 구매할 수 있는 소품이에요.`, 400)
        if (w.stars < catalog.price) throw new HttpError('핑크별이 부족해요.', 400)
        const nextInv = [
          ...(home.yardInventory ?? []),
          { id: issuedId, item: catalog.id, owner: 'shared' as const },
        ]
        home.yardInventory = validateYardInventory(nextInv, {
          expectedOwner: 'shared',
          placedIds: new Set((home.yardProps ?? []).map((p) => p.id)),
        })
        home.yardRevision = (home.yardRevision ?? 0) + 1
        putHome.run(row.id, JSON.stringify(home))
        row.revision++
        return { reason: 'shared:yardProp:' + catalog.id, amount: -catalog.price, key }
      })
    } else if ((action==='buyDecor' && input.sharedGarden===true)||(action==='buyFurniture' && input.sharedHouse===true)){
      if(!row.second || departed)throw Error('커플 연결을 확인해 주세요.')
      const interior=action==='buyFurniture'
      const item=interior?product(input.item):good(input.item)
      if(!item?.price)throw Error('상품을 확인해 주세요.')
      starsBank.change('room',row.id,()=>{
        const owned:readonly string[]=interior?furnitureFor(row.id):goodsFor(row.id)
        if(owned.includes(item.id))return
        const kind=interior?'home':'garden'
        const price=priceFor(kind,item)
        // Slot 2 is room-owned and never selected by either personal role.
        if(interior)addFurniture.run(row.id,2,item.id)
        else addGood.run(row.id,2,item.id)
        return {reason:kind+':'+item.id,amount:-price}
      })
    } else if (me && ['buyDecor','buyFurniture','buy','wear','buyBeret','wearBeret'].includes(action)){
      if((action==='buy'||action==='buyBeret') && parcels().some(g=>g.sender!==role&&!g.opened&&g.item===(action==='buyBeret'?beret.id:input.item)))
        throw Error('먼저 선물을 열어 주세요.')
      starsBank.purchase(me.id,input,content(),role)
    } else if (action === 'buyDecor' || action === 'buyFurniture') {
      const interior = action === 'buyFurniture'
      const item = interior ? product(input.item) : good(input.item)
      if (!item?.price) throw Error('정원 소품을 다시 골라 주세요.')
      db.exec('BEGIN IMMEDIATE')
      try {
        const owner = currentOwner.get(row.id, role) as { earned: number; owned: number } | undefined
        if (!owner) throw Error('별 조각을 먼저 동기화해 주세요.')
        const owned: readonly string[] = interior
          ? furnitureFor(row.id, input.sharedHouse ? undefined : role)
          : goodsFor(row.id, input.sharedGarden ? undefined : role)
        if (!owned.includes(item.id)) {
          const price = priceFor(interior?'home':'garden',item)
          if (owner.earned < totalSpent(owner.owned) + price) throw Error('별 조각이 부족해요.')
          if (interior) addFurniture.run(row.id, role, item.id)
          else addGood.run(row.id, role, item.id)
          adjust(price-item.price)
        }
        db.exec('COMMIT')
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    } else if (['buyBeret', 'wearBeret', 'buy', 'wear'].includes(action)) {
      const item = action === 'buyBeret' || action === 'wearBeret' ? beret : itemById(input.item)
      if (!item) throw Error('소품을 다시 골라 주세요.')
      const owner = currentOwner.get(row.id, role) as
        { earned: number; owned: number; wearing: number } | undefined
      if (!owner) throw Error('별 조각을 먼저 동기화해 주세요.')
      if (action === 'buy' || action === 'buyBeret') {
        if (parcels().some((g) => g.item === item.id && g.sender !== role && !g.opened))
          throw Error('선물함에 도착한 소품이에요. 먼저 선물을 열어 주세요.')
        if (!has(owner.owned,item)) {
          const price = priceFor('wear',item)
          db.exec('BEGIN IMMEDIATE')
          try {
            if (!purchase.run(item.flag,row.id,role,owner.owned,totalSpent(owner.owned)+price).changes)
              throw Error('별 조각이 부족해요.')
            adjust(price-item.price)
            db.exec('COMMIT')
          } catch(error){ db.exec('ROLLBACK'); throw error }
        }
      } else {
        if (typeof input.wear !== 'boolean' || !has(owner.owned, item))
          throw Error('먼저 소품을 구매해 주세요.')
        if (
          !wear.run(wearItem(owner.wearing, item, input.wear), row.id, role, owner.wearing, item.flag).changes
        )
          throw Error('착용 상태가 바뀌었어요. 다시 시도해 주세요.')
      }
    } else if (action === 'profile') {
      const profile = input.profile
      if (!validProfile(profile)) throw Error('캐릭터와 성격, 1~12자의 이름을 확인해 주세요.')
      saveProfile.run(row.id, role, profile.species, profile.nickname.trim(), profile.personality)
      end('캐릭터를 바꿔 교감을 마쳤어요.')
    } else if (action === 'sit' || action === 'stand' || action === 'pick') {
      if (!recent(live.walking[role]) || input.stage !== row.stage || live.moment || live.proposal)
        throw Error('산책 상태가 바뀌었어요. 다시 시도해 주세요.')
      const updated = { ...live.outing, seats: [...live.outing.seats] } satisfies Outing
      if (!interact(updated, role, action, row.stage, live.positions[role], now))
        throw Error('조금 더 가까이 가거나 꽃이 다시 피길 기다려 주세요.')
      if (action === 'pick') collectFlower.run(row.id, role, 1)
      live.outing = updated
    } else if (action === 'gardenVisit') {
      if(live.encounter) throw Error('교감을 먼저 마쳐 주세요.')
      const pending = live.gardenVisit
      if (pending?.active) throw Error('이미 함께 시간을 보내고 있어요.')
      const layout = lifeFor(row.id).layout
      const piece = layout.find((p) => input.piece && samePiece(p, input.piece))
      if (!piece || !['table', 'fountain'].includes(piece.item) || !live.gardening.every(recent))
        throw Error('둘 다 정원에 들어와 주세요.')
      const spots = visitSpots(piece, layout)
      if (!atSpot(spots[role], live.gardenPositions[role])) throw Error('소품 가까이 다가가 주세요.')
      if (pending && pending.from !== role) {
        if (
          !samePiece(piece, pending.piece) ||
          !atSpot(spots[pending.from], live.gardenPositions[pending.from])
        )
          throw Error('짝꿍의 위치를 다시 확인해 주세요.')
        if (piece.item === 'table') {
          storeMemory(row.id, visitEntry(piece, role, profilesFor(row.id), now))
          row.revision++
        }
        live.gardenVisit = { piece, from: role, at: now, active: true }
      } else live.gardenVisit = { piece, from: role, at: now, active: false }
    } else if (action === 'gardenCancel') {
      if (!live.gardenVisit?.active) live.gardenVisit = undefined
    } else if (action === 'anniversary') {
      const gift = surprise(lifeFor(row.id).tree, today, profilesFor(row.id))
      if (!gift) throw Error('기념일에 열 수 있어요.')
      const id = gift.entry.id + '-' + row.id
      if (!db.prepare('SELECT 1 FROM entries WHERE id=? AND room=?').get(id, row.id)) {
        storeMemory(row.id, { ...gift.entry, id, author: role })
        row.revision++
      }
    } else if (action === 'gardenLife') {
      if (!input.change || !(input.change.type==='donate' ? recent(live.visitors[role]?.time??0) : recent(live.gardening[role]))) throw Error('정원에 들어와 주세요.')
      if(input.change.type==='observe'&&!inReach(live.gardenPositions[role],input.change.bed))throw Error('화단에 더 가까이 와 주세요.')
      db.exec('BEGIN IMMEDIATE')
      try {
        const { life, entry } = changeLife(
          lifeFor(row.id),
          gardenFor(row.id),
          input.change,
          role,
          profilesFor(row.id),
          now,
          goodsFor(row.id),
          input.change.type==="donate"?aquaticCollection(houseFor(row.id)):[],
        )
        putLife.run(row.id, JSON.stringify(life))
        if (live.gardenVisit && ['store', 'arrange', 'place'].includes(input.change.type)) {
          if (live.gardenVisit.active) throw Error('둘의 시간이 끝난 뒤 꾸며 주세요.')
          live.gardenVisit = undefined
        }
        if (entry) {
          storeMemory(row.id, entry)
          row.revision++
        }
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    } else if (action === 'gardenMove') {
      if (
        !recent(live.gardening[role]) ||
        !Array.isArray(point) ||
        point.length !== 2 ||
        !point.every(Number.isFinite)
      )
        throw Error('정원 위치를 다시 확인해 주세요.')
      live.gardenPositions[role] = gardenLimit(point)
      if (
        live.gardenVisit &&
        !live.gardenVisit.active &&
        live.gardenVisit.from === role &&
        !atSpot(visitSpots(live.gardenVisit.piece, lifeFor(row.id).layout)[role], live.gardenPositions[role])
      )
        live.gardenVisit = undefined
    } else if (action === 'plant' || action === 'water' || action === 'harvest') {
      const bed = input.bed === undefined ? 0 : input.bed
      // Old single-pot clients can tend only plot zero. A visitor must walk to the selected bed.
      if (
        !validBed(bed) ||
        ((input.bed !== undefined || recent(live.gardening[role])) &&
          (!recent(live.gardening[role]) || !inReach(live.gardenPositions[role], bed)))
      )
        throw Error('먼저 화단 가까이 걸어가 주세요.')
      db.exec('BEGIN IMMEDIATE')
      try {
        const previous = gardenFor(row.id)[bed]
        const next = tendGarden(
          previous,
          action === 'plant'
            ? { action, flowerId: input.flowerId ?? '' }
            : { action, plantId: input.plantId ?? '' },
          role,
          now,
          lifeFor(row.id).unlocked,
        )
        if (next) {
          db.prepare(
            'INSERT INTO garden_beds(room,bed,id,flowerId,planter,bloomAt) VALUES(?,?,?,?,?,?) ON CONFLICT(room,bed) DO UPDATE SET id=excluded.id,flowerId=excluded.flowerId,planter=excluded.planter,bloomAt=excluded.bloomAt',
          ).run(row.id, bed, next.id, next.flowerId, next.planter, next.bloomAt)
          if (action === 'water') {
            reward.run(row.id, today, 'daily:water')
            spaces.notify(row,role,'water')
          }
        } else if (previous) {
          db.prepare('DELETE FROM garden_beds WHERE room=? AND bed=?').run(row.id, bed)
          for (const member of [0, 1]) collectFlower.run(row.id, member, stems)
          storeMemory(row.id, gardenMemory(profilesFor(row.id), previous, role, today.replaceAll('-', '.')))
          row.revision++
        }
        db.exec('COMMIT')
        live.gardenEvents[role] = { bed, role, action, at: now, flowerId: (next ?? previous)!.flowerId }
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    } else if (
      action === 'campPick' ||
      action === 'campRemove' ||
      action === 'campLeaveBasket' ||
      action === 'campCookStart' ||
      action === 'campCookFinish' ||
      action === 'campAddReview' ||
      action === 'campSwapTableDish'
    ) {
      db.exec('BEGIN IMMEDIATE')
      try {
        const current = campDinnerFor(row.id)
        const campStage =
          typeof input.stage === 'number' && Number.isInteger(input.stage) ? input.stage : CAMP_STAGE
        let next = current
        let createdDish: TableDishMemory | undefined
        if (action === 'campPick') {
          next = addIngredient(current, input.ingredientId ?? '', role, now, campStage)
        } else if (action === 'campRemove') {
          if (typeof input.index !== 'number' || !Number.isInteger(input.index))
            throw Error('뺄 재료를 확인해 주세요.')
          next = removeIngredient(current, input.index, role, now, campStage)
        } else if (action === 'campLeaveBasket') {
          next = leaveBasketForPartner(current, role, input.note ?? '', now, campStage)
        } else if (action === 'campCookStart') {
          next = markCooking(current, now, campStage)
        } else if (action === 'campCookFinish') {
          const completed = completeCooking(
            current,
            input.recipeId ?? '',
            role,
            now,
            randomUUID,
            input.customName,
            campStage,
          )
          next = completed.state
          createdDish = completed.dish
        } else if (action === 'campAddReview') {
          next = addDishReview(
            current,
            input.dishId ?? '',
            role,
            input.reviewText ?? '',
            input.emoji,
            now,
            randomUUID,
          )
        } else {
          next = swapDishToTable(current, input.dishId ?? '', input.slotIndex)
        }
        const stageBasket = basketForStage(next, campStage)
        writeCampStageBasket.run(
          row.id,
          campStage,
          JSON.stringify(stageBasket.items),
          stageBasket.pickedBy,
          stageBasket.note,
          stageBasket.updatedAt,
          stageBasket.status,
          next.version,
        )
        if (createdDish) {
          for (const d of next.dishes) {
            if (d.id !== createdDish.id && d.stage === createdDish.stage && d.onTable === false) {
              updateCampDishPlacement.run(0, d.tableSlotIndex, d.id, row.id)
            }
          }
          insertCampDish.run(
            createdDish.id,
            row.id,
            createdDish.stage,
            createdDish.recipeId,
            createdDish.dishName,
            JSON.stringify(createdDish.ingredientsUsed),
            createdDish.pickedBy,
            createdDish.cookedBy,
            createdDish.cookedAt,
            createdDish.note ?? null,
            createdDish.tableSlotIndex,
            1,
            JSON.stringify(createdDish.reviews ?? []),
          )
        } else if (action === 'campAddReview') {
          const updated = next.dishes.find((d) => d.id === input.dishId)
          if (updated) updateCampDishReviews.run(JSON.stringify(updated.reviews ?? []), updated.id, row.id)
        } else if (action === 'campSwapTableDish') {
          for (const d of next.dishes) {
            updateCampDishPlacement.run(d.onTable === false ? 0 : 1, d.tableSlotIndex, d.id, row.id)
          }
        }
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    } else if (action === 'craft' || action === 'giveFlowers') {
      if (!recent(live.walking[role]) || input.stage !== row.stage || live.moment || live.proposal)
        throw Error('산책 상태가 바뀌었어요. 다시 시도해 주세요.')
      if (action === 'craft') {
        if (!wrapFlowers.run(stems, row.id, role, stems).changes) throw Error('꽃을 조금 더 모아 주세요.')
      } else {
        const note = input.note ?? ''
        if (input.flowerId !== undefined && !canUseFlower(input.flowerId, lifeFor(row.id).unlocked))
          throw Error('도감에서 꽃을 다시 골라 주세요.')
        if (typeof note !== 'string' || note.length > noteLimit) throw Error('쪽지 길이를 확인해 주세요.')
        if (!live.walking.every(recent)) throw Error('둘 다 산책에 들어오면 선물할 수 있어요.')
        const seats = live.outing.seats
        if (
          !seats.every((s) => s !== null) &&
          (seats.some((s) => s !== null) || !togetherHere(...live.positions))
        )
          throw Error('친구에게 다가가거나 벤치에 함께 앉아 주세요.')
        if (!getBasket.get(row.id, role)?.bouquets) throw Error('먼저 꽃다발을 만들어 주세요.')
        live.proposal = {
          id: randomUUID(),
          from: role,
          name: 'gift',
          until: now + 20000,
          bouquetNote: note.trim(),
          flowerId: input.flowerId,
        }
        live.outcome = undefined
      }
    } else if (action === 'moment') {
      const name = input.moment
      if (name === 'starlight' && (!row.second || departed || !unlocked(bondTotal(),2))) throw Error('친밀도 2부터 별빛 인사를 할 수 있어요.')
      if (typeof name !== 'string' || !Object.hasOwn(duration, name)) throw Error('동작을 다시 골라 주세요.')
      if (input.stage === row.stage) {
        if (!live.walking.every(recent)) throw Error('둘 다 산책에 들어오면 제안할 수 있어요.')
        if (live.proposal || live.moment) throw Error('진행 중인 교감을 먼저 마쳐 주세요.')
        if (
          input.nearby &&
          ((!['hold', 'hug'].includes(name) &&
            !(name === plazas[row.stage]?.moment && live.positions.every(onPlaza))) ||
            !togetherHere(...live.positions) ||
            live.outing.seats.some((s) => s !== null))
        )
          throw Error('둘 다 일어나 조금 더 가까이 다가가 주세요.')
        live.proposal = { id: randomUUID(), from: role, name, until: now + 20000, nearby: !!input.nearby }
        live.outcome = undefined
      }
    } else if (action === 'accept' || action === 'decline' || action === 'withdraw') {
      const invitation = live.proposal
      if (!invitation || invitation.id !== input.id) throw Error('이미 끝난 제안이에요.')
      if ((role === invitation.from) !== (action === 'withdraw'))
        throw Error('제안한 사람과 받는 사람을 확인해 주세요.')
      if (action === 'accept') {
        const bouquetFrom = invitation.bouquetNote === undefined ? undefined : invitation.from
        if (bouquetFrom !== undefined) {
          const entry = bouquetMemory(
            profilesFor(row.id),
            bouquetFrom,
            row.stage,
            today.replaceAll('-', '.'),
            invitation.bouquetNote!,
            flowerById(invitation.flowerId),
          )
          // Accepting a real gift transfers it and writes one shared memory, even if the animation is interrupted.
          db.exec('BEGIN IMMEDIATE')
          try {
            if (!deliver.run(row.id, bouquetFrom).changes) throw Error('선물할 꽃다발이 없어요.')
            receive.run(row.id, role)
            storeMemory(row.id, entry)
            db.exec('COMMIT')
          } catch (error) {
            db.exec('ROLLBACK')
            throw error
          }
          row.revision++
          live.outing.recipient = role
          live.outing.flowerId = invitation.flowerId
        } else live.outing.seats = [null, null]
        live.moment = {
          walk:invitation.name==='hold'?firstStroll(
            invitation.nearby?meetingPoint(...live.positions,row.stage,stamps(houseFor(row.id))):[0,0.62],
            now+2000, {place:'travel',stage:row.stage,stamps:stamps(houseFor(row.id))}
          ):undefined,
          name: invitation.name,
          id: live.version + 1,
          start: now,
          nearby: invitation.nearby,
          bouquetFrom,
        }
        live.proposal = undefined
      } else end(action === 'withdraw' ? '제안을 취소했어요.' : '이번에는 쉬어 갈게요.')
    } else if (action === 'stopMoment') {
      if (live.moment && input.momentId === live.moment.id) {
        const route=live.moment.walk
        if(route&&now>=route.at)live.positions=handPositions(sampleWalk(route,now).center,profilesFor(row.id))
        end('교감을 마쳤어요.')
      }
    } else if (action === 'move') {
      if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite))
        throw Error('이동 위치가 잘못됐어요.')
      if (input.stage === row.stage) {
        const next = walkTarget(point, live.positions[1 - role], live.positions[role], row.stage)
        live.outing.seats[role] = null
        end('다시 자유롭게 걸어요.')
        live.positions[role] = next
      }
    } else if (action === 'hug') {
      // A heart is a greeting, never a request to move the other character.
      if (!live.moment) live.hug = now
    } else if (action === 'trip') {
      if (
        input.destination !== undefined &&
        (!Number.isInteger(input.destination) || input.destination < 0 || input.destination > 2)
      )
        throw Error('여행지를 다시 골라 주세요.')
      row.stage = input.destination ?? (row.stage + 1) % 3
      db.prepare('UPDATE rooms SET stage=? WHERE id=?').run(row.stage, row.id)
      live.positions = startPoints()
      live.outing = outing()
      live.hug = 0
      end('여행지를 바꿔 교감을 마쳤어요.')
    } else if (action === 'copyEntry') {
      saveOnce(db, photos, row.id, hash, input, (storePhoto) => {
        if (!entry || !validEntry(entry) || typeof entry.id !== 'string' || !entry.id || entry.id.length > 160)
          throw Error('공유할 기록을 확인해 주세요.')
        const id =
          'copy-' +
          digest(
            JSON.stringify([
              row.id,
              role,
              entry.kind,
              entry.id,
              entry.day,
              entry.image ? digest(entry.image) : null,
            ]),
          )
        if (!db.prepare('SELECT 1 FROM entries WHERE room=? AND id=?').get(row.id, id)) {
          const storedImage = storePhoto(entry.image ?? null)
          db.prepare(
            'INSERT INTO entries(id,room,day,kind,time,author,text,image,mood,owner_id,visibility) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
          ).run(
            id,
            row.id,
            entry.day,
            entry.kind,
            entry.time,
            role,
            entry.text,
            storedImage,
            entry.mood ?? null,
            accountId ?? null,
            'shared',
          )
          revise.run(row.id)
          row.revision++
        } else throw Error('이미 공유한 기록이에요. 우리 달력에서 확인해 주세요.')
      })
    } else if ((action as string) === 'souvenirPick') {
      const spotId = typeof input.spotId === 'string' ? input.spotId.trim() : ''
      const pick = typeof input.pick === 'string' ? input.pick.trim() : ''
      if (!/^[a-z0-9_-]{1,40}$/.test(spotId) || !/^[a-z0-9_-]{1,40}$/.test(pick))
        throw Error('기념품 선택 정보를 확인해 주세요.')
      const existing = getSouvenir.get(row.id, spotId) as
        | { pick_a: string | null; pick_b: string | null }
        | undefined
      if(spotId==='beach'){
       if(!row.second||departed)throw Error('먼저 연결해 주세요.')
       choosePart(spaces.state(row,role).bottle,role,partIds[role].indexOf(pick))
      }
      const pickA = role === 0 ? pick : (existing?.pick_a ?? null)
      const pickB = role === 1 ? pick : (existing?.pick_b ?? null)
      const resultId = pickA && pickB ? `${pickA}+${pickB}` : null
      putSouvenir.run(row.id, spotId, pickA, pickB, resultId, now)
      if (spotId==='beach' && !(role===0 ? existing?.pick_a : existing?.pick_b)) spaces.notify(row,role,'bottle')
    } else if (action === 'write' || action === 'delete' || action === 'reply') {
      const owned = "id=? AND room=? AND ((visibility='shared' AND author=?) OR (visibility='private' AND owner_id=?))"
      const owner = [input.id ?? null, row.id, role, accountId ?? null] as const
      if (input.id && (typeof input.id !== 'string' || isDailyRecord(input.id)))
        throw Error('둘이 함께 남긴 답변은 수정할 수 없어요.')
      if (action === 'reply') {
        const reply = input.reply
        if (!input.id || typeof reply !== 'string' || reply.length > replyLimit || /[\r\n]/.test(reply))
          throw Error('답장은 120자 이내로 한 줄만 써 주세요.')
        const id = input.id
        withPhotoTransaction(db, photos, () => {
          const changed = db
            .prepare(
              "UPDATE entries SET reply=? WHERE id=? AND room=? AND author=? AND kind='일기' AND visibility='shared'",
            )
            .run(reply.trim() || null, id, row.id, 1 - role)
          if (!changed.changes) throw Error('상대가 쓴 공유 일기에만 답장할 수 있어요.')
          revise.run(row.id)
        })
        row.revision++
      } else if (action === 'write') {
        saveOnce(db, photos, row.id, hash, input, (storePhoto) => {
          if(input.eventId!==undefined){
            const event=eventFor(input.eventId)
            if(!event||!row.second||departed||!live.beacon.every(v=>v?.point.event===event.day&&recent(v.time)))
              throw Error('둘이 같은 천문 이벤트를 보고 있을 때 저장할 수 있어요.')
            if(input.id||input.visibility==='private'||!entry||entry.kind!=='사진'||typeof entry.text!=='string'||entry.text.length>100)
              throw Error('기념사진과 한 줄 기록을 확인해 주세요.')
            entry.day=today.replaceAll('-','.')
            entry.text='별빛 등대섬 · '+eventTitle(event,today)+'\n'+(entry.text.trim()||'둘이 함께 본 하늘')
          }
          let existingStoredImage: string | null = null
          if (member && input.id && entry?.kind === '사진' && entry.image === '/api/photo/' + input.id) {
            const photo = db
              .prepare("SELECT image FROM entries WHERE " + owned + " AND kind='사진'")
              .get(...owner)
            if (photo && typeof photo.image === 'string') {
              existingStoredImage = photo.image
              const buf = photos.read(photo.image)
              if (buf) entry.image = 'data:image/webp;base64,' + buf.toString('base64')
            }
          }
          if (!entry || !validEntry(entry)) throw Error('기록의 날짜와 내용을 확인해 주세요.')
          if (input.id) {
            const version = entry.version
            if ((version !== undefined || input.requestId) && (!Number.isSafeInteger(version) || version! < 0))
              throw Error('최신 글을 다시 열어 수정해 주세요.')
            const result = db.prepare(
              'UPDATE entries SET text=?,time=?,mood=?,version=version+1 WHERE ' + owned + ' AND kind=? AND version=COALESCE(?,version)',
            ).run(entry.text,entry.time,entry.mood ?? null,...owner,entry.kind,version ?? null)
            if (!result.changes) throw Error('이미 수정되었거나 수정할 수 없는 글이에요. 최신 글과 작성 중인 내용을 확인해 주세요.')
          } else {
            const visibility = input.visibility === 'private' ? 'private' : 'shared'
            const storedImage = existingStoredImage ?? storePhoto(entry.image || null)
            db.prepare(
              'INSERT INTO entries(id,room,day,kind,time,author,text,image,mood,owner_id,visibility) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
            ).run(
              randomUUID(),
              row.id,
              entry.day,
              entry.kind,
              entry.time,
              role,
              entry.text,
              storedImage,
              entry.mood ?? null,
              accountId ?? null,
              visibility,
            )
            if (visibility === 'shared' && entry.kind==='일기') spaces.notify(row,role,'diary')
            if (
              visibility === 'shared' &&
              entry.kind === '사진' &&
              live.walking.every(recent) &&
              entry.day === today.replaceAll('-', '.')
            )
              reward.run(row.id, today, 'daily:photo')
          }
          revise.run(row.id)
          row.revision++
        })
      } else {
        // Legacy token callers may only send an ID. The editor includes the revision it displayed.
        const version = input.entry || member ? (input.entry?.version ?? 0) : null
        if (version !== null && (!Number.isSafeInteger(version) || version < 0))
          throw Error('최신 기록을 확인해 주세요.')
        const image = withPhotoTransaction(db, photos, () => {
          const removed = db
            .prepare('DELETE FROM entries WHERE ' + owned + ' AND version=COALESCE(?,version) RETURNING image')
            .get(...owner, version)
          if (!removed) throw Error('직접 쓴 기록만 지울 수 있어요. 수정된 기록은 새로고침 후 확인해 주세요.')
          if (removed.image && input.id) {
            const house = houseFor(row.id)
            if (house.display?.frames.includes(input.id)) {
              house.display.frames = house.display.frames.map(id => id === input.id ? null : id)
              house.display.revision++
              putHome.run(row.id, JSON.stringify(house))
            }
          }
          revise.run(row.id)
          return removed.image as string | null
        })
        if (image) photos.remove(image)
        row.revision++
      }
    } else if (action !== 'sync') throw Error('지원하지 않는 요청이에요.')
    if (['move', 'gardenMove', 'trip','stopMoment','endEncounter'].includes(action))
      savePositions.run(
        row.id,
        row.stage,
        JSON.stringify(live.positions),
        JSON.stringify(live.gardenPositions),
      )
    // Existing rooms without overrides retain their original bear/raccoon assignment.
    const profiles = profilesFor(row.id)
    const hats: [boolean, boolean] = [false, false]
    const outfits: Outfits = [0, 0]
    let purchaseOffset = 0
    let inventory = 0
    let wallet = null
    for (const owner of balance.all(row.id) as {
      delta: number
      member: Role
      earned: number
      owned: number
      wearing: number
    }[]) {
      outfits[owner.member] = owner.wearing
      hats[owner.member] = has(owner.wearing, beret)
      if (owner.member === role) {
        purchaseOffset = Number(owner.delta)
        inventory = owner.owned
        wallet = { earned: owner.earned, owned: has(inventory, beret) }
      }
    }
    const personalWallet=me?starsBank.account(me):undefined
    const partner=otherAccount()
    if(partner){
      outfits[1-role]=partner.outfits[1-role]
      hats[1-role]=has(outfits[1-role],beret)
    }
    if(personalWallet){
      inventory=personalWallet.inventory
      outfits[role]=personalWallet.outfits[role]
      hats[role]=has(outfits[role],beret)
      purchaseOffset=personalWallet.purchaseOffset
      wallet=null
    }
    const beds = gardenFor(row.id)
    const gifts = parcels()
    const awards = (collected.all(row.id, today) as { moment: string }[]).map((r) => r.moment)
    const lastQuestion = question(yesterday)
    return {
      rewards: row.second && !departed ? {...journeys.state(row.id,role,today),
        collection:skyBook.all(row.id).map(r=>({event:String(r.event),day:String(r.day)})),projection:lamp.get(row.id)?.target as string|undefined,
        discoveries:unlocked(bondTotal(),4)?observations.all(row.id) as Discovery[]:undefined,wish:unlocked(bondTotal(),4)?wishView(row.id,role):undefined,meteor:live.meteor && recent(live.meteor)?live.meteor:undefined,companion:partnerBeacon && recent(partnerBeacon.time)?partnerBeacon.point:undefined} : undefined,
      daily: {
        today: question(today),
        yesterday: lastQuestion.mine || lastQuestion.partnerReady ? lastQuestion : null,
        water: awards.includes('daily:water'),
        photo: awards.includes('daily:photo'),
      },
      personalWallet,pinkStars:starsBank.pink(row.id),
      giftCost: personalWallet?.giftCost??giftCost(gifts, role),
      purchaseOffset,
      parcels: gifts.map((g) =>
        g.sender === role || g.opened ? g : { ...g, item: '', price: 0, letter: '' },
      ),
      role,
      hats,
      outfits,
      inventory,
      gardenItems: personalWallet?.gardenItems??goodsFor(row.id, role),
      furniture: personalWallet?.furniture??furnitureFor(row.id, role),
      sharedFurniture: furnitureFor(row.id),
      sharedItems: goodsFor(row.id),
      wallet,
      profiles,
      basket: (getBasket.get(row.id, role) as Basket | undefined) ?? emptyBasket(),
      garden: beds[0],
      life: lifeFor(row.id),
      beds,
      gardenPositions: live.gardenPositions,
      gardenVisit: live.gardenVisit,
      encounter: live.encounter,
      gardenEvents: live.gardenEvents,
      museumGuest: guest && recent(guest.time) ? guest.point : undefined,
      partnerGardening: recent(live.gardening[1 - role]),
      spaces: spaces.state(row,role),
      house: houseFor(row.id),
      partnerHome: recent(live.atHome[1 - role]),
      campDinner: campDinnerFor(row.id),
      souvenirs: souvenirsFor(row.id),
      online,
      partnerWalking: recent(live.walking[1 - role]),
      proposal: live.proposal
        ? {
            id: live.proposal.id,
            from: live.proposal.from,
            name: live.proposal.name,
            seconds: Math.ceil((live.proposal.until - now) / 1000),
            bouquetNote: live.proposal.bouquetNote,
            flowerId: live.proposal.flowerId,
          }
        : null,
      outcome:
        live.outcome && live.outcome.until > now ? { id: live.outcome.id, text: live.outcome.text } : null,
      bond: {
        total: (points.get(row.id) as { total: number }).total,
        today: awards.filter((m) => !m.startsWith('daily:')) as Moment[],
      },
      invite: row.invite || '',
      departed,
      stage: row.stage,
      positions: live.positions,
      outing: live.outing,
      serverNow: now,
      hug: live.hug,
      moment: live.moment
        ? {
            name: live.moment.name,
            id: live.moment.id,
            age: (now - live.moment.start) / 1000,
            walk:live.moment.walk,
            nearby: live.moment.nearby,
            bouquetFrom: live.moment.bouquetFrom,
          }
        : null,
      version: ++live.version,
      revision: row.revision,
      entries:
        row.revision === input.revision
          ? undefined
          : (db
              .prepare(
                member
                  ? "SELECT id,day,kind,time,author,text,CASE WHEN image IS NOT NULL THEN '/api/photo/'||id END AS image,mood,reply,visibility,version FROM entries WHERE (owner_id=? AND visibility='private') OR (room=? AND visibility='shared') ORDER BY rowid DESC"
                  : "SELECT id,day,kind,time,author,text,image,mood,reply,visibility,version FROM entries WHERE room=? AND visibility='shared' ORDER BY rowid DESC",
              )
              .all(...(member ? [accountId ?? '', row.id] : [row.id])) as Entry[]).map(entry=>{
                if(!member && entry.image?.startsWith('file:')){
                  const bytes=photos.read(entry.image)
                  entry.image=bytes?'data:image/webp;base64,'+bytes.toString('base64'):undefined
                }
                return entry
              }),
    }
  }
  return { execute, ...online(db, execute, photos, content) }
}
