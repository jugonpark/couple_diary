import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { applyEdition } from './content'
import { createRoot } from 'react-dom/client'
import {
  completed,
  friendship,
  dateKey,
  destinations,
  initial,
  key,
  restore,
  update,
  type Action,
  type Game,
} from './game'
import { startWorld } from './travel/world'
const GardenWalk = lazy(async () => ({ default: (await import('./garden/GardenWalk')).GardenWalk }))
import { spokenOff } from './Companion'
import { useSnapshots } from './journal/Diary'
import { useDiary } from './journal/useDiary'
import SoloOnboarding from './components/SoloOnboarding'
import { bootstrap, deviceKey, legacyKey, viewer } from './account'
import {useStarWallet} from './useStarWallet'
import { recoverBackup } from './personalBackup'
import { grow } from './growth'
import './growth.css'
import { feeling, surprise } from './feelings'
import { thought } from './remember'
import { gardenDay } from './garden/gardenLife'
import { useMemo } from 'react'
import { type NearbyAction } from './travel/nearby'
import { bouquetMemory } from './garden/flowers'
import { flowers, canUseFlower, type Flower } from './garden/flowerCatalog'
import { type Portrait } from './garden/FlowerStudio'
import { type Moment } from './moments'
import { animals, defaultProfiles, species, validProfile, type Profiles } from './pair'

