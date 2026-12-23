import { Tank } from '../components/NatureBook'
import { fedToday } from '../travel/wildlife'
import { waitingAtDoor } from './doorstep'
import { deviceKey, viewer } from '../account'
import { useRef, useEffect, useState, useMemo } from 'react'
import { outings } from './yard'
import { Footprints, Ship, Sandwich as Picnic } from 'lucide-react'
import {
  HouseHeart,
  Scan,
  PanelsTopLeft,
  LayoutGrid,
  ChevronDown,
  Armchair,
  BedDouble,
  CookingPot,
  BookOpen,
  Flower2,
  Utensils,
  Palette,
  Check,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Leaf,
  Shuffle,
  Sparkles,
} from 'lucide-react'
import {
  pieces,
  themes,
  furniture,
  routine,
  dishes,
  type Home,
  type HomeChange,
  type Theme,
  type Piece,
} from './home'
import { SkyKey } from '../components/SkyBook'
import { buildHouse } from './homeScene'
import { useEncounter } from '../Encounter'
import { recipeById } from '../cooking/campDinner'
import { dishImage } from '../cooking/campDinnerArt'
import { useSnapshots } from '../journal/Diary'
import type { DiaryState } from '../journal/useDiary'
import { collection, displayFor, recollections } from './display'
import { DisplayEditor } from '../components/DisplayEditor'
import type { Profiles, Role } from '../pair'
import type { Outfits } from '../shop/wardrobe'
import type { Period } from '../day'
import { artwork } from '../characters/paper'
import { feeling, moods } from '../feelings'
import { tastes } from '../growth'
import { thought } from '../remember'
import { gardenDay } from '../garden/gardenLife'
import './house.css'
import {
  Store,
  Star,
  RotateCw,
  AppWindow,
  Package,
  CloudRain,
  Tv,
  Move,
  Expand,
  LampFloor,
  Radio,
  Refrigerator,
  Fish,
  Archive,
  RectangleVertical,
  Bean,
  Sprout,
} from 'lucide-react'
import {
  catalog,
  positions,
  product,
  rooms,
  conflict,
  suggestSpot,
  type Item,
  type Room,
  type Spot,
  type ProductId,
} from '../shop/interior'
import '../garden/studio.css'
import '../travel/harbor.css'
import './homeHud.css'
import { Camera, Volume2, VolumeX } from 'lucide-react'
import { playRadio } from './houseRadio'
const uses = {
  speaker: '음악 듣기',
  mirror: '거울 사진',
  aquarium: '물고기 키우기',
  lamp: '등불 독서',
  fridge: '간식 먹기',
  pouf: '푸프에 앉기',
  drawer: '옷 고르기',
  cactus: '선인장 돌보기',
  bayWindow: '창밖 풍경 구경',
}
const symbols = {
  lamp: LampFloor,
  speaker: Radio,
  fridge: Refrigerator,
  aquarium: Fish,
  drawer: Archive,
  mirror: RectangleVertical,
  pouf: Bean,
  cactus: Sprout,
  bayWindow: AppWindow,
}
const icons = {
  stove: CookingPot,
  windowSeat: Armchair,
  bed: BedDouble,
  table: Utensils,
  plants: Flower2,
  shelf: BookOpen,
}
const doing = {
  speaker: '음악에 맞춰 춤추기',
  mirror: '거울 앞에서 포즈',
  aquarium: '물고기 구경',
  lamp: '등불 아래 독서',
  fridge: '간식 먹는 중',
  pouf: '푸프에서 휴식',
  drawer: '옷 고르는 중',
  cactus: '선인장 돌보기',
  bayWindow: '창밖 풍경 구경 중',
  tv: 'TV 보는 중',
  rain: '창가에서 비 구경',
  stove: '요리 중',
  windowSeat: '소파에서 휴식',
  bed: '새근새근 자는 중',
  table: '식탁에서 쉬는 중',
  plants: '꽃 돌보는 중',
  shelf: '책 읽는 중',
}
const acts = {
  stove: '요리하기',
  windowSeat: '소파에 앉기',
  bed: '잠자기',
  table: '식탁으로',
  plants: '꽃 돌보기',
  shelf: '독서하기',
}
import type { TripController } from '../main'
import { HomeBar, Sheet } from '../components/MobileSpaces'
import HomeDoorControl from '../components/HomeDoorControl'
import { YardEditor, type Decorate } from '../components/YardEditor'
import { guestHome, bottleName } from '../spaces'
import { useHomeNavigation } from './useHomeNavigation'
import { canWalk, locationsEqual, resolveRoleLocation } from './homeZone'
import type { Scope } from './sceneContract'
export default function House({
  trip,
  visit,
  shop,
  d,
  profiles,
  outfits,
  period,
  quiet,
  running,
  now,
}: {
  trip: TripController
  shop: { stars: number; owned: ProductId[]; buy: (id: ProductId) => Promise<boolean> }
  visit: (stop: number) => void
  d: DiaryState
  profiles: Profiles
  outfits: Outfits
  period: Period
  quiet: boolean
  running: boolean
  now: number
}) {
  const [yardEditing, editYard] = useState(false)
  const [tools, setTools] = useState(false)
  const [guestStep, setGuestStep] = useState<Home['steps']>({})
  const viewOnly = d.pair?.spaces?.guestRoom
  const viewing = trip.visitingPartner && !!viewOnly
  const pair = !viewing && d.atHome === 'shared' ? d.pair : null
  const home = viewing ? { ...guestHome(viewOnly), steps: guestStep } : (pair?.house ?? d.house)
  const bottle = viewing || d.pair?.departed ? undefined : d.pair?.spaces?.bottle
  const [exhibiting, exhibit] = useState(false)
  const scope: Scope = viewing ? 'visit' : pair ? 'shared' : 'personal'
  const snapshots = useSnapshots(trip.game)
  const photos = useMemo(() => {
    if (viewing) return []
    const shared = d.pair?.entries.filter((e) => e.visibility === 'shared') ?? []
    return (pair ? shared : [...shared, ...d.personal, ...snapshots]).filter(
      (e) => e.kind === '사진' && !!e.image,
    )
  }, [viewing, !!pair, d.pair?.entries, d.personal, snapshots])
  const bottleTitle = bottle ? bottleName(bottle) : null
  const ownedFinds = collection(home.marks, !!bottleTitle)
  const display = displayFor(home.display, ownedFinds)
  const frames = display.frames.map((id) => photos.find((p) => p.id === id))
  const recall = recollections(frames, display.shelf, bottleTitle)
  const openDisplay = () => {
    d.setError('')
    exhibit(true)
  }
  const [selected, select] = useState<Role>(0)
  const role = pair?.role ?? selected
  const [mode, modeTo] = useState<'live' | 'edit' | 'food' | 'shop' | 'arrange'>('live')
  const [draft, setDraft] = useState<Spot | null>(null)
  const [revision, remember] = useState(0)
  const [wanted, want] = useState<ProductId | null>(null)
  const owned = pair?.sharedFurniture ?? shop.owned
  const list = positions(home)
  const placed = catalog.filter((p) => list.some((s) => s.item === p.id)).map((p) => p.id)
  const [arrivals, arrive] = useState('')
  const lastArrival = useRef('')
  const [playing, play] = useState(false)
  const stop = useRef<(() => void) | null>(null)
  const [extras, showExtras] = useState(false)
  const [more, setMore] = useState(false)
  const [scenic, setScenic] = useState(false)
  const moreButton = useRef<HTMLButtonElement>(null)
  const [pictures, preview] = useState<Record<string, string>>({})
  const issue = draft ? conflict(draft, list, !!home.expanded) : undefined
  const itemName = (id: Item) => product(id)?.name ?? furniture[id as Piece]
  const currentRoom = (id: string | null) => list.find((s) => s.item === id)?.room ?? 'living'
  const leisure = home.activities.filter((a) => a === 'rain' || a === 'tv')
  const nav = useHomeNavigation({
    scope,
    role,
    home,
    commitStep: async (change) => {
      const ok = await send(
        change,
        change.z > 3.25 ? '마당으로 나왔어요' : '집 안으로 들어왔어요',
      )
      return ok
    },
    onBlocked: (reason) => flash(reason),
  })
  const zone = nav.zone
  const room = nav.room
  const outside = zone === 'outdoor'
  const doorFade = nav.overlay
  // Focus an indoor room locally when a furniture activity already committed state (never commit a conflicting step!).
  const enter = (nextRoom: Room) => {
    nav.focusRoom(nextRoom)
  }
  // Cut visit fade/hit immediately if visit consent is revoked or partner disconnects.
  const wasViewing = useRef(viewing)
  useEffect(() => {
    if (wasViewing.current && !viewing) {
      nav.forcePersonalIndoor()
      changeMode('live')
    }
    wasViewing.current = viewing
  }, [viewing])
  // ESC / Back key priority: sheet/edit -> pending transition -> visit exit -> outdoor to indoor.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (exhibiting) {
        e.preventDefault()
        exhibit(false)
      } else if (yardEditing) {
        e.preventDefault()
        editYard(false)
      } else if (mode !== 'live') {
        e.preventDefault()
        changeMode('live')
      } else if (nav.busy) {
        e.preventDefault()
        nav.cancelPending()
      } else if (viewing) {
        e.preventDefault()
        nav.forcePersonalIndoor()
        trip.openHouse(false)
      } else if (outside) {
        e.preventDefault()
        void nav.requestDoor('button')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [exhibiting, yardEditing, mode, nav.busy, viewing, outside])
  function arrange(id: Item) {
    if (busy) return
    changeMode('arrange')
    remember(home.revision ?? 0)
    setDraft(suggestSpot(id, room, home))
  }
  function move(x: number, z: number) {
    if (!busy)
      setDraft((old) => (old ? { ...old, x: Math.round(x * 20) / 20, z: Math.round(z * 20) / 20 } : null))
  }
  async function purchase(id: ProductId) {
    if (busy) return
    wait(true)
    try {
      if (await shop.buy(id)) {
        want(null)
        arrange(id)
        flash('구매 완료 · 원하는 자리를 골라 주세요.')
      } else flash('구매하지 못했어요. 잔액을 확인해 주세요.')
    } finally {
      wait(false)
    }
  }
  const [first, mark] = useState<{ name: Piece; slot: number } | null>(null)
  const [busy, wait] = useState(false)
  const [notice, say] = useState('')
  const [failed, fail] = useState(false)
  const timer = useRef(0)
  const canvas = useRef<HTMLCanvasElement>(null)
  const bubble = useRef<HTMLDivElement>(null)
  const [reaction, reactTo] = useState<{
    speaker: number
    line: string
    memory?: boolean
    pet?: boolean
  } | null>(null)
  useEffect(() => {
    if (!reaction) return
    const id = setTimeout(() => reactTo(null), reaction.memory ? 3400 : 2200)
    return () => clearTimeout(id)
  }, [reaction])
  const lastMessage = pair?.house.messages?.at(-1)
  const tabs = useRef<HTMLDivElement>(null)
  const stamp = pair?.serverNow ?? now,
    day = gardenDay(stamp)
  const entry = viewing ? undefined : (pair?.entries ?? d.personal).find(
    (e) => e.day === day.replaceAll('-', '.') && e.kind === '일기',
  )
  const tree = (pair ?? d).life.tree
  const feelings = profiles.map((p) =>
    feeling(
      p,
      -2,
      period,
      entry ? thought(entry, p).topic : '',
      !!tree && tree.date <= day && tree.date.slice(5) === day.slice(5),
    ),
  )
  const where = home.activities.map((act, i) =>
    home.steps?.[i as Role]
      ? null
      : act !== 'auto'
        ? act
        : quiet || running
          ? null
          : routine(profiles[i], feelings[i].mood, Math.floor(stamp / 21000) + i, home.meal, placed),
  )
  const active = where[role]
  const ready = arrivals.split('|')[role] === active && currentRoom(active) === room
  const inTune = active === 'speaker' && ready && mode === 'live'
  function silence() {
    stop.current?.()
    stop.current = null
    play(false)
  }
  useEffect(() => {
    if (!inTune) silence()
  }, [inTune])
  useEffect(() => () => stop.current?.(), [])
  const meals = home.fish?.meals ?? 0
  const both = (!pair || pair.partnerHome) && home.activities.every((a) => a === 'mirror')
  function snap() {
    const c = canvas.current!
    const out = document.createElement('canvas')
    out.width = Math.min(850, c.width)
    out.height = Math.round((out.width * c.height) / c.width)
    const ctx = out.getContext('2d')!
    ctx.fillStyle = '#fff3e4'
    ctx.fillRect(0, 0, out.width, out.height)
    ctx.drawImage(c, 0, 0, out.width, out.height)
    void send(
      { type: 'portrait', image: out.toDataURL('image/webp', 0.84) },
      '다이어리에 둘의 사진을 남겼어요.',
    )
  }
  function useItem(item: ProductId) {
    if (busy) return
    if (mode !== 'live') {
      arrange(item)
      return
    }
    showExtras(true)
    void send({ type: 'use', value: item }, profiles[role].nickname + ' · ' + itemName(item) + '에 가는 중')
  }
  const cook = home.cooking
  const left = cook ? Math.max(0, Math.ceil((cook.end - stamp) / 1000)) : 0
  const recipe = cook?.recipe ?? home.meal
  const chef = cook && (cook.chef === role || cook.joined)
  const interaction = useEncounter(pair, d, room, role, profiles, !!cook || busy)
  const deliveryKey = deviceKey('trip-doorstep-v1')
  const [noticed, setNoticed] = useState<string[]>(() => {
    try {
      const data = JSON.parse(localStorage.getItem(deliveryKey) ?? '[]')
      if (Array.isArray(data)) return data.filter((id) => typeof id === 'string').slice(-64)
    } catch {}
    return []
  })
  const pending = waitingAtDoor(d.pair, noticed)
  const ownStep = home.steps?.[role]
  const atDoor =
    ownStep &&
    ownStep.room === 'living' &&
    ownStep.z >= 2.65 &&
    ownStep.z <= 3.25 &&
    Math.abs(ownStep.x) < 0.8
  const delivery =
    !viewing &&
    !outside &&
    mode === 'live' &&
    room === 'living' &&
    !quiet &&
    !running &&
    !busy &&
    !tools &&
    !cook &&
    !interaction.here &&
    !interaction.menu &&
    !reaction &&
    !draft &&
    home.activities[role] === 'auto' &&
    (!ownStep || atDoor) &&
    role === d.pair?.role &&
    (!pair || !pair.partnerHome)
      ? pending
      : undefined
  const compact = mode === 'live' && !outside && !recipe && !(placed.length && extras) && !interaction.menu
  const canScenic = compact || (outside && mode === 'live' && !yardEditing && !interaction.menu)
  useEffect(() => {
    if (!compact) {
      setMore(false)
      setScenic(false)
    }
  }, [compact])
  useEffect(() => {
    if (!more && !scenic) return
    function dismiss(e: KeyboardEvent) {
      if (e.key !== 'Escape' || document.querySelector(':popover-open')) return
      e.preventDefault()
      e.stopPropagation()
      if (more) moreButton.current?.focus()
      setMore(false)
      setScenic(false)
    }
    function outsidePanel(e: PointerEvent) {
      if (e.target instanceof Element && !e.target.closest('.house-panel')) setMore(false)
    }
    window.addEventListener('keydown', dismiss, true)
    if (more) window.addEventListener('pointerdown', outsidePanel, true)
    return () => {
      window.removeEventListener('keydown', dismiss, true)
      window.removeEventListener('pointerdown', outsidePanel, true)
    }
  }, [more, scenic])
  useEffect(() => {
    if (mode !== 'live' && interaction.here) changeMode('live')
  }, [interaction.here?.id])
  const sharedRoom = interaction.active?.place
  useEffect(() => {
    if (sharedRoom && sharedRoom !== 'garden') {
      enter(sharedRoom)
      changeMode('live')
    }
  }, [interaction.active?.id])
  function flash(line: string) {
    say(line)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => say(''), 2900)
  }
  async function send(change: HomeChange, line: string, actor = role): Promise<boolean> {
    if (busy || viewing) return false
    const localStep = !pair && change.type === 'step'
    if (!localStep) wait(true)
    try {
      const ok = await d.household(change, actor)
      if (ok) {
        if (!localStep) flash(line)
        if (change.type === 'place' || (change.type === 'yard' && change.spot))
          reactTo({
            speaker: role,
            line: change.type === 'yard' ? '우리 마당에 딱이야!' : '여기 두니까 더 아늑하다!',
          })
        mark(null)
        if (change.type === 'place' || change.type === 'remove') setDraft(null)
        if (change.type === 'expand') {
          setDraft(null)
          modeTo('live')
        }
        if (
          change.type === 'step' ||
          change.type === 'act' ||
          change.type === 'use' ||
          change.type === 'leisure' ||
          change.type === 'cook' ||
          change.type === 'join' ||
          change.type === 'serve'
        ) {
          nav.clearAnchor(actor)
          if (!pair && (change.type === 'leisure' || (change.type === 'use' && change.value === 'mirror'))) {
            nav.clearAnchor((1 - actor) as Role)
          }
        }
        if (change.type === 'use') enter(currentRoom(change.value))
        if (change.type === 'serve') enter(currentRoom('table'))
        if (change.type === 'cook' || change.type === 'join') enter(currentRoom('stove'))
        if (change.type === 'leisure') enter(change.value === 'tv' ? currentRoom('windowSeat') : 'living')
        if (change.type === 'act' && change.value !== 'auto') enter(currentRoom(change.value))
        if (change.type === 'cook') modeTo('live')
      } else {
        mark(null)
        if (change.type === 'place' || change.type === 'remove') setDraft(null)
      }
      return ok
    } finally {
      if (!localStep) wait(false)
    }
  }
  function choose(name: Piece) {
    if (busy) return
    if (mode === 'shop' || mode === 'arrange') {
      arrange(name)
      return
    }
    if (mode === 'edit') {
      const slot = home.layout.indexOf(name)
      if (!first || first.name === name) {
        mark(first ? null : { name, slot })
        return
      }
      void send(
        { type: 'swap', a: first.name, b: name, from: first.slot, to: slot },
        '두 가구의 자리를 바꿨어요.',
      )
      return
    }
    if (name === 'stove') {
      enter(currentRoom('stove'))
      if (cook) {
        flash('아래에서 요리 상태를 확인해 주세요.')
        return
      }
      modeTo('food')
      return
    }
    if (chef) {
      flash('요리를 먼저 식탁에 차려 주세요.')
      return
    }
    modeTo('live')
    void send({ type: 'act', value: name }, profiles[role].nickname + ' · ' + doing[name])
  }
  const clockOffset = useMemo(() => (pair ? pair.serverNow - Date.now() : 0), [pair?.serverNow])
  const lastMessageIsFresh = lastMessage && pair && !pair.departed && pair.serverNow - lastMessage.time < 8500
  const partnerRole = (1 - role) as Role
  const partnerLoc = resolveRoleLocation(home, partnerRole)
  const partnerSamePlace = locationsEqual(partnerLoc, nav.location)
  const visibleRoles: [boolean, boolean] = viewing
    ? [role === 0, role === 1]
    : pair
      ? [
          role === 0 ? true : !!pair.partnerHome && partnerSamePlace,
          role === 1 ? true : !!pair.partnerHome && partnerSamePlace,
        ]
      : [true, true]
  const doorDisabledReason = chef
    ? '요리를 먼저 마쳐 주세요.'
    : interaction.here
      ? '교감을 먼저 마쳐 주세요.'
      : draft
        ? '배치 중인 가구를 먼저 저장하거나 취소해 주세요.'
        : mode !== 'live'
          ? '꾸미기 모드를 먼저 닫아 주세요.'
          : undefined
  const partnerLocationLabel =
    pair && pair.partnerHome && !partnerSamePlace
      ? partnerLoc.zone === 'outdoor'
        ? '상대는 마당에 있어요'
        : `상대는 ${rooms[partnerLoc.room]}에 있어요`
      : null
  const frame = {
    moods: feelings.map(f => f.mood),
    idleAllowed: !viewing && !outside && !pair?.partnerHome && !quiet && !running && !busy && !nav.busy &&
      !tools && !cook && !chef && !recipe && !exhibiting && !interaction.here && !interaction.menu &&
      mode === 'live' && room === 'living' && home.activities.every(a => a === 'auto') &&
      !home.steps?.[0] && !home.steps?.[1],
    clockOffset,
    season: trip.season,
    memories: viewing ? 0 : ownedFinds.length + photos.length,
    frames,
    projection: viewing ? undefined : d.pair?.rewards?.projection,
    shelf: display.shelf,
    recall:
      !viewing &&
      !exhibiting &&
      !outside &&
      room === 'living' &&
      !busy &&
      !nav.busy &&
      !cook &&
      !running &&
      !quiet &&
      !tools &&
      mode === 'live' &&
      !interaction.here &&
      !interaction.menu &&
      !delivery &&
      !lastMessageIsFresh
        ? recall
        : [],
    rememberLine: (speaker: number, line: string) => reactTo({ speaker, line, memory: true }),
    delivery,
    found: (id: string) => {
      if (delivery?.id !== id) return
      const next = [...noticed, id].slice(-64)
      setNoticed(next)
      try {
        localStorage.setItem(deliveryKey, JSON.stringify(next))
      } catch {}
      reactTo({ speaker: role, line: delivery.line })
    },
    bottle,
    encounter: interaction.active,
    moveHands: interaction.moveHands,
    zone,
    outside,
    onDoor: (source: 'mesh' | 'button') => {
      void nav.requestDoor(source, { disabledReason: doorDisabledReason })
    },
    visibleRoles,
    actorAnchors: nav.anchors,
    touch:
      mode === 'live' && !viewing && !running
        ? (i: number, pet = false) => {
            if (pet) {
              reactTo({ speaker: i, pet: true, line: ['네 손길이 참 포근해!', '조금만 더 쓰다듬어 줘!'][i] })
              return
            }
            reactTo({
              speaker: i,
              line:
                period === 'night'
                  ? '오늘도 고생 많았어!'
                  : outside
                    ? '꽃길을 같이 걸을까?'
                    : i === role
                      ? '기다리고 있었어!'
                      : '네 옆이 제일 좋아.',
            })
          }
        : undefined,
    speaker: reaction
      ? reaction.speaker
      : lastMessage && pair && !pair.departed && pair.serverNow - lastMessage.time < 8500
        ? lastMessage.author
        : null,
    bubble,
    preview,
    shopping: mode === 'shop' && !Object.keys(pictures).length,
    role,
    walk: (x: number, z: number) => {
      if (!canWalk(zone, room, { x, z }, !!home.expanded)) return
      if (viewing) {
        setGuestStep({ [role]: { room, x, z } })
        nav.clearAnchor(role)
        return
      }
      if (mode === 'live' && !busy && !nav.busy && !chef && !interaction.here) {
        void send(
          { type: 'step', room: zone === 'outdoor' ? 'living' : room, x, z },
          zone === 'outdoor' ? '마당을 산책해요' : profiles[role].nickname + ' · 여기서 잠깐 쉬어요.',
        )
      }
    },
    home,
    onRoomDoor: (next: Room) => moveRoom(next),
    where,
    selected: first?.name ?? null,
    outfits,
    period,
    choose: viewing ? () => {} : choose,
    room,
    draft,
    editing: mode === 'arrange',
    invalid: !!issue,
    move,
    select: (id: Item) => (viewing ? undefined : product(id) ? useItem(id as ProductId) : arrange(id)),
    arrived: (state: string) => {
      if (state !== lastArrival.current) {
        lastArrival.current = state
        arrive(state)
      }
    },
  }
  const view = useRef(frame)
  view.current = frame
  useEffect(() => {
    try {
      const dispose = buildHouse(
        canvas.current!,
        profiles,
        Array.from(tabs.current!.querySelectorAll('button')),
        () => view.current,
      )
      return () => {
        dispose()
        clearTimeout(timer.current)
      }
    } catch (e) {
      console.error(e)
      fail(true)
    }
  }, [profiles[0].species, profiles[1].species])
  function changeMode(next: typeof mode) {
    setDraft(null)
    want(null)
    mark(null)
    showExtras(false)
    modeTo(next)
    say('')
    d.setError('')
  }
  const destination = outings.findIndex((_, i) => arrivals.split('|')[role] === 'yard' + i)
  function moveRoom(next: Room) {
    if (next === room || !home.expanded || busy || nav.busy || chef || interaction.here) return
    if (mode !== 'live' && !viewing) {
      void nav.requestRoom(next, { label: rooms[room] + ' → ' + rooms[next] })
      mark(null)
      if (draft) setDraft(suggestSpot(draft.item, next, home))
      return
    }
    void nav.requestRoom(next, {
      label: rooms[room] + ' → ' + rooms[next],
      disabledReason: doorDisabledReason,
    })
  }
  function stroll(x: number, z: number) {
    const goingOut = z > 3.25
    if (goingOut !== outside) {
      void nav.requestDoor('button', {
        disabledReason: doorDisabledReason,
        onSuccess: () => changeMode('live'),
      })
      return
    }
    if (viewing) {
      setGuestStep({ [role]: { room: 'living', x, z } })
      nav.clearAnchor(role)
      return
    }
    void send(
      { type: 'step', room: 'living', x, z },
      goingOut ? '마당을 산책해요' : '집 안으로 들어왔어요',
    )
  }
  const decorate: Decorate = (index, spot) =>
    void send({ type: 'yard', index, spot, revision: home.yardRevision ?? 0 }, '마당을 꾸몄어요')
  const yardOwner = pair ? 'shared' : 'personal'
  const yardStars = pair ? (pair.pinkStars ?? 0) : trip.game.stars
  const canBuyYard = pair ? !pair.invite && !pair.departed : !!viewer
  const yardAccountId = viewer?.id ?? null
  const yardRoomId = pair ? (viewer?.room ?? null) : null
  const handleBuyYardProp = (item: import('../shop/yardCatalog').YardPropItemId, requestId: string) =>
    trip.buyYardProp(item, yardOwner, requestId)
  const handleExpandIsland = (targetTier: 2 | 3, requestId: string) =>
    trip.expandIsland(yardOwner, targetTier, requestId)
  const handleRefreshYard = () => trip.refreshYardState(yardOwner)
  return (
    <div
      className="house-view"
      data-space={viewing ? 'partner-home' : outside ? 'yard' : 'home'}
      data-zone={zone}
      data-bottle={(bottle && bottleName(bottle)) || undefined}
      data-tools={tools || undefined}
      data-simple={
        (trip.mobile &&
          mode === 'live' &&
          !tools &&
          !recipe &&
          !extras &&
          !interaction.menu &&
          !interaction.here) ||
        undefined
      }
      data-outside={outside}
      data-mode={mode}
      data-dock={outside || (mode === 'live' && !recipe && !(placed.length && extras))}
      data-theme={home.theme}
      data-scenic={canScenic && scenic}
    >
      {exhibiting && !viewing && (
        <DisplayEditor
          display={display}
          photos={photos}
          owned={ownedFinds}
          bottle={bottleTitle}
          shared={!!pair}
          error={d.error}
          close={() => exhibit(false)}
          save={(change) => d.household(change, role)}
        />
      )}
      {(trip.mobile || viewing) && (
        <HomeBar
          key={viewing ? 'guest' : String(trip.personal)}
          trip={trip}
          home={home}
          exhibit={openDisplay}
          guest={viewing}
          outside={outside}
          disabled={busy || nav.busy || !!chef || !!interaction.here}
          visit={trip.showPartner}
          back={() => {
            setTools(false)
            if (viewing) {
              nav.forcePersonalIndoor()
              trip.openHouse(false)
            } else {
              void nav.requestDoor('button', { disabledReason: doorDisabledReason })
            }
          }}
          stroll={() => void nav.requestDoor('button', { disabledReason: doorDisabledReason })}
          edit={() => {
            setTools(false)
            changeMode('edit')
          }}
          expand={() => void send({ type: 'expand' }, '거실 · 침실 · 주방으로 방을 넓혔어요.')}
          decorate={decorate}
          yardOwner={yardOwner}
          yardStars={yardStars}
          canBuyYard={canBuyYard}
          yardAccountId={yardAccountId}
          yardRoomId={yardRoomId}
          onBuyYardProp={viewing ? undefined : handleBuyYardProp}
          onExpandIsland={viewing ? undefined : handleExpandIsland}
          onRefreshYard={viewing ? undefined : handleRefreshYard}
          onYardProp={
            viewing
              ? undefined
              : (change) =>
                  void send(
                    change,
                    change.op === 'remove'
                      ? '마당 소품을 보관함에 넣었어요.'
                      : change.op === 'move'
                        ? '마당 소품 위치를 옮겼어요.'
                        : '마당에 소품을 놓았어요.',
                  )
          }
          tools={tools}
          toggle={() => setTools(!tools)}
        />
      )}
      {!viewing && <>
      {!trip.mobile && outside && yardEditing && (
        <Sheet title="마당 꾸미기" close={() => editYard(false)}>
          <YardEditor
            home={home}
            decorate={decorate}
            owner={yardOwner}
            stars={yardStars}
            canPurchase={canBuyYard}
            accountId={yardAccountId}
            roomId={yardRoomId}
            onBuyProp={handleBuyYardProp}
            onExpandIsland={handleExpandIsland}
            onRefreshYard={handleRefreshYard}
            onYardProp={(change) =>
              void send(
                change,
                change.op === 'remove'
                  ? '마당 소품을 보관했어요.'
                  : change.op === 'move'
                    ? '마당 소품 위치를 옮겼어요.'
                    : '마당에 새 소품을 놓았어요.',
              )
            }
            disabled={busy || !!chef}
          />
          {d.error && <p role="alert">{d.error}</p>}
        </Sheet>
      )}
      {trip.mobile && mode === 'live' && tools && (
        <button className="m-secondary close-tools" onClick={() => setTools(false)}>
          생활 접기
        </button>
      )}
      {canScenic && (
        <button
          className="scene-toggle"
          aria-label={scenic ? '메뉴 보이기' : '메뉴 숨기기'}
          title={scenic ? '메뉴 보이기' : '메뉴 숨기기'}
          onClick={() => setScenic(!scenic)}
        >
          {scenic ? <PanelsTopLeft size={20} /> : <Scan size={20} />}
        </button>
      )}
      {mode === 'live' && !outside && !interaction.here && (
        <div className="yard-launch">
          <HomeDoorControl
            zone={zone}
            room={room}
            scope={scope}
            busy={busy || nav.busy}
            disabledReason={doorDisabledReason}
            onDoor={() => void nav.requestDoor('button', { disabledReason: doorDisabledReason })}
            onReturnHome={() => {
              nav.forcePersonalIndoor()
              trip.openHouse(false)
            }}
          />
        </div>
      )}
      <div className="house-nav" hidden={outside} inert={!!interaction.here}>
        {home.expanded ? (
          (Object.keys(rooms) as Room[]).map((key) => (
            <button
              key={key}
              aria-pressed={room === key}
              onClick={() => moveRoom(key)}
            >
              {rooms[key]}
            </button>
          ))
        ) : (
          <button
            disabled={busy || !!cook || !!draft}
            onClick={() => send({ type: 'expand' }, '거실 · 침실 · 주방으로 확장했어요.')}
          >
            <Expand size={16} />방 3개로 확장 · 무료
          </button>
        )}
        <button className="store-link" aria-pressed={mode === 'shop'} onClick={() => changeMode('shop')}>
          <Store size={17} />
          가구 상점{' '}
          <span>
            <Star size={14} fill={pair?'#ff86a5':'#ffca48'} />
            {pair?'핑크별 ':'별 조각 '}
            {shop.stars}
          </span>
        </button>
        {!trip.mobile && !viewing && !outside && mode === 'live' && <SkyKey diary={d} spot="desktop" />}
      </div>
      <div className="house-place">
        <HouseHeart size={16} />
        {pair
          ? partnerLocationLabel ?? (pair.partnerHome ? '둘이 함께 있어요' : '우리 집 · 나만 접속 중')
          : '나의 집'}
      </div>
      {home.expanded && trip.mobile && compact && !tools && !viewing && (
        <nav className="room-doors-bar" aria-label="방 이동">
          {(['bedroom', 'living', 'kitchen'] as Room[]).map((key) => {
            const active = room === key
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                disabled={busy || !!chef || !!doorFade}
                onClick={() => moveRoom(key)}
              >
                {key === 'bedroom' && !active && <ChevronLeft size={14} aria-hidden />}
                <span>{rooms[key]}</span>
                {key === 'kitchen' && !active && <ChevronRight size={14} aria-hidden />}
              </button>
            )
          })}
        </nav>
      )}
      {doorFade && (
        <div className="door-transition" data-kind={doorFade.kind} role="status" aria-live="polite">
          <div className="door-transition-pill">
            {doorFade.kind === 'out' ? (
              <Leaf size={18} aria-hidden />
            ) : (
              <HouseHeart size={18} aria-hidden />
            )}
            <span>{doorFade.label}</span>
          </div>
        </div>
      )}
      </>}
      <div className="house-stage">
        <canvas
          ref={canvas}
          aria-label={viewing ? '상대 집과 마당 구경' : '둘만의 집 가구 배치'}
          style={{ touchAction: draft || frame.touch ? 'none' : 'auto' }}
        />
        <div ref={bubble} aria-hidden="true" hidden className="room-bubble">
          {reaction ? (
            <span className="happy-line" data-pet={reaction.pet} role="status">
              {reaction.line}
              <i aria-hidden>♥</i>
            </span>
          ) : (
            lastMessage?.text
          )}
        </div>
        {failed && <p role="alert">3D 화면을 열 수 없어요. 아래 메뉴에서 가구를 선택할 수 있어요.</p>}
      </div>
      {/* The scene uses both tab elements as animation anchors even in read-only mode. */}
      <div className="house-tabs" ref={tabs} hidden={viewing} inert={viewing}>
        {profiles.map((p, i) => {
          const spot = where[i]
          const actorLoc = resolveRoleLocation(home, i as Role)
          const inCurrentPlace =
            nav.anchors[i as Role] !== null || locationsEqual(actorLoc, nav.location)
          return (
            <button
              key={i}
              aria-pressed={i === role}
              disabled={(!!pair && i !== role) || (!pair && !inCurrentPlace) || busy || nav.busy || !!interaction.here}
              onClick={() => {
                if (!inCurrentPlace) return
                select(i as Role)
                changeMode('live')
              }}
            >
              <img alt="" src={artwork[p.species]} />
              <span>
                {p.nickname}
                {pair && i === role ? ' · 나' : ''}
                <small>
                  {interaction.active ? (
                    '함께 교감 중'
                  ) : actorLoc.zone === 'outdoor' ? (
                    '마당 산책 중'
                  ) : (
                    <>
                      {home.expanded
                        ? rooms[
                            home.steps?.[i as Role]?.room ?? currentRoom(spot === 'tv' ? 'windowSeat' : spot)
                          ] + ' · '
                        : home.activities[i] === 'auto' && !home.steps?.[i as Role]
                          ? '자동 · '
                          : ''}
                      {spot === 'table' && home.meal
                        ? '식사 중'
                        : spot
                          ? doing[spot]
                          : '쉬는 중'}
                    </>
                  )}
                </small>
              </span>
            </button>
          )
        })}
      </div>
      {!viewing && <>
      {outside ? (
        <div className="house-panel yard-panel">
          <div className="house-note" role="status">
            {d.error ||
              (destination >= 0
                ? outings[destination].name + '에 도착했어요'
                : '길을 누르거나 방향키로 걸어 보세요')}
          </div>
          <HomeDoorControl
            zone={zone}
            room={room}
            scope={scope}
            busy={busy || nav.busy}
            disabledReason={doorDisabledReason}
            onDoor={() => void nav.requestDoor('button', { disabledReason: doorDisabledReason })}
            onReturnHome={() => {
              nav.forcePersonalIndoor()
              trip.openHouse(false)
            }}
          />
          {!trip.mobile && (
            <button disabled={busy || !!chef} onClick={() => editYard(true)}>마당 꾸미기</button>
          )}
          {outings.map((place, index) => {
            const Icon = [Flower2, Picnic, Ship][index]
            return (
              <button
                key={place.name}
                disabled={busy}
                aria-pressed={destination === index}
                onClick={() =>
                  destination === index ? visit(index) : stroll(place.x + (role ? 0.5 : -0.5), place.z)
                }
              >
                <Icon />
                {destination === index ? place.action : place.name}
              </button>
            )
          })}
        </div>
      ) : interaction.menu ? (
        <div className="house-panel">{interaction.menu}</div>
      ) : (
        <div
          className="house-panel"
          data-shelf={compact ? (more ? 'open' : 'closed') : undefined}
          onClick={(e) => {
            if (more && e.target instanceof Element && e.target.closest('button:not(.shelf-toggle)')) {
              if (e.target.closest('.secondary-action,.home-dates')) moreButton.current?.focus()
              setMore(false)
            }
          }}
        >
          <div className="house-tools">
            {mode !== 'live' ? (
              <button onClick={() => changeMode('live')}>
                <ArrowLeft size={16} />
                생활로
              </button>
            ) : (
              <button disabled={!!interaction.here} onClick={() => changeMode('edit')}>
                <Palette size={17} />집 꾸미기
              </button>
            )}
            {mode === 'live' && interaction.trigger}
            {mode === 'live' ? (
              <button
                className="auto-home"
                aria-pressed={home.activities[role] === 'auto' && !home.steps?.[role]}
                disabled={busy || !!chef || quiet || running || !!interaction.here}
                onClick={() => send({ type: 'act', value: 'auto' }, '스스로 할 일을 골라요.')}
              >
                <Sparkles size={15} />
                {quiet || running ? '자율 행동 쉼' : '자율 생활'}
              </button>
            ) : mode === 'edit' || mode === 'shop' ? (
              <button onClick={() => changeMode('arrange')}>
                <Move size={15} />
                자유 배치
              </button>
            ) : (
              <strong>{mode === 'food' ? '오늘의 메뉴' : '자유 배치'}</strong>
            )}
          </div>
          <div className="house-note" role="status">
            {d.error ||
              (mode === 'shop'
                ? notice || '한 번 구매하면 보관하고 다시 놓을 수 있어요.'
                : mode === 'arrange'
                  ? issue ||
                    notice ||
                    (draft ? '바닥을 누르거나 드래그해 옮겨요.' : '가구를 고른 뒤 원하는 자리에 놓아 보세요.')
                  : mode === 'edit'
                    ? first
                      ? furniture[first.name] + ' ↔ 자리를 바꿀 가구를 골라 주세요.'
                      : notice || '가구 두 개를 차례로 눌러 자리를 바꿔요.'
                    : mode === 'food'
                      ? home.supperDay === day.replaceAll('-', '.')
                        ? '오늘의 식사 보상을 받았어요. ' +
                          profiles[role].nickname +
                          '의 취향은 ' +
                          tastes[profiles[role].species].food +
                          '!'
                        : pair?'오늘 첫 상차림 · 핑크별 10개, 둘이 요리하면 20개':'오늘 첫 상차림 · 별 조각 10개'
                      : notice || moods[feelings[role].mood].line)}
          </div>
          {mode === 'shop' ? (
            <>
              <div className="furniture-grid">
                {catalog.map((p) => {
                  const Icon = symbols[p.id],
                    mine = owned.includes(p.id)
                  return (
                    <button
                      key={p.id}
                      disabled={busy}
                      aria-pressed={wanted === p.id}
                      onClick={() => (mine ? arrange(p.id) : want(p.id))}
                    >
                      {pictures[p.id] ? (
                        <img width="55" height="55" src={pictures[p.id]} alt="" />
                      ) : (
                        <Icon size={23} />
                      )}
                      <span>
                        {p.name}
                        <small>{uses[p.id]}</small>
                        <small>
                          {mine ? (
                            '보유 · 배치하기'
                          ) : (
                            <>
                              <Star size={13} fill={pair?'#ff86a5':'#ffca48'} />
                              {p.price}
                            </>
                          )}
                        </small>
                      </span>
                    </button>
                  )
                })}
              </div>
              {wanted && (
                <button
                  className="furn-primary"
                  disabled={busy || shop.stars < product(wanted)!.price}
                  onClick={() => purchase(wanted)}
                >
                  {shop.stars < product(wanted)!.price
                    ? (pair?'핑크별 ':'별 조각 ') + (product(wanted)!.price - shop.stars) + '개 부족'
                    : itemName(wanted) + ' 구매 · ' + (pair?'핑크별 ':'별 조각 ') + product(wanted)!.price + '개'}
                </button>
              )}
            </>
          ) : mode === 'arrange' ? (
            draft ? (
              <div className="place-controls">
                <strong>
                  {itemName(draft.item)} · {draft.turn * 90}°
                </strong>
                <button onClick={() => setDraft({ ...draft, turn: (draft.turn + 1) % 4 })}>
                  <RotateCw size={16} />
                  90° 회전
                </button>
                <div className="nudges">
                  {(
                    [
                      [-1, 0, '←'],
                      [0, -1, '↑'],
                      [0, 1, '↓'],
                      [1, 0, '→'],
                    ] as const
                  ).map(([x, z, label]) => (
                    <button
                      key={label}
                      aria-label={label + ' 미세 이동'}
                      onClick={() => move(draft.x + x * 0.15, draft.z + z * 0.15)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => {
                    setDraft(null)
                    say('')
                  }}
                >
                  취소
                </button>
                <button
                  className="furn-primary"
                  disabled={busy || !!issue}
                  onClick={() => send({ type: 'place', spot: draft, revision }, '배치를 저장했어요.')}
                >
                  배치 저장
                </button>
                {product(draft.item) && list.some((p) => p.item === draft.item) && (
                  <button
                    onClick={() => send({ type: 'remove', spot: draft, revision }, '보관함에 넣었어요.')}
                  >
                    <Package size={15} />
                    보관하기
                  </button>
                )}
              </div>
            ) : (
              <div className="furniture-grid">
                {[...pieces, ...owned].map((id) => {
                  const Icon = { ...icons, ...symbols }[id]
                  const pos = list.find((p) => p.item === id)
                  return (
                    <button key={id} onClick={() => arrange(id)}>
                      <Icon size={20} />
                      <span>
                        {itemName(id)}
                        <small>{pos ? rooms[pos.room] : '보관 중'}</small>
                      </span>
                    </button>
                  )
                })}
              </div>
            )
          ) : mode === 'food' ? (
            <div className="home-food">
              {dishes.map((id) => (
                <button
                  key={id}
                  disabled={busy}
                  onClick={() => send({ type: 'cook', recipe: id }, '요리를 시작했어요!')}
                >
                  <img src={dishImage(id)} alt="" />
                  {recipeById(id)!.name}
                </button>
              ))}
            </div>
          ) : (
            <>
              {mode === 'live' && placed.length > 0 && (
                <>
                  <div className="activity-tabs">
                    <button aria-pressed={!extras} onClick={() => showExtras(false)}>
                      일상
                    </button>
                    <button aria-pressed={extras} onClick={() => showExtras(true)}>
                      내 가구 · {placed.length}
                    </button>
                  </div>
                  {extras && active && product(active) && (
                    <div className="home-hobby">
                      <div>
                        <b>{doing[active]}</b>
                        <small>
                          {!ready
                            ? currentRoom(active) !== room
                              ? rooms[currentRoom(active)] + '에 있어요'
                              : '걸어가는 중…'
                            : active === 'aquarium'
                              ? home.tank?.length ? home.tank.length + "마리 · 밥 "+meals+"회" : 1 +
                                Math.min(2, Math.floor(meals / 3)) +
                                '마리 · 밥 ' +
                                meals +
                                '회' +
                                (meals < 6
                                  ? ' · ' + (3 - (meals % 3)) + '회 더 주면 새 친구!'
                                  : ' · 모두 자랐어요')
                              : active === 'mirror'
                                ? both
                                  ? '함께 찍어 달력에 남겨요'
                                  : '둘 다 거울 사진을 선택해 주세요'
                                : active === 'speaker'
                                  ? '별빛 왈츠 · 내 기기에서 듣기'
                                  : moods[feelings[role].mood].line}
                        </small>
                      </div>
                      {currentRoom(active) !== room ? (
                        <button onClick={() => enter(currentRoom(active))}>따라가기</button>
                      ) : active === 'speaker' ? (
                        <button
                          disabled={!ready}
                          aria-pressed={playing}
                          onClick={() => {
                            if (playing) silence()
                            else {
                              stop.current = playRadio()
                              play(true)
                            }
                          }}
                        >
                          {playing ? <VolumeX size={16} /> : <Volume2 size={16} />}
                          {playing ? '끄기' : '듣기'}
                        </button>
                      ) : active === 'mirror' ? (
                        <button disabled={busy || !both || arrivals !== 'mirror|mirror'} onClick={snap}>
                          <Camera size={16} />
                          사진 찍기
                        </button>
                      ) : active === 'aquarium' ? (
                        <><Tank home={home} busy={busy} ready={ready && !viewing && home.activities[role]==='aquarium'} send={send} error={d.error}/>
                        <button
                          disabled={
                            busy || !ready || fedToday(home,day,role,!!pair) || home.activities[role] !== 'aquarium'
                          }
                          onClick={() => send({ type: 'feed' }, '물고기가 맛있게 먹었어요!')}
                        >
                          {fedToday(home,day,role,!!pair) ? '오늘 완료' : '먹이 주기'}
                        </button></>
                      ) : null}
                    </div>
                  )}
                </>
              )}
              <div className="house-actions" inert={!!interaction.here}>
                {mode === 'live' && extras && placed.length
                  ? placed.map((id) => {
                      const Icon = symbols[id]
                      return (
                        <button
                          key={id}
                          aria-pressed={home.activities[role] === id}
                          disabled={busy || !!chef}
                          onClick={() => useItem(id)}
                        >
                          <Icon size={21} />
                          {uses[id]}
                        </button>
                      )
                    })
                  : (mode === 'edit' ? home.layout : pieces).map((name) => {
                      const Icon = icons[name]
                      return (
                        <button
                          key={name}
                          className={
                            name === 'stove' || name === 'windowSeat' ? 'quick-action' : 'secondary-action'
                          }
                          disabled={busy || (mode === 'live' && !!chef)}
                          aria-pressed={
                            mode === 'edit' ? first?.name === name : home.activities[role] === name
                          }
                          onClick={() => choose(name)}
                        >
                          <Icon size={20} />
                          {mode === 'edit' ? furniture[name] : acts[name]}
                        </button>
                      )
                    })}
              </div>
            </>
          )}
          {mode === 'edit' && (
            <button className="m-secondary" onClick={openDisplay}>
              <HouseHeart />
              사진 액자 · 기념품 선반
            </button>
          )}
          {mode === 'edit' && (
            <div className="home-colors">
              {(Object.keys(themes) as Theme[]).map((key) => (
                <button
                  disabled={busy}
                  aria-pressed={key === home.theme}
                  key={key}
                  onClick={() => send({ type: 'theme', value: key }, '벽지와 패브릭을 바꿨어요.')}
                >
                  <i data-color={key}>{home.theme === key && <Check size={14} />}</i>
                  {themes[key]}
                </button>
              ))}
            </div>
          )}
          {mode === 'live' && (!extras || !placed.length) && (
            <div className="home-dates">
              {(['tv', 'rain'] as const).map((value) => {
                const active = home.activities[role] === value
                const join = pair && home.activities[1 - role] === value && !active
                const Icon = value === 'tv' ? Tv : CloudRain
                return (
                  <button
                    key={value}
                    aria-pressed={active}
                    disabled={busy || !!chef || (!pair && !!cook)}
                    onClick={() =>
                      send(
                        { type: 'leisure', value },
                        pair && !join && !active
                          ? '짝꿍도 같은 활동을 누르면 함께할 수 있어요.'
                          : '둘만의 시간을 보내고 있어요.',
                      )
                    }
                  >
                    <Icon size={19} />
                    {join ? '함께 ' : ''}
                    {value === 'tv' ? 'TV 보기' : '비 구경'}
                  </button>
                )
              })}
              {(!pair || pair.partnerHome) && leisure.length === 2 && leisure[0] === leisure[1] && (
                <small>둘이 함께 · 오늘의 첫 순간이 달력에 남아요</small>
              )}
            </div>
          )}
          {compact && (
            <button
              ref={moreButton}
              className="shelf-toggle"
              aria-expanded={more}
              onClick={() => setMore(!more)}
            >
              {more ? <ChevronDown /> : <LayoutGrid />}
              {more ? '접기' : '더보기'}
            </button>
          )}
          {recipe && mode === 'live' && (
            <div className="house-meal">
              <img src={dishImage(recipe)} alt="" />
              <div>
                {recipeById(recipe)?.name}
                <small>
                  {cook
                    ? (cook.joined ? '함께 요리 중' : '요리 중') + (left ? ' · ' + left + '초' : ' · 완성!')
                    : '식탁에 차렸어요 · 일기 저장 완료'}
                </small>
                {cook && (
                  <progress
                    aria-label="요리 진행률"
                    max={cook.end - cook.start}
                    value={Math.max(0, stamp - cook.start)}
                  />
                )}
              </div>
              {cook &&
                (left === 0 ? (
                  <button
                    disabled={busy}
                    onClick={() =>
                      send({ type: 'serve', start: cook.start }, '오늘의 요리를 달력에 남겼어요.')
                    }
                  >
                    상 차리기
                  </button>
                ) : !chef ? (
                  <button
                    disabled={busy}
                    onClick={() => send({ type: 'join', start: cook.start }, '함께하면 더 빨리 완성돼요!')}
                  >
                    함께 요리
                  </button>
                ) : !pair && !cook.joined ? (
                  <button
                    disabled={busy}
                    onClick={() =>
                      send(
                        { type: 'join', start: cook.start },
                        '둘이 함께 요리하고 있어요!',
                        (1 - role) as Role,
                      )
                    }
                  >
                    <Shuffle size={15} />
                    함께 요리
                  </button>
                ) : null)}
            </div>
          )}
        </div>
      )}
      </>}
    </div>
  )
}
