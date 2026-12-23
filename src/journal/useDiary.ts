import { useEffect, useRef, useState, useMemo } from 'react'
import { collectionOf, mergeCollection, type Collection } from '../accountProgress'
import { readMuseum } from '../travel/insects'
import type { ProgressSync } from '../useAccountProgress'
import { dateKey, type Game, wallet } from '../game'
import { validBed } from '../garden/garden'
import { aquaticCollection } from '../travel/wildlife'
import { changeLife, type LifeChange } from '../garden/gardenLife'
import {
  readDiary,
  updateBasket,
  tendGarden,
  gardenMemory,
  stems,
  type PersonalDiary,
  type GardenCommand,
} from '../garden/flowers'
import { validEntry, type Entry, type Pair, type RequestData, type Profiles, type Role } from '../pair'
import { changeHome, readHome, type HomeChange } from '../home/home'
import { viewer, deviceKey, legacyKey } from '../account'
import { draftFor, draftKey } from './Notebook'
import { SaveRejected, SessionChanged, useReliableSave } from '../SaveRecovery'

import { edition } from '../content'
import { usePrivateDiary } from './usePrivateDiary'
import { applyLayout, snapshotLayout, type Layouts, type Part, type Yard } from '../home/personalLayout'
import {
  partitionYardPropsForTier,
  sanitizeIslandTier,
  type IslandTier,
  type YardInventoryItem,
} from '../home/yard'
import type { YardPropItemId } from '../shop/yardCatalog'
import type { YardActionOutcome } from '../shop/pendingYard'
async function callSpace(input: Record<string, unknown>) {
  if (!viewer) throw new SaveRejected('로그인 후 이용할 수 있어요.')
  const response = await fetch('/api/space', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, userId: viewer.id }),
    signal: AbortSignal.timeout(10000),
  })
  if (response.status === 401) {
    location.reload()
    throw new SessionChanged('로그인 상태를 다시 확인해 주세요.')
  }
  const data = await response.json()
  if (!response.ok) {
    const message = data.error || '공간 정보를 처리하지 못했어요.'
    if (response.status < 500) throw new SaveRejected(message)
    throw Error(message)
  }
  return data
}
async function call(input: RequestData, token?: string, revision?: number) {
  const response = await fetch('/api/pair', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...input,
      contentVersion: edition.version,
      token: viewer ? undefined : token,
      userId: viewer?.id,
      room: viewer?.room,
      revision,
    }),
    signal: AbortSignal.timeout(6500),
  })
  if (response.status === 401) {
    location.reload()
    throw new SessionChanged('로그인 상태를 다시 확인해 주세요.')
  }
  const data = await response.json()
  if (!response.ok) {
    const message = data.error || '연결할 수 없어요.'
    if (response.status < 500) throw new SaveRejected(message)
    throw Error(message)
  }
  return data
}
function read(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function useDiary(game: Game, onJournal: () => void, onReward: (stars: number, change:import('../starWallet').HomeActivity) => void, onPhotos: (photos: Game['photos']) => void) {
  const memberKey = deviceKey(legacyKey),
    journalKey = deviceKey('our-trip-notes')
  const account = useRef(game)
  account.current = game
  const [token, setToken] = useState(() => (viewer ? (viewer.linked ? 'session' : null) : read(memberKey)))
  const [syncFailed, setSyncFailed] = useState(false)
  const [lastRead, markRead] = useState(0)
  const readKey = deviceKey('trip-chat-read-v1-' + (viewer?.room ?? 'local'))
  useEffect(() => {
    setSyncFailed(false)
    try {
      markRead(Number(localStorage.getItem(readKey)) || 0)
    } catch {
      markRead(0)
    }
  }, [readKey, token])
  useEffect(() => {
    if (!lastRead) return
    try {
      localStorage.setItem(readKey, String(lastRead))
    } catch {}
  }, [lastRead, readKey])
  const [status, setStatus] = useState('로그인됨')
  const realtime = useRef(false)
  const positionVersion = useRef(0)
  const [book, setBook] = useState(() => {
    try {
      return readDiary(read(journalKey))
    } catch {
      return readDiary(null)
    }
  })
  const [pair, setPair] = useState<Pair | null>(null)
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({})
  const last = useRef<Pair | null>(null)
  const personalYardVersion = useRef(0)
  const personalYardSynced = useRef(false)
  const reliable = useReliableSave()
  const privateDiary = usePrivateDiary()
  const personal = useMemo(() => [...privateDiary.entries, ...book.entries], [privateDiary.entries, book.entries])
  const [error, setError] = useState('')
  const [shared, share] = useState(Boolean(token))
  const [observation,setObservation]=useState<string>()
  const [beacon,setBeacon]=useState<RequestData['beacon']>(null)
  const [tripStop,setTripStop]=useState<number>()
  const [walking, walk] = useState(false)
  const [atHome, enterHome] = useState<'personal' | 'shared' | null>(null)
  const [visiting, visit] = useState<'personal' | 'shared' | null>(null)
  function applyServerPersonalYard(
    saved: { yard?: { version: number; value: Yard } | null; islandTier?: IslandTier },
    force = false,
  ) {
    personalYardSynced.current = true
    if (saved.yard && typeof saved.yard.version === 'number') {
      personalYardVersion.current = saved.yard.version
    }
    const serverTier = saved.islandTier !== undefined ? sanitizeIslandTier(saved.islandTier) : 1
    const serverYard = saved.yard?.value
    const hasServerAssets =
      serverTier > 1 ||
      (serverYard?.yardProps?.length ?? 0) > 0 ||
      (serverYard?.yardInventory?.length ?? 0) > 0
    if (!force && !hasServerAssets) return
    changeBook((current) => {
      const home = readHome(current.house)
      const hasLocalStarter = current.house?.yard !== undefined || current.house?.yardSpots !== undefined
      const nextMask = hasLocalStarter ? (home.yard ?? 3) : (serverYard?.yard ?? home.yard ?? 3)
      const nextSpots = hasLocalStarter ? home.yardSpots : (serverYard?.yardSpots ?? home.yardSpots)
      let nextProps = serverYard?.yardProps ?? home.yardProps
      let nextInv = serverYard?.yardInventory ?? home.yardInventory
      if (nextProps !== undefined) {
        const { active, stowed } = partitionYardPropsForTier(nextProps, serverTier, nextSpots, nextMask)
        const activeIds = new Set(active.map((p) => p.id))
        const mergedInv: YardInventoryItem[] = []
        const seen = new Set<string>()
        for (const item of [...(nextInv ?? []), ...stowed]) {
          if (!item || activeIds.has(item.id) || seen.has(item.id)) continue
          seen.add(item.id)
          mergedInv.push(item)
        }
        nextProps = active
        nextInv = mergedInv
      }
      const nextHouse = {
        ...home,
        islandTier: serverTier,
        ...(hasLocalStarter ? {} : { ...(serverYard?.yard !== undefined ? { yard: nextMask } : {}), ...(nextSpots ? { yardSpots: nextSpots } : {}) }),
        ...(nextProps !== undefined ? { yardProps: nextProps } : {}),
        ...(nextInv !== undefined ? { yardInventory: nextInv } : {}),
      }
      const changed =
        home.islandTier !== nextHouse.islandTier ||
        home.yard !== nextHouse.yard ||
        JSON.stringify(home.yardSpots) !== JSON.stringify(nextHouse.yardSpots) ||
        JSON.stringify(home.yardProps) !== JSON.stringify(nextHouse.yardProps) ||
        JSON.stringify(home.yardInventory) !== JSON.stringify(nextHouse.yardInventory)
      if (!changed) return current
      return {
        ...current,
        house: { ...nextHouse, yardRevision: (home.yardRevision ?? 0) + 1 },
      }
    })
  }
  async function syncPersonalYard(force = false) {
    if (!viewer) return false
    try {
      const saved = (await callSpace({ action: 'readLayouts' })) as Layouts
      applyServerPersonalYard(saved, force)
      return true
    } catch {
      return false
    }
  }
  useEffect(() => {
    if (!viewer) return
    void syncPersonalYard(false)
  }, [])
  async function buyPersonalYardProp(item: YardPropItemId, requestId: string): Promise<YardActionOutcome> {
    try {
      const res = (await callSpace({ action: 'buyYardProp', item, requestId })) as {
        item: YardInventoryItem
        yard: { version: number; value: Yard } | null
        islandTier: IslandTier
        stars: number
      }
      applyServerPersonalYard({ yard: res.yard, islandTier: res.islandTier }, true)
      setError('')
      return { status: 'ok' }
    } catch (e) {
      const msg =
        e instanceof Error && /[가-힣]/.test(e.message)
          ? e.message
          : '서버 응답을 확인하지 못했어요. 같은 요청으로 결과를 다시 확인해 주세요.'
      setError(msg)
      if (e instanceof SaveRejected) return { status: 'rejected', error: msg }
      return { status: 'uncertain', error: msg }
    }
  }
  async function expandPersonalIsland(targetTier: 2 | 3, requestId: string): Promise<YardActionOutcome> {
    try {
      const res = (await callSpace({ action: 'expandIsland', targetTier, requestId })) as {
        islandTier: IslandTier
        stars: number
      }
      applyServerPersonalYard({ islandTier: res.islandTier }, true)
      setError('')
      return { status: 'ok' }
    } catch (e) {
      if (e instanceof SaveRejected) void syncPersonalYard(false)
      const msg =
        e instanceof Error && /[가-힣]/.test(e.message)
          ? e.message
          : '서버 응답을 확인하지 못했어요. 같은 요청으로 결과를 다시 확인해 주세요.'
      setError(msg)
      if (e instanceof SaveRejected) return { status: 'rejected', error: msg }
      return { status: 'uncertain', error: msg }
    }
  }
  async function runSharedYardAction(input: RequestData): Promise<YardActionOutcome> {
    if (!token) return { status: 'rejected', error: '커플 연결을 확인해 주세요.' }
    try {
      const data = await call(input, token, last.current?.revision)
      if (!last.current || data.version > last.current.version) {
        const next = {
          ...data,
          entries:
            (data.entries as Entry[] | undefined)?.filter((e) => e.visibility !== 'private') ??
            last.current?.entries ??
            [],
        }
        last.current = next
        setPair((prev) =>
          prev && positionVersion.current > next.version && prev.stage === next.stage
            ? { ...next, positions: prev.positions, gardenPositions: prev.gardenPositions }
            : next,
        )
      }
      setError('')
      return { status: 'ok' }
    } catch (e) {
      const msg =
        e instanceof Error && /[가-힣]/.test(e.message)
          ? e.message
          : '서버 응답을 확인하지 못했어요. 같은 요청으로 결과를 다시 확인해 주세요.'
      setError(msg)
      if (e instanceof SaveRejected) return { status: 'rejected', error: msg }
      return { status: 'uncertain', error: msg }
    }
  }
  function changeBook(change: (current: PersonalDiary) => PersonalDiary | string | null) {
    try {
      const current = readDiary(localStorage.getItem(journalKey))
      const next = change(current)
      if (typeof next === 'string') {
        setBook(current)
        setError(next)
        return false
      }
      if (!next) {
        setError('꽃바구니에 재료가 부족해요.')
        return false
      }
      localStorage.setItem(journalKey, JSON.stringify(next))
      setBook(next)
      setError('')
      return true
    } catch {
      setError('브라우저 저장 공간과 다이어리 데이터를 확인해 주세요.')
      return false
    }
  }
  function flowers(action: 'pick' | 'craft' | Entry) {
    return changeBook((current) => updateBasket(current, action))
  }
  function gardenAction(input: GardenCommand, role: Role, profiles: Profiles, bed = 0) {
    return changeBook((current) => {
      if (!validBed(bed)) return '화단을 다시 확인해 주세요.'
      const now = Date.now()
      let garden
      try {
        garden = tendGarden(current.beds[bed], input, role, now, current.life.unlocked)
      } catch (error) {
        return error instanceof Error ? error.message : '정원을 다시 확인해 주세요.'
      }
      const previous = current.beds[bed]
      const beds = current.beds.slice()
      beds[bed] = garden
      const next = { ...current, beds, garden: beds[0] }
      if (garden || !previous) return next
      return {
        ...next,
        basket: { ...current.basket, flowers: current.basket.flowers + stems },
        entries: [gardenMemory(profiles, previous, role, dateKey(now)), ...current.entries],
      }
    })
  }
  function tendLife(change: LifeChange, role: Role, profiles: Profiles) {
    return changeBook((current) => {
      try {
        const { life, entry } = changeLife(
          current.life,
          current.beds,
          change,
          role,
          profiles,
          Date.now(),
          account.current.gardenItems,
          change.type==="donate"?aquaticCollection(readHome(current.house)):[],
        )
        return { ...current, life, entries: entry ? [entry, ...current.entries] : current.entries }
      } catch (e) {
        return e instanceof Error ? e.message : '정원을 다시 확인해 주세요.'
      }
    })
  }
  async function command(input: RequestData, secret = token) {
    try {
      if (input.action === 'join' || input.action === 'create') {
        const res = await call(input)
        const next = viewer ? 'session' : res.token
        if (viewer) {
          viewer.room = res.room
          viewer.linked = true
        }
        if (!viewer) localStorage.setItem(memberKey, next)
        setToken(next)
        share(true)
        return await command({ action: 'sync' }, next)
      }
      if (!secret) return false
      const data = await reliable.send(input, request => call(
        request.action === 'sync' && !viewer ? { ...request, wallet: wallet(account.current) } : request,
        secret,
        last.current?.revision,
      ))
      // A recovery after refresh has no original editor callback to clear its draft.
      if (input.requestId && input.action === 'write' && !input.id && input.entry) {
        const entry = input.entry
        const key = draftKey(entry.day, true)
        const draft = draftFor(key)
        if (draft.kind === entry.kind && draft.text.trim() === entry.text &&
          (entry.kind !== '약속' || draft.time === entry.time) &&
          (entry.kind !== '일기' || draft.mood === (entry.mood ?? null))) {
          try { sessionStorage.removeItem(key) } catch {}
        }
        if (entry.kind === '일기') onJournal()
      }
      if (!last.current || data.version > last.current.version) {
        const next = { ...data, entries: (data.entries as Entry[] | undefined)?.filter(e => e.visibility !== 'private') ?? last.current?.entries ?? [] }
        if (
          next.spaces &&
          JSON.stringify(next.spaces.bottle) !== JSON.stringify(last.current?.spaces?.bottle)
        ) {
          try {
            localStorage.setItem(deviceKey('trip-bottle-v1'), JSON.stringify(next.spaces.bottle))
          } catch {}
        }
        last.current = next
        setPair((prev) =>
          prev && positionVersion.current > next.version && prev.stage === next.stage
            ? { ...next, positions: prev.positions, gardenPositions: prev.gardenPositions }
            : next,
        )
      }
      if (input.action === 'sync') setSyncFailed(false)
      if (viewer && input.action === 'sync')
        setStatus(realtime.current ? '실시간 연결됨' : '주기적 동기화 중')
      if (input.action !== 'sync') setError('')
      else setError((prev) => (prev.startsWith('서버') ? '' : prev))
      return true
    } catch (e) {
      if (input.action === 'write' && input.id && e instanceof SaveRejected) {
        await command({action:'sync'},secret)
      }
      if (input.action === 'sync') setSyncFailed(true)
      if (viewer && input.action === 'sync') setStatus('다시 연결하는 중…')
      setError(
        e instanceof Error && /[가-힣]/.test(e.message)
          ? e.message
          : '서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.',
      )
      return false
    }
  }
  const museumPoint = useRef<import('../pair').Point | undefined>(undefined)
  const presence = useMemo(() => ({
    beacon:beacon?.deck&&observation?{...beacon,event:observation}:beacon,tripStop,walking: !beacon && walking && !visiting && !atHome,
    gardening: visiting === 'shared',
    atHome: atHome === 'shared',
  }), [walking, visiting, atHome,beacon,tripStop,observation])
  const currentSpace = useRef(presence)
  const wake = useRef<(() => void) | null>(null)
  useEffect(() => {
    currentSpace.current = presence
    wake.current?.()
  }, [presence])
  useEffect(() => {
    if (!token) return
    let stopped = false,
      timer = 0,
      retry = 0,
      delay = 800
    let socket: WebSocket | undefined
    let pending = false, again = false
    const refresh = async () => {
      if (stopped) return
      clearTimeout(timer)
      if (pending) { again = true; return }
      pending = true
      const space = currentSpace.current
      const hall = space.gardening ? museumPoint.current : undefined
      await command({ action: 'sync', ...space, gardening: space.gardening && !hall, museumPoint: hall }, token)
      pending = false
      if (stopped) return
      // Stay below the 6.5 s presence expiry even with a slow response.
      const sharedSpace = space.walking || space.gardening || space.atHome
      const interval = document.hidden ? 3000 : hall ? 250 : space.beacon ? 300 : realtime.current
        ? (sharedSpace ? 1200 : 4000) : (sharedSpace ? 300 : 1600)
      timer = window.setTimeout(refresh, again ? 0 : interval)
      again = false
    }
    wake.current = refresh
    function connect() {
      if (!viewer || stopped || !window.WebSocket) return
      const ws = new WebSocket(
        (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/live',
      )
      socket = ws
      ws.onmessage = (event) => {
        if (stopped || ws !== socket) return
        const note = JSON.parse(event.data)
        if (note.type === 'ready') {
          if (note.user !== viewer?.id) {
            location.reload()
            return
          }
          delay = 800
          realtime.current = true
          setStatus('실시간 연결됨')
          refresh()
        } else if (note.type === 'position') {
          if (note.version <= positionVersion.current || note.version <= (last.current?.version ?? 0)) return
          positionVersion.current = note.version
          setPair((p) =>
            p && p.stage === note.stage
              ? { ...p, positions: note.positions, gardenPositions: note.gardenPositions }
              : p,
          )
        } else refresh()
      }
      ws.onclose = () => {
        if (stopped || ws !== socket) return
        realtime.current = false
        void refresh()
        setStatus('다시 연결하는 중…')
        retry = window.setTimeout(connect, delay)
        delay = Math.min(15000, delay * 2)
      }
    }
    const resume = () => {
      if (document.hidden) return
      refresh()
      if (socket?.readyState === WebSocket.CLOSED) {
        clearTimeout(retry)
        connect()
      }
    }
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('online', resume)
    connect()
    void refresh()
    return () => {
      wake.current = null
      stopped = true
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('online', resume)
      realtime.current = false
      clearTimeout(retry)
      socket?.close()
      clearTimeout(timer)
    }
  }, [token])
  async function save(entry: Entry, remove = false, room = shared) {
    if (!room && viewer && (!entry.id || entry.visibility === 'private')) {
      const action = remove ? 'deletePrivate' : entry.id ? 'updatePrivate' : 'createPrivate'
      const ok = await privateDiary.send({ action, entry })
      if (ok && action === 'createPrivate' && entry.kind === '일기') onJournal()
      return ok
    }
    const sharedCaption =
      viewer && room && entry.kind === '사진' && entry.id && entry.image === '/api/photo/' + entry.id
    if (!remove && !sharedCaption && !validEntry(entry)) {
      setError('날짜와 내용을 확인해 주세요.')
      return false
    }
    const journal = !remove && !entry.id && entry.kind === '일기'
    if (room) {
      const ok = await command({ action: remove ? 'delete' : 'write', entry, id: entry.id || undefined })
      if (ok && journal) onJournal()
      return ok
    }
    const ok = changeBook((current) => ({
      ...current,
      entries: remove
        ? current.entries.filter((e) => e.id !== entry.id)
        : entry.id
          ? current.entries.map((e) => (e.id === entry.id ? entry : e))
          : [{ ...entry, id: crypto.randomUUID() }, ...current.entries],
    }))
    if (ok && journal) onJournal()
    return ok
  }
  return {
    pair,
    status,
    syncFailed,
    lastRead,
    markRead,
    answerDrafts,
    setAnswerDrafts,
    token,
    shared,
    share,
    museumPoint,
    onIsland:!!beacon,setBeacon,setObservation,setTripStop,walking,
    walk,
    command,
    recovery: privateDiary.recovery ?? reliable.recovery(command),
    privateDiary,
    async copyToRoom(entry: Entry) {
      if (entry.visibility !== 'private' || !entry.image) return command({action:'copyEntry', entry})
      try {
        if (entry.image !== '/api/photo/' + entry.id) throw Error()
        const response = await fetch(entry.image, { signal: AbortSignal.timeout(10000) })
        if (!response.ok) throw Error()
        const bytes = new Uint8Array(await response.arrayBuffer())
        let raw = ''
        for (const b of bytes) raw += String.fromCharCode(b)
        return command({action:'copyEntry', entry:{...entry, image:'data:image/webp;base64,' + btoa(raw)}})
      } catch {
        setError('계정 사진을 불러오지 못했어요. 다시 확인해 주세요.')
        return false
      }
    },
    keepGift(entry: Entry, sharedGift: boolean) {
      if (sharedGift) return command({ action: 'anniversary' })
      return changeBook((current) =>
        current.entries.some((e) => e.id === entry.id)
          ? current
          : { ...current, entries: [entry, ...current.entries] },
      )
    },
    save,
    personal,
    refreshPersonal(photos: Game['photos']) {
      setBook(readDiary(localStorage.getItem(journalKey)))
      onPhotos(photos)
    },
    atHome,
    enterHome,
    house: readHome(book.house),
    restoreCollection(saved:Collection) {
      return changeBook(current => {
        const house=readHome(current.house)
        const {life}=current
        const {marks,rare,seen,unlocked}=mergeCollection(collectionOf(house,life),saved)
        return {...current,house:{...house,marks,rare},
          life:{...life,unlocked,museum:{...readMuseum(life.museum),seen}}}
      })
    },
    restoreLayout(part: Part, saved: Layouts) {
      if (!viewer) return false
      const ok = changeBook(current => {
        const home = readHome(current.house)
        try {
          if (JSON.stringify(snapshotLayout(home,part)) !== JSON.stringify(snapshotLayout(readHome(book.house),part)))
            return '다른 탭에서 배치가 바뀌었어요. 기기 배치를 다시 확인해 주세요.'
          return {...current, house:applyLayout(home,part,saved,account.current.furniture)}
        } catch (error) {
          return (error as Error).message
        }
      })
      if (ok && part === 'yard' && saved.yard) {
        personalYardVersion.current = saved.yard.version
        personalYardSynced.current = true
      }
      return ok
    },
    syncPersonalYard,
    buyPersonalYardProp,
    expandPersonalIsland,
    runSharedYardAction,
    async household(change: HomeChange, role: Role) {
      if (atHome === 'shared' && change.type !== 'collect' && change.type !== 'cast' && change.type !== 'angle')
        return command({ action: 'house', houseChange: change })
      if (viewer && atHome !== 'shared' && change.type === 'yardProp') {
        if (!personalYardSynced.current) await syncPersonalYard(false)
        let nextHome
        try {
          const current = readDiary(localStorage.getItem(journalKey))
          nextHome = changeHome(
            readHome(current.house),
            change,
            role,
            Date.now(),
            account.current.furniture,
            false,
            true,
          ).home
        } catch (e) {
          setError(e instanceof Error ? e.message : '마당 배치를 확인해 주세요.')
          return false
        }
        try {
          const saved = (await callSpace({
            action: 'saveLayout',
            part: 'yard',
            version: personalYardVersion.current,
            value: snapshotLayout(nextHome, 'yard'),
          })) as { version: number; value: Yard }
          personalYardVersion.current = saved.version
          personalYardSynced.current = true
          return changeBook((current) => ({ ...current, house: nextHome }))
        } catch (e) {
          if (e instanceof SaveRejected) void syncPersonalYard(true)
          setError(
            e instanceof Error && /[가-힣]/.test(e.message)
              ? e.message
              : '마당 배치를 계정에 저장하지 못했어요. 잠시 후 다시 시도해 주세요.',
          )
          return false
        }
      }
      let earned = 0
      const ok = changeBook((current) => {
        try {
          const { home, entry, stars } = changeHome(
            readHome(current.house),
            change,
            role,
            Date.now(),
            account.current.furniture,
            false,true,
            change.type==='display'?{
              photoAllowed:id=>current.entries.some(e=>e.id===id&&e.kind==='사진'&&!!e.image)||
                account.current.photos.some(p=>'snap'+p.id===id)||
                !!pair?.entries.some(e=>e.id===id&&e.kind==='사진'&&!!e.image&&e.visibility==='shared'),
              bottle:!!pair?.spaces?.bottle.every(v=>v!==null)
            }:undefined,
          )
          earned = stars ?? 0
          return {
            ...current,
            house: home,
            entries: entry ? [{ ...entry, id: crypto.randomUUID() }, ...current.entries] : current.entries,
          }
        } catch (e) {
          return (e as Error).message
        }
      })
      if (ok && (change.type==='collect'||change.type==='cast'||change.type==='angle'||
        change.type==='cook'||change.type==='serve')) onReward(earned,change)
      return ok
    },
    basket: book.basket,
    garden: book.garden,
    beds: book.beds,
    life: book.life,
    tendLife,
    visiting,
    visit,
    gardenAction,
    flowers,
    error,
    setError,
  }
}
export type DiaryState = ReturnType<typeof useDiary> & {progress?:ProgressSync;bank?:import('../useStarWallet').StarControl}