import { wallet, travelExperience } from './game'
import { collectionOf } from './accountProgress'
import { useAccountProgress } from './useAccountProgress'
import { gardenSpent, type GoodId } from './shop/gardenShop'
import { furnitureSpent, type ProductId } from './shop/interior'
import type { YardPropItemId } from './shop/yardCatalog'
import type { YardActionOutcome } from './shop/pendingYard'
import type { YardPropOwner } from './home/yard'
import { spent, wardrobe, dressed, has, type Product, type Outfits } from './shop/wardrobe'
import { names, periodAt } from './day'
import { Sky } from './art'
import 'pretendard/dist/web/variable/pretendardvariable.css'
import '@fontsource/jua'
import './style.css'
import './journal/diary.css'
import './landing.css'
import './travel/islandHud.css'
import './journal/notebook.css'
import { stamps, allSites, nearbySite, trailOpen, secret } from './travel/trails'
import { weatherAt, type Weather } from './travel/weather'
import { seasonAt, type Season } from './garden/gardenLife'
import { Sun, Cloud, CloudRain, Snowflake } from 'lucide-react'
import { type Target } from './Interaction'
import { dishDiaryEntry, getStageCulinary, roleDisplayName, type TableDishMemory } from './cooking/campDinner'
import { useCampDinner } from './cooking/campDinnerSync'
import type { CampInteractTarget, CampScreenAnchor } from './travel/campScene'
import { type CampModalView } from './cooking/CampDinnerUI'
import { HudLayout } from './components/HudLayout'
const PoseCamera = lazy(async () => ({ default: (await import('./components/TripKeepsake')).PoseCamera }))
import { ModalRouter } from './components/ModalRouter'
import './styles/tokens.css'
import './styles/hud.css'
import './styles/mobile.css'
import './styles/storybook.css'
import './styles/pictureBook.css'
let resumePair = false
try {
  resumePair = sessionStorage.getItem('trip-return') === 'pair'
  sessionStorage.removeItem('trip-return')
} catch {}
let storageError = false
function load() {
  try {
    return restore(Date.now())
  } catch {
    storageError = true
    return initial(Date.now())
  }
}
function save(g: Game) {
  if (storageError) return false
  try {
    localStorage.setItem(deviceKey(key), JSON.stringify(g))
    return true
  } catch {
    return false
  }
}
let audio: AudioContext | undefined
function chime() {
  if (!audio) return
  const ctx = audio
  ;[523.25, 659.25, 784, 1046.5].forEach((freq, i) => {
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      start = ctx.currentTime + i * 0.093
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(0.074, start + 0.018)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.64)
    osc.connect(gain).connect(ctx.destination)
    osc.start(start)
    osc.stop(start + 0.65)
  })
}
const castKey = 'our-trip-cast-v1'
function loadCast() {
  try {
    const ids = JSON.parse(localStorage.getItem(deviceKey(castKey)) ?? 'null')
    if (Array.isArray(ids) && ids.length === 2 && ids.every(validProfile)) return ids as Profiles
    if (Array.isArray(ids) && ids.length === 2 && ids.every((s) => species.includes(s)))
      return defaultProfiles(ids[0], ids[1])
  } catch {
    /* Keep the original duo available even without local storage. */
  }
  return defaultProfiles()
}
function useTrip() {
  const [game, setGame] = useState(load)
  const [place, setPlace] = useState(game.queue[0]?.stage ?? game.stage)
  const [warning, warn] = useState('')
  const [sound, setSound] = useState(false)
  const [modal, setModal] = useState<
    | '사진첩'
    | '소포함'
    | '여행 안내'
    | '다이어리'
    | '함께한 하루'
    | '캐릭터 바꾸기'
    | '별빛 잡화점'
    | '꽃바구니'
    | '벤치 사진'
    | '바닷가 저녁'
    | '마음 성장일지'
    | '기념일 선물'
    | '둘만의 집'
    | '우리 대화'
    | '산책 수첩'
    | null
  >(resumePair ? '다이어리' : location.hash === '#travel' ? null : '둘만의 집')
  const [campRole, setCampRole] = useState<0 | 1>(0)
  const [campView, setCampView] = useState<CampModalView>({ kind: 'basket' })
  const [islandMap, showIslandMap] = useState(false)
  useEffect(() => {
    if (modal !== '둘만의 집') showIslandMap(false)
  }, [modal])
  const campAnchorRef = useRef<CampScreenAnchor | null>(null)
  const campAnchorListeners = useRef(new Set<() => void>())
  const campAnchorStore = useMemo(
    () => ({
      get: () => campAnchorRef.current,
      set: (next: CampScreenAnchor | null) => {
        campAnchorRef.current = next
        campAnchorListeners.current.forEach((fn) => fn())
      },
      subscribe: (fn: () => void) => {
        campAnchorListeners.current.add(fn)
        return () => {
          campAnchorListeners.current.delete(fn)
        }
      },
    }),
    [],
  )
  const [campHover, setCampHover] = useState<CampInteractTarget | null>(null)
  const [campNearby, setCampNearby] = useState<CampInteractTarget | null>(null)
  const [campMenuOpen, setCampMenuOpen] = useState(false)
  const [testsOpen, setTestsOpen] = useState(false)
  const [target, aim] = useState<Target>({ index: 0, x: 0, y: 0 })
  const diary = useDiary(game, recordJournal, (stars,change) => {
    const position=world.current?.trailPosition()
    const point='stage' in change && position?.stage===change.stage ? position.point : undefined
    send({type:'lifeReward',stars,change,point})
  }, photos => {
    current.current = {...current.current, photos}
    setGame(current.current)
  })
  const [mobile, setMobile] = useState(() => matchMedia('(max-width: 760px)').matches)
  useEffect(() => {
    const query = matchMedia('(max-width: 760px)')
    const resize = () => setMobile(query.matches)
    query.addEventListener('change', resize)
    return () => query.removeEventListener('change', resize)
  }, [])
  const [personal, setPersonal] = useState(true)
  const linked = !!diary.pair && !diary.pair.invite && !diary.pair.departed
  const [visitOpen, setVisitOpen] = useState(false)
  const [visitEnded, setVisitEnded] = useState(false)
  const visitReason = !diary.token || diary.pair?.departed ? '커플로 연결한 뒤 방문할 수 있어요.'
    : diary.syncFailed ? '연결을 확인한 뒤 다시 시도해 주세요.'
    : !diary.pair ? '연결 상태를 확인하고 있어요.'
    : diary.pair.invite ? '상대가 초대를 수락하면 방문할 수 있어요.'
    : !diary.pair.spaces?.guestRoom ? '상대가 아직 집을 공개하지 않았어요.'
    : ''
  const inPersonalHouse = personal && modal === '둘만의 집'
  const visitingPartner = visitOpen && !visitReason && inPersonalHouse
  // Only a complete, still-linked snapshot can confirm withdrawal. Missing data also blocks viewing.
  const revoked = inPersonalHouse && linked && !!diary.token && !diary.syncFailed &&
    diary.pair?.spaces?.guestRoom === null
  useEffect(() => {
    if (!visitOpen || visitingPartner) return
    setVisitOpen(false)
    if (revoked) setVisitEnded(true)
  }, [visitOpen, visitingPartner, revoked])
  useEffect(() => {
    if (!visitEnded) return
    if (!inPersonalHouse || !linked) {
      setVisitEnded(false)
      return
    }
    const timer = window.setTimeout(() => setVisitEnded(false), 8000)
    return () => window.clearTimeout(timer)
  }, [visitEnded, inPersonalHouse, linked])
  function showPartner() {
    if (visitReason) return
    openHouse(false)
    setVisitEnded(false)
    setVisitOpen(true)
  }
  const [base, baseTo] = useState(location.hash !== '#travel')
  useEffect(() => {
    if (base && !modal && !diary.walking && !diary.visiting) setModal('둘만의 집')
    if (base && diary.walking) baseTo(false)
    if (!personal && !linked) setPersonal(true)
    if (base && modal === '둘만의 집') diary.enterHome(linked && !personal ? 'shared' : 'personal')
    else if (modal !== '둘만의 집') diary.enterHome(null)
  }, [base, modal, linked, diary.walking, diary.visiting, personal])
  async function travel(stage: number) {
    // Leaving home never moves the other member. WalkBar owns explicit shared trips.
    diary.walk(false)
    send({ type: 'visit', stage })
    baseTo(false)
    diary.enterHome(null)
    setModal(null)
    world.current?.select(diary.pair?.role ?? 0)
  }
  function openHouse(shared: boolean) {
    setVisitOpen(false)
    document.getElementById('trip-menu')?.hidePopover()
    if (shared && !linked) {
      openDiary(true)
      return
    }
    setPersonal(!shared)
    diary.walk(false)
    baseTo(true)
    diary.setError('')
    diary.enterHome(shared ? 'shared' : 'personal')
    setModal('둘만의 집')
  }
  const campDinner = useCampDinner(diary.pair, diary.command, place)
  const stageCulinary = getStageCulinary(place)
  useEffect(()=>{
    diary.setTripStop(!base && !modal && !diary.visiting ? place : undefined)
  },[base,modal,diary.visiting,place])
  const together = diary.walking ? diary.pair : null
  const trailCount = stamps(together?.house ?? diary.house)
  const [personalCast, setCast] = useState(loadCast)
  function saveCast(next: Profiles) {
    try {
      localStorage.setItem(deviceKey(castKey), JSON.stringify(next))
      setCast(next)
      return true
    } catch {
      message('저장 공간을 확인해 주세요.')
      return false
    }
  }
  const [pilot, setPilot] = useState<0 | 1 | null>(null)
  const [nearby, setNearby] = useState<NearbyAction[]>([])
  const [posing,setPosing]=useState(false)
  const [portrait, setPortrait] = useState<Portrait | null>(null)
  const [selectedFlower, chooseFlower] = useState<Flower>(flowers[0])
  const [flowerNote, writeFlowerNote] = useState('')
  const [gardener, setGardener] = useState<0 | 1>(0)
  const visiting = diary.visiting
  const gardenPair = visiting === 'shared' ? diary.pair : null
  const flower = canUseFlower(selectedFlower.id, ((visiting ? gardenPair : together) ?? diary).life.unlocked)
    ? selectedFlower
    : flowers[0]
  function enterGarden(shared: boolean) {
    if (!world.current) return
    diary.setError('')
    setGardener(pilot ?? 0)
    diary.visit(shared ? 'shared' : 'personal')
  }
  const basket = together ? together.basket : diary.basket
  const sender = together ? together.role : (pilot ?? 0)
  const activeCampRole: 0 | 1 = diary.pair ? diary.pair.role : (pilot ?? campRole)
  function switchCampRole(nextRole: 0 | 1) {
    setCampRole(nextRole)
    if (!together) world.current?.select(nextRole)
  }
  function openCampTarget(target: CampInteractTarget) {
    campDinner.setError('')
    setCampMenuOpen(false)
    world.current?.walkToCamp(target)
    if (target.kind === 'spot') setCampView({ kind: 'spot', spotId: target.spotId })
    else if (target.kind === 'basket') setCampView({ kind: 'basket' })
    else setCampView({ kind: 'table', dishId: target.dishId })
    setModal('바닷가 저녁')
  }
  const openCampRef = useRef(openCampTarget)
  openCampRef.current = openCampTarget
  const profiles = diary.pair?.profiles ?? personalCast
  const friendKey = (index: number) => index + '-' + profiles[index].species
  const snapshots = useSnapshots(game)
  const points=useMemo(()=>{
    const result={...game.growthPoints}
    const entries=[...diary.personal,...snapshots]
    personalCast.forEach((p,i)=>{
      const id=i+'-'+p.species
      const score=grow(p,entries,game.day,0,diary.pair?[]:campDinner.state.dishes).points
      if(score) result[id]=Math.max(result[id]??0,score)
    })
    return result
  },[game.growthPoints,game.day,diary.personal,snapshots,personalCast,!!diary.pair,campDinner.state.dishes])
  const collection=collectionOf(diary.house,diary.life)
  const progress=useAccountProgress({
    cast:personalCast,xp:travelExperience(game),friends:game.friends,points,...collection,
  },castKey,saved=>{
    const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)
    const g=current.current
    // Wallet hydration may replace the game while the progress request is in flight.
    if (storageError || !same(g.friends,game.friends) || !same(g.growthPoints,game.growthPoints)) return false
    if (!same(saved.cast,personalCast) && !saveCast(saved.cast)) return false
    const {marks,rare,seen,unlocked}=saved
    if (!same(collection,{marks,rare,seen,unlocked}) && !diary.restoreCollection(saved)) return false
    if (g.travelXp!==saved.xp || !same(g.friends,saved.friends) || !same(g.growthPoints,saved.points)) {
      const next={...g,travelXp:Math.max(g.travelXp??0,saved.xp),friends:saved.friends,growthPoints:saved.points}
      if(!save(next)) return false
      current.current=next
      setGame(next)
    }
    return true
  })
  const memories = useMemo(
    () => together?.entries ?? [...diary.personal, ...snapshots],
    [together?.entries, diary.personal, snapshots],
  )
  const growth = useMemo(
    () =>
      profiles.map((p, i) =>
        grow(
          p,
          memories,
          game.day,
          together?.bond.total ?? friendship(game, friendKey(i)).total,
          together?.campDinner.dishes ?? (diary.pair ? [] : campDinner.state.dishes),
          together ? 0 : game.growthPoints?.[friendKey(i)],
        ),
      ),
    [
      profiles,
      memories,
      game.day,
      game.friends,
      game.growthPoints,
      together?.bond.total,
      together?.campDinner.dishes,
      !!diary.pair,
      campDinner.state.dishes,
    ],
  )
  function revisit(e: { day: string; id: string }) {
    showRecord({ day: e.day, id: e.id })
    diary.share(!!together)
    openDiary()
  }
  function recordJournal() {
    for (const index of diary.pair ? [diary.pair.role] : [0, 1]) {
      send({ type: 'care', friend: friendKey(index), kind: 'journal' })
    }
  }
  const [pairTab, showPair] = useState(resumePair)
  const [previews, setPreviews] = useState<string[]>(() => species.map(() => ''))
  const move = useRef(diary.command)
  move.current = diary.command
  function openDiary(pairing = false) {
    showPair(pairing)
    setModal('다이어리')
  }
  const [rewardPage, setRewardPage]=useState(false)
  function openDay() {
    setRewardPage(false)
    diary.setError('')
    showRecord(null)
    setModal('함께한 하루')
  }
  function takePortrait() {
    const image = world.current?.capture(true)
    if (!image) return message('둘이 나란히 앉으면 찍을 수 있어요.')
    diary.setError('')
    setPortrait({
      image,
      caption: profiles.map((p) => p.nickname).join(' · ') + '의 벤치 데이트',
      day: dateKey(Date.now()),
      shared: !!together,
    })
    setModal('벤치 사진')
  }
  async function savePortrait(text: string) {
    if (!portrait) return false
    const ok = await diary.save(
      {
        id: '',
        author: sender,
        day: portrait.day,
        kind: '사진',
        time: '',
        image: portrait.image,
        text,
      },
      false,
      portrait.shared,
    )
    if (ok) {
      diary.share(portrait.shared)
      setPortrait(null)
      setModal(null)
      message((portrait.shared ? '우리 달력' : '내 달력') + '에 벤치 사진을 남겼어요!')
    }
    return ok
  }
  async function give(note: string) {
    const entry = bouquetMemory(profiles, sender, place, dateKey(Date.now()), note, flower)
    const ok = together
      ? await diary.command({
          action: 'giveFlowers',
          stage: place,
          note,
          flowerId: flower.id,
        })
      : world.current?.give(sender, () => diary.flowers(entry), flower.id)
    if (ok) {
      diary.share(!!together)
      setModal(null)
      if (!together) message('꽃다발과 쪽지를 내 달력에 남겼어요!')
    }
    return !!ok
  }
  async function selfie() {
    const image = world.current?.capture()
    if (!image || !together) {
      message('잠시 후에 다시 찍어 주세요.')
      return
    }
    const ok = await diary.save(
      {
        id: '',
        author: together.role,
        day: dateKey(Date.now()),
        kind: '사진',
        text: destinations[place] + '에서 함께',
        time: '',
        image,
      },
      false,
      true,
    )
    if (ok) message('우리 달력에 사진을 남겼어요!')
  }
  const [toast, notify] = useState('')
  const [muted, mute] = useState(spokenOff)
  const [quiet, setQuiet] = useState(() => {
    try {
      return localStorage.getItem('trip-quiet') === '1'
    } catch {
      return false
    }
  })
  const [later, snooze] = useState('')
  const [attention, careFor] = useState<Record<string, { until: number; kind: string }>>({})
  const [manual, ask] = useState(0)
  const [record, showRecord] = useState<{ day: string; id: string } | null>(null)
  const [now, setNow] = useState(Date.now)
  const [mode, setMode] = useState<keyof typeof names>('auto')
  const [seasonChoice, chooseSeason] = useState<Season | '자동'>('자동')
  const [weatherChoice, chooseWeather] = useState<Weather | '자동'>('자동')
  const instant = together?.serverNow ?? now
  const season = seasonChoice === '자동' ? seasonAt(instant) : seasonChoice
  const weather = weatherChoice === '자동' ? weatherAt(instant, season) : weatherChoice
  const WeatherIcon = { 맑음: Sun, 흐림: Cloud, 비: CloudRain, 눈: Snowflake }[weather]
  const period = mode === 'auto' ? periodAt(now) : mode
  const actors = useRef<HTMLDivElement>(null)
  const [text, input] = useState('')
  const [editing, edit] = useState(false)
  const current = useRef(game),
    enabled = useRef(false)
  const bank=useStarWallet(game,current,setGame,save,diary.pair?.personalWallet)
  const canvas = useRef<HTMLCanvasElement>(null),
    world = useRef<ReturnType<typeof startWorld> | null>(null)
  const list = useRef<HTMLDivElement>(null)
  const noticeCovered = Boolean(together?.proposal || together?.moment)
  const [noticeVersion, refreshNotice] = useState(0)
  function message(msg: string) {
    notify(msg)
    refreshNotice((v) => v + 1)
  }
  useEffect(() => {
    if (!toast || noticeCovered) return
    const timer = window.setTimeout(() => notify(''), 2100)
    return () => window.clearTimeout(timer)
  }, [toast, noticeCovered, noticeVersion])
  function send(action: Action) {
    const stamp = Date.now(),
      old = current.current,
      g = update(old, action, stamp)
    setNow(stamp)
    if (g === old) return
    if (g.stars > old.stars) {
      const stars = g.stars - old.stars
      if (action.type !== 'lifeReward') world.current?.celebrate()
      if (enabled.current) chime()
      message(
        '별 조각 +' +
          stars +
          (action.type === 'lifeReward'
            ? ''
            : '   ♥   추억 +' + (stars === 10 ? 15 : stars === 30 ? 25 : 40) + '%'),
      )
    } else if (action.type === 'test') message('추억 게이지 +25%')
    else if (action.type === 'shot') message('사진첩에 추억을 담았어요!')
    current.current = g
    setGame(g)
    warn(save(g) ? '' : '브라우저 저장 공간을 확인해 주세요. 변경 사항이 저장되지 않았어요.')
  }
  useEffect(() => {
    if (!save(current.current))
      warn('브라우저 저장소를 사용할 수 없어요. 새로고침 시 변경 사항이 사라질 수 있어요.')
    try {
      world.current = startWorld(
        canvas.current!,
        () => current.current,
        (id, image) => send({ type: 'shot', id, image }),
        (stage) => {
          setPlace(stage)
          message(destinations[stage] + ' 도착!')
        },
        actors.current!,
        (point, stage) => void move.current({ action: 'move', point, stage }),
        setPilot,
        setNearby,
        (request) => void move.current(request),
        () => {
          const ok = diary.flowers('pick')
          message(ok ? '꽃바구니에 한 송이 담았어요!' : '꽃을 저장할 공간을 확인해 주세요.')
          return ok
        },
        (modelIndex, image) => setPreviews((last) => last.map((src, i) => (modelIndex === i ? image : src))),
        {
          onInteract: (target) => openCampRef.current(target),
          onAnchors: campAnchorStore.set,
          onHover: setCampHover,
          onNearby: setCampNearby,
        },
      )
    } catch (e) {
      console.error(e)
      warn('여행 장면을 표시하려면 브라우저의 WebGL 2와 그래픽 가속을 켜 주세요.')
    }
    return () => world.current?.dispose()
  }, [])
  useEffect(() => {
    world.current?.setPaused(diary.onIsland || (modal === '둘만의 집' && !visiting))
  }, [modal, visiting,diary.onIsland])
  const opened = trailOpen(together?.house ?? diary.house, place)
  useEffect(() => world.current?.trail(trailCount, opened), [trailCount, opened, place, base])
  const clockDelay =
    game.end !== null || diary.house.cooking ? 250 : visiting ? 1000 : modal === '둘만의 집' ? 15000 : 5000
  useEffect(() => {
    const tick = () => send({ type: 'tick' })
    const id = window.setInterval(tick, clockDelay)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [clockDelay])
  useEffect(() => world.current?.setClimate(season, weather), [season, weather])
  useEffect(() => {
    if (modal || visiting)
      document.querySelectorAll<HTMLElement>('main :popover-open').forEach((element) => element.hidePopover())
  }, [modal, visiting])
  useEffect(() => world.current?.setTime(period), [period])
  useEffect(() => world.current?.setCampDinner(campDinner.state), [campDinner.state])
  // Warm reconnect / partner-update toast on every stage
  const campSeenKey = 'our-trip-camp-seen-v1'
  useEffect(() => {
    if (visiting) return
    const basket = campDinner.stageBasket
    const dishes = campDinner.stageDishes
    const cfg = getStageCulinary(place)
    let seen: Record<string, { basketAt?: number; dishId?: string }> = {}
    try {
      seen = JSON.parse(localStorage.getItem(campSeenKey) || '{}')
    } catch {
      seen = {}
    }
    const roleKey = `${place}-${activeCampRole}`
    const prev = seen[roleKey] ?? {}
    const nextSeen = { ...prev }
    let notice = ''
    if (
      basket.items.length > 0 &&
      basket.status === 'ready_to_cook' &&
      basket.pickedBy !== null &&
      basket.pickedBy !== activeCampRole &&
      basket.updatedAt > (prev.basketAt ?? 0)
    ) {
      notice = `${roleDisplayName(profiles, basket.pickedBy)}님이 ${cfg.basketName}에 재료를 두고 갔어요`
      nextSeen.basketAt = basket.updatedAt
    } else {
      const latest = dishes[0]
      if (latest && latest.cookedBy !== activeCampRole && latest.id !== prev.dishId) {
        notice = `${roleDisplayName(profiles, latest.cookedBy)}님이 '${latest.dishName}'을(를) 완성해 ${cfg.tableName}에 올려두었어요`
        nextSeen.dishId = latest.id
      }
    }
    if (notice) {
      message(notice)
      try {
        localStorage.setItem(campSeenKey, JSON.stringify({ ...seen, [roleKey]: nextSeen }))
      } catch {
        /* ignore storage quota errors */
      }
    }
  }, [place, visiting, activeCampRole, campDinner.state.version])
  async function saveCampDishToDiary(dish: TableDishMemory) {
    const entry = dishDiaryEntry(profiles, dish, activeCampRole, dateKey(Date.now()))
    const ok = await diary.save(entry, false, Boolean(together))
    if (ok) diary.share(Boolean(together))
    return ok
  }
  useEffect(() => world.current?.setPair(together || null), [together])
  useEffect(() => world.current?.setProfiles(profiles), [profiles])
  const baseOutfits = diary.pair?.outfits ?? game.wardrobe.outfits
  const ribbons = diary.pair?.rewards?.ribbons
  const outfits = useMemo<Outfits>(
    () => dressed(baseOutfits, ribbons),
    [baseOutfits[0], baseOutfits[1], ribbons?.[0], ribbons?.[1]],
  )
  useEffect(() => world.current?.setOutfits(outfits), [outfits])
  useEffect(() => {
    const p = diary.pair
    if (viewer || !p?.wallet) return
    const g = current.current
    const earned = Math.max(wallet(g).earned, p.wallet.earned)
    const stars =
      earned - p.giftCost - (p.purchaseOffset ?? 0) - spent(p.inventory) - gardenSpent(p.gardenItems) - furnitureSpent(p.furniture)
    if (
      g.stars === stars &&
      (g.giftCost ?? 0) === p.giftCost &&
      (g.purchaseOffset ?? 0) === (p.purchaseOffset ?? 0) &&
      g.gardenItems.join() === p.gardenItems.join() &&
      g.furniture.join() === p.furniture.join() &&
      g.wardrobe.inventory === p.inventory &&
      g.wardrobe.outfits[p.role] === p.outfits[p.role]
    )
      return
    const mine: Outfits = [0, 0]
    mine[p.role] = p.outfits[p.role]
    const next = {
      ...g,
      stars,
      giftCost: p.giftCost,
      purchaseOffset: p.purchaseOffset,
      furniture: p.furniture,
      gardenItems: p.gardenItems,
      wardrobe: wardrobe(p.inventory, mine),
    }
    current.current = next
    setGame(next)
    if (!save(next)) warn('브라우저 저장 공간을 확인해 주세요.')
  }, [diary.pair])
  async function buyYardProp(
    item: YardPropItemId,
    owner: YardPropOwner,
    requestId: string,
  ): Promise<YardActionOutcome> {
    if (owner === 'shared') {
      if (!diary.pair) return { status: 'rejected', error: '커플 연결을 확인해 주세요.' }
      return diary.runSharedYardAction({ action: 'buyYardProp', item, requestId })
    }
    if (!viewer) {
      const error = '로그인 후 마당 소품을 구매할 수 있어요.'
      diary.setError(error)
      return { status: 'rejected', error }
    }
    await bank.refresh()
    const res = await diary.buyPersonalYardProp(item, requestId)
    if (res.status === 'ok') await bank.refresh()
    return res
  }
  async function expandIsland(
    owner: YardPropOwner,
    targetTier: 2 | 3,
    requestId: string,
  ): Promise<YardActionOutcome> {
    if (owner === 'shared') {
      if (!diary.pair) return { status: 'rejected', error: '커플 연결을 확인해 주세요.' }
      return diary.runSharedYardAction({ action: 'expandIsland', targetTier, requestId })
    }
    if (!viewer) {
      const error = '로그인 후 섬을 확장할 수 있어요.'
      diary.setError(error)
      return { status: 'rejected', error }
    }
    await bank.refresh()
    const res = await diary.expandPersonalIsland(targetTier, requestId)
    if (res.status === 'ok') await bank.refresh()
    return res
  }
  async function refreshYardState(owner: YardPropOwner): Promise<boolean> {
    if (owner === 'shared') {
      if (!diary.pair) return false
      return diary.command({ action: 'sync' })
    }
    if (!viewer) return false
    await bank.refresh()
    return diary.syncPersonalYard(true)
  }
  async function buyFurniture(item: ProductId) {
    if(viewer && diary.token && current.current.commands?.length)await bank.refresh()
    if(viewer && !diary.token)return bank.purchase('buyFurniture',{item,role:0})
    if (diary.token)
      return (
        !!diary.pair &&
        (await diary.command({ action: 'sync' })) &&
        diary.command({
          action: 'buyFurniture',
          item,
          sharedHouse: diary.atHome === 'shared',
        })
      )
    const next = update(current.current, { type: 'buyFurniture', item }, Date.now())
    if (!next.furniture.includes(item) || !save(next)) return false
    current.current = next
    setGame(next)
    return true
  }
  async function buyDecor(item: GoodId) {
    if(viewer && diary.token && current.current.commands?.length)await bank.refresh()
    if(viewer && !diary.token)return bank.purchase('buyDecor',{item,role:0})
    if (diary.token) {
      if (!diary.pair) return false
      return (
        (await diary.command({ action: 'sync' })) &&
        diary.command({ action: 'buyDecor', item, sharedGarden: !!gardenPair })
      )
    }
    const next = update(current.current, { type: 'buyDecor', item }, Date.now())
    if (!next.gardenItems.includes(item) || !save(next)) return false
    current.current = next
    setGame(next)
    return true
  }
  async function purchase(role: 0 | 1, product: Product, wear?: boolean) {
    if(viewer && diary.token && current.current.commands?.length)await bank.refresh()
    const item = product.id
    if(viewer && !diary.token)return bank.purchase(wear===undefined?'buy':'wear',{item,role,wear})
    if (diary.token) {
      if (!diary.pair || diary.pair.role !== role) return false
      if (wear !== undefined) return diary.command({ action: 'wear', item, wear })
      return (await diary.command({ action: 'sync' })) && diary.command({ action: 'buy', item })
    }
    const next = update(
      current.current,
      wear === undefined ? { type: 'buy', item } : { type: 'wear', role, item, wear },
      Date.now(),
    )
    if (!has(next.wardrobe.inventory, product) || !save(next)) return false
    current.current = next
    setGame(next)
    return true
  }
  const running = game.end !== null
  const unopened = diary.pair?.parcels.filter((g) => g.sender !== diary.pair?.role && !g.opened).length ?? 0
  const tree = (together ?? diary).life.tree
  const gift = surprise(tree, gardenDay(together?.serverNow ?? now), profiles)
  const giftKey = (together ? 'shared' : 'solo') + gift?.entry.id
  const savedGift = gift ? memories.find((e) => e.id.startsWith(gift.entry.id)) : undefined
  const todayEntry = memories.find(
    (e) => e.day === game.day && e.kind === '일기' && !e.id.startsWith('anniversary-'),
  )
  const feelings = profiles.map((p, i) => {
    const a = attention[friendKey(i)]
    return feeling(
      p,
      visiting ? -1 : place,
      period,
      todayEntry ? thought(todayEntry, p).topic : '',
      !!gift,
      a?.until > now ? a.kind : undefined,
    )
  })
  const blocked = !!modal || running || !!together?.proposal || !!together?.moment || editing || campMenuOpen
  const giftNotice = !!gift && !savedGift && later !== giftKey && !muted && !blocked && pilot === null
  useEffect(() =>
    world.current?.setFeelings(feelings, quiet, blocked, !!diary.pair?.online, !!together?.partnerWalking),
    [feelings[0].mood, feelings[0].reason, feelings[1].mood, feelings[1].reason, quiet, blocked, diary.pair?.online, together?.partnerWalking],
  )
  async function date(name: Moment) {
    if (running) return false
    if (together)
      return diary.command({
        action: 'moment',
        moment: name,
        stage: together.stage,
      })
    return world.current?.play(name) ?? false
  }
  const seconds = Math.max(0, Math.ceil((game.end === null ? game.remaining : game.end - now) / 1000))
  const clock = [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':')
  const done = completed(game).length
  const next = destinations[(game.stage + 1) % destinations.length]
  const [siteIndex, setSiteIndex] = useState(-1)
  useEffect(() => {
    if (base || (pilot === null && !together)) {
      setSiteIndex(-1)
      return
    }
    const check = () => {
      const here = world.current?.trailPosition()
      setSiteIndex(here?.stage === place
        ? allSites.findIndex((_, i) => (i !== secret || opened) && nearbySite(place, i, here.point))
        : -1)
    }
    check()
    const id = window.setInterval(check, 240)
    return () => window.clearInterval(id)
  }, [base, pilot, !!together, place, opened])
  const site = allSites[siteIndex]
  function toggleSound() {
    if (!sound) {
      audio ??= new AudioContext()
      void audio.resume()
      chime()
    }
    enabled.current = !sound
    setSound(!sound)
  }

  return {
    mobile,
    personal,
    game,
    place,
    sound,
    modal,
    setModal,
    campMenuOpen,
    setCampMenuOpen,
    testsOpen,
    setTestsOpen,
    diary:{...diary,progress,bank},
    baseTo,
    openHouse,
    visitingPartner, visitReason, showPartner, visitEnded,
    campDinner,
    together,
    pilot,
    nearby,
    setPortrait,
    enterGarden,
    activeCampRole,
    switchCampRole,
    openCampTarget,
    profiles,
    openDiary,
    openDay,
    rewardPage,
    openRewards:()=>{openDay();setRewardPage(true)},
    takePortrait,
    current,
    world,
    message,
    send,
    running,
    toggleSound,
    warning,
    campAnchorStore,
    campHover,
    campNearby,
    target,
    writeFlowerNote,
    basket,
    friendKey,
    memories,
    growth,
    revisit,
    previews,
    selfie,posing,setPosing,
    toast,
    muted,
    mute,
    snooze,
    careFor,
    manual,
    ask,
    now,
    season,
    weather,
    WeatherIcon,
    text,
    input,
    editing,
    edit,
    list,
    unopened,
    gift,
    giftKey,
    blocked,
    giftNotice,
    date,
    clock,
    done,
    next,
    site,
    campView,
    setCampView,
    islandMap,
    showIslandMap,
    base,
    travel,
    stageCulinary,
    personalCast,
    saveCast,
    portrait,
    chooseFlower,
    flowerNote,
    flower,
    sender,
    pairTab,
    savePortrait,
    give,
    quiet,
    setQuiet,
    record,
    showRecord,
    mode,
    setMode,
    seasonChoice,
    chooseSeason,
    weatherChoice,
    chooseWeather,
    period,
    saveCampDishToDiary,
    outfits,
    buyFurniture,
    buyYardProp,
    expandIsland,
    refreshYardState,
    purchase,
    savedGift,
    feelings,
    aim,
    gardener,
    setGardener,
    visiting,
    gardenPair,
    actors,
    canvas,
    buyDecor,
  }
}
export type TripController = ReturnType<typeof useTrip>
function needsGuestSetup() {
  if (viewer || resumePair || location.hash === '#travel') return false
  try {
    return ![castKey, key, 'our-trip-notes', legacyKey, 'our-trip-progress-cast-v1'].some(
      name => localStorage.getItem(deviceKey(name)) !== null,
    )
  } catch {
    // Do not replace a profile when its storage cannot be read.
    return false
  }
}

function Entry() {
  const [setup, showSetup] = useState(needsGuestSetup)
  if (!setup) return <App />
  return <SoloOnboarding initialSpecies="bear" initialNickname="" onComplete={({species, nickname})=>{
    const cast = defaultProfiles(species, species === 'raccoon' ? 'bear' : 'raccoon')
    cast[0].nickname = nickname.trim()
    if (!validProfile(cast[0])) return false
    try {
      if (needsGuestSetup()) localStorage.setItem(deviceKey(castKey), JSON.stringify(cast))
      else if (!localStorage.getItem(deviceKey(castKey))) return false
    } catch {
      return false
    }
    showSetup(false)
    return true
  }} />
}

function App() {
  const trip = useTrip()
  const {
    game,
    place,
    aim,
    diary,
    together,
    pilot,
    chooseFlower,
    gardener,
    setGardener,
    visiting,
    gardenPair,
    flower,
    profiles,
    previews,
    now,
    season,
    weather,
    period,
    actors,
    canvas,
    world,
    buyDecor,
    running,
  } = trip
  return (
    <main
      className={visiting ? 'stage0 in-garden' : 'stage' + place + (together ? ' together' : '')}
      data-season={visiting ? undefined : season}
      data-weather={visiting ? undefined : weather}
      data-mobile={trip.mobile || undefined}
      data-driving={pilot !== null || undefined}
      data-period={period}
    >
      <Sky />
      {trip.diary.recovery}
      <div className="orb" aria-hidden />
      <canvas
        ref={canvas}
        aria-label={
          (visiting ? '둘만의 정원' : destinations[place]) +
          '에서 함께하는 ' +
          profiles.map((p) => p.nickname).join(' · ')
        }
      />
      <div ref={actors} className="characters">
        {profiles.map((profile, index) => (
          <button
            key={index}
            data-pilot={
              visiting
                ? (gardenPair?.role ?? gardener) === index
                  ? index + 1
                  : undefined
                : !together && !running && pilot === index
                  ? index + 1
                  : undefined
            }
            data-label={together ? (together.role === index ? '나 · ' : '') + profile.nickname : undefined}
            aria-label={
              visiting
                ? profiles[index].nickname + ' 정원 캐릭터'
                : diary.pair
                  ? (diary.pair.role === index ? '나' : '상대') +
                    ' · ' +
                    profile.nickname +
                    ' (' +
                    animals[profile.species] +
                    ')' +
                    (together && together.role !== index ? '에게 하트 보내기' : '에게 말 걸기')
                  : {
                      bear: '곰 G-100',
                      raccoon: '라쿤 RAC001',
                      rabbit: '토끼',
                      cat: '고양이',
                    }[profile.species] + '에게 말 걸기'
            }
            popoverTarget={
              visiting ||
              (together && (together.role !== index || !!together.moment || !!together.proposal)) ||
              (!together && running)
                ? undefined
                : 'care'
            }
            onClick={(e) => {
              if (visiting) {
                world.current?.select(index as 0 | 1)
                return
              }
              if (together && together.role !== index) {
                if (!together.moment) void diary.command({ action: 'hug' })
                return
              }
              world.current?.respond(index)
              const rect = e.currentTarget.getBoundingClientRect()
              aim({
                index,
                x: Math.max(118, Math.min(innerWidth - 118, rect.left + rect.width / 2)),
                y: Math.max(12, Math.min(innerHeight - 143, rect.bottom + (together ? 36 : 10))),
              })
            }}
          >
            <span role="status" aria-live="polite" />
          </button>
        ))}
      </div>
      {visiting && world.current ? (
        <Suspense fallback={null}>
          <GardenWalk
            shop={{
              stars: gardenPair?.pinkStars??game.stars,
              owned: gardenPair?.sharedItems ?? game.gardenItems,
              buy: buyDecor,
            }}
            world={world.current}
            room={gardenPair}
            diary={diary}
            profiles={profiles}
            role={gardenPair?.role ?? gardener}
            select={setGardener}
            previews={previews}
            flower={flower}
            choose={chooseFlower}
            now={now}
            exit={() => {
              diary.setError('')
              diary.visit(null)
            }}
          />
        </Suspense>
      ) : (
        <>
          <HudLayout trip={trip} />
          <ModalRouter trip={trip} />
          {trip.posing && (
            <Suspense fallback={null}>
              <PoseCamera
                diary={diary}
                place={destinations[place]}
                close={() => trip.setPosing(false)}
                shoot={(pose, wide) => world.current?.posePhoto(pose, wide, place) ?? null}
              />
            </Suspense>
          )}
        </>
      )}
    </main>
  )
}
async function loadContent() {
  try {
    const response=await fetch('/api/content',{cache:'no-store',signal:AbortSignal.timeout(5000)})
    if(!response.ok)throw Error()
    applyEdition(await response.json())
  } catch { console.warn('콘텐츠를 불러오지 못해 기본 설정으로 시작합니다.') }
}
void Promise.all([bootstrap(),loadContent()]).then(() => {
  const root = createRoot(document.getElementById('root')!)
  try {
    recoverBackup(localStorage)
  } catch (e) {
    if (!(e instanceof DOMException && e.name === 'SecurityError')) {
      root.render(<p role="alert">중단된 복원을 정리하지 못했어요. 저장 공간을 확보한 뒤 다시 열어 주세요.</p>)
      return
    }
  }
  root.render(<Entry />)
  if (new URLSearchParams(location.search).get('measure') === '1')
    void import('./betaMeasure').then(module => module.installMeter())
})
