import { useEffect, useLayoutEffect, useRef, useState, useMemo } from 'react'
import {
  LockKeyhole,
  BookHeart,
  CornerDownLeft,
  House,
  ChevronLeft,
  ChevronRight,
  Copy,
  CalendarDays,
  Flower2, MoonStar, Shell, Mail,
  PenLine,
  Sprout,
  Heart,
  Users,
  Camera,
  Trash2,
  Pencil,
  Check,
} from 'lucide-react'
import { dateKey, destinations, type Game, wallet } from './game'
import { artwork } from './paper'
import { validBed } from './garden'
import { aquaticCollection } from './wildlife'
import { changeLife, type LifeChange } from './gardenLife'
import {
  readDiary,
  updateBasket,
  tendGarden,
  gardenMemory,
  stems,
  type PersonalDiary,
  type GardenCommand,
} from './flowers'
import {
  animals,
  defaultProfile,
  type Species,
  species,
  temperaments,
  validProfile,
  validEntry,
  type Entry,
  type Pair,
  type RequestData,
  type Profiles,
  type Role,
  type Profile,
} from './pair'
import { greetings } from './day'
import { Reply } from './Companion'
import { DayLink } from './SharedDay'
import { isDailyRecord } from './daily'
import { MoodPicker, PartnerReply } from './Reflection'
import { isHeart, type HeartMood } from './reflections'
import { changeHome, readHome, type HomeChange } from './home'

import { viewer, deviceKey, legacyKey, loginRequired } from './account'
import { PersonalBackup } from './PersonalBackup.tsx'
import { Meadow, MoodFace, draftFor, draftKey } from './Notebook'
import { AccountPanel, LeaveRoom } from './AccountPanel'
import { SaveRejected, useReliableSave } from './SaveRecovery'
async function call(input: RequestData, token?: string, revision?: number) {
  const response = await fetch('/api/pair', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...input,
      token: viewer ? undefined : token,
      userId: viewer?.id,
      room: viewer?.room,
      revision,
    }),
    signal: AbortSignal.timeout(6500),
  })
  const data = await response.json()
  if (response.status === 401) location.reload()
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
export function useSnapshots(game: Game) {
  return useMemo(
    () =>
      game.photos.map((s): Entry => ({
        id: 'snap' + s.id,
        kind: '사진',
        day: s.day,
        text: destinations[s.stage] + ' · ' + s.reason,
        author: 0,
        time: '',
        image: s.image,
      })),
    [game.photos],
  )
}
export function useDiary(game: Game, onJournal: () => void, onReward: (stars: number) => void, onPhotos: (photos: Game['photos']) => void) {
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
  const reliable = useReliableSave()
  const [error, setError] = useState('')
  const [shared, share] = useState(Boolean(token))
  const [observation,setObservation]=useState<string>()
  const [beacon,setBeacon]=useState<RequestData['beacon']>(null)
  const [tripStop,setTripStop]=useState<number>()
  const [walking, walk] = useState(false)
  const [atHome, enterHome] = useState<'personal' | 'shared' | null>(null)
  const [visiting, visit] = useState<'personal' | 'shared' | null>(null)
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
        request.action === 'sync' ? { ...request, wallet: wallet(account.current) } : request,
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
        const next = { ...data, entries: data.entries ?? last.current?.entries ?? [] }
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
  const museumPoint = useRef<import('./pair').Point | undefined>(undefined)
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
    recovery: reliable.recovery(command),
    keepGift(entry: Entry, sharedGift: boolean) {
      if (sharedGift) return command({ action: 'anniversary' })
      return changeBook((current) =>
        current.entries.some((e) => e.id === entry.id)
          ? current
          : { ...current, entries: [entry, ...current.entries] },
      )
    },
    save,
    personal: book.entries,
    refreshPersonal(photos: Game['photos']) {
      setBook(readDiary(localStorage.getItem(journalKey)))
      onPhotos(photos)
    },
    atHome,
    enterHome,
    house: readHome(book.house),
    async household(change: HomeChange, role: Role) {
      if (atHome === 'shared' && change.type !== 'collect' && change.type !== 'cast' && change.type !== 'angle')
        return command({ action: 'house', houseChange: change })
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
      if (ok && earned) onReward(earned)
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
export type DiaryState = ReturnType<typeof useDiary>
export function CopyMemory({ entry, diary }: { entry: Entry; diary: DiaryState }) {
  const [state, set] = useState<'idle' | 'sending' | 'done' | 'error'>('idle')
  if (!diary.pair || diary.pair.invite || diary.pair.departed) return null
  return (
    <div className="copy-memory">
      <button
        disabled={state === 'sending' || state === 'done'}
        onClick={async () => {
          const detail =
            entry.kind === '사진'
              ? '이 사진과 사진 설명'
              : entry.mood
                ? '선택한 감정과 일기 내용'
                : '이 기록의 내용'
          if (
            !confirm(
              detail +
                '을 우리 달력에 복사할까요? 상대가 볼 수 있고 원본을 수정하거나 삭제해도 공유본은 남아요.',
            )
          )
            return
          set('sending')
          set((await diary.command({ action: 'copyEntry', entry })) ? 'done' : 'error')
        }}
      >
        <Heart size={15} />
        {state === 'sending' ? '공유 중…' : state === 'done' ? '우리 달력에 공유했어요' : '우리 달력에 공유'}
      </button>
      {state === 'error' && <small role="alert">{diary.error}</small>}
    </div>
  )
}
function ProfileEditor({
  initial,
  pictures,
  save,
  cancel,
}: {
  initial: Profile
  pictures: string[]
  save: (p: Profile) => Promise<boolean>
  cancel: () => void
}) {
  const [draft, setDraft] = useState(initial)
  const [left, faceLeft] = useState(false)
  const [pending, setPending] = useState(false)
  const index = species.indexOf(draft.species)
  return (
    <div className="profile-editor">
      <h3>내 캐릭터 꾸미기</h3>
      <div className="turntable">
        <button aria-label="왼쪽 보기" aria-pressed={left} onClick={() => faceLeft(true)}>
          <ChevronLeft />
        </button>
        <div className="paper-portrait">
          <img
            src={pictures[index]}
            data-facing={left ? 'left' : 'right'}
            alt={animals[draft.species] + ' 미리보기'}
          />
        </div>
        <button aria-label="오른쪽 보기" aria-pressed={!left} onClick={() => faceLeft(false)}>
          <ChevronRight />
        </button>
      </div>
      <div className="traits">
        {species.map((s) => (
          <button
            key={s}
            aria-pressed={s === draft.species}
            onClick={() => {
              faceLeft(false)
              setDraft({
                ...draft,
                species: s,
                nickname: draft.nickname === animals[draft.species] ? animals[s] : draft.nickname,
              })
            }}
          >
            {animals[s]}
          </button>
        ))}
      </div>
      <label>
        닉네임
        <input
          maxLength={12}
          placeholder="이름을 입력해 주세요"
          value={draft.nickname}
          onChange={(e) => setDraft({ ...draft, nickname: e.target.value })}
        />
      </label>
      <div className="traits" aria-label="성격" role="group">
        {temperaments.map((t) => (
          <button
            key={t}
            aria-pressed={draft.personality === t}
            onClick={() => setDraft({ ...draft, personality: t })}
          >
            {t}
          </button>
        ))}
      </div>
      <p className="greeting">“{greetings[draft.personality]}”</p>
      <div className="profile-buttons">
        <button disabled={pending} onClick={cancel}>
          취소
        </button>
        <button
          className="action"
          disabled={pending || !validProfile(draft)}
          onClick={async () => {
            setPending(true)
            if (!(await save({ ...draft, nickname: draft.nickname.trim() }))) setPending(false)
          }}
        >
          프로필 저장
        </button>
      </div>
    </div>
  )
}
function Pairing({
  diary: d,
  start,
  previews,
}: {
  diary: DiaryState
  start: () => void
  previews: string[]
}) {
  const [chosen, choose] = useState<Species | null>(null)
  const [invite, setInvite] = useState('')
  const [copied, copy] = useState(false)
  const [busy, setBusy] = useState(false)
  const pictures = useMemo(() => species.map((s, i) => previews[i] || artwork[s]), [previews])
  const p = d.pair
  const [editing, edit] = useState(false)
  if (editing && p)
    return (
      <div className="pairing">
        <ProfileEditor
          pictures={pictures}
          initial={p.profiles[p.role]}
          cancel={() => {
            edit(false)
            d.setError('')
          }}
          save={async (profile) => {
            const ok = await d.command({ action: 'profile', profile })
            if (ok) edit(false)
            return ok
          }}
        />
      </div>
    )
  async function connect(action: 'join' | 'create') {
    if (busy) return
    setBusy(true)
    await d.command({
      action,
      role: chosen === 'raccoon' ? 1 : 0,
      profile: chosen ? defaultProfile(chosen) : undefined,
      code: invite.trim().toUpperCase(),
    })
    setBusy(false)
  }
  return (
    <div className="pairing">
      <AccountPanel legacy={viewer ? null : d.token} status={d.status} />
      <PersonalBackup refresh={d.refreshPersonal} />
      {(!loginRequired || viewer || d.token) && (
        <>
          <h3>{p ? '우리의 캐릭터' : '내 캐릭터를 골라 주세요'}</h3>
          <p>
            {p
              ? p.departed
                ? '상대가 연결을 해제했어요. 기존 기록은 우리 달력에서 볼 수 있어요.'
                : p.online
                  ? '지금 둘 다 접속 중이에요.'
                  : '상대방의 접속을 기다리고 있어요.'
              : '둘 다 같은 동물을 골라도 돼요. 나중에 바꿀 수도 있어요.'}
          </p>
          <div className={p ? 'choose' : 'choose roster'}>
            {(p ? p.profiles.map((member) => member.species) : species).map((s, i) => {
              const profile = p?.profiles[i]
              const mine = p ? i === p.role : chosen === s
              return (
                <button
                  key={i}
                  disabled={!!d.token && (!p || !mine)}
                  aria-pressed={mine}
                  onClick={() => (p ? edit(true) : choose(s))}
                >
                  <img src={pictures[species.indexOf(profile?.species ?? s)]} alt="" />
                  {profile?.nickname ?? animals[s]} {p && <small>{mine ? '나' : '상대'}</small>}
                  {profile && (
                    <em>
                      {profile.personality} {animals[profile.species]}
                    </em>
                  )}
                </button>
              )
            })}
          </div>
          {!d.token ? (
            <>
              <p>
                {chosen
                  ? animals[chosen] + ' 캐릭터로 시작해요.'
                  : '선택하지 않으면 곰과 라쿤으로 자동 배정돼요.'}
              </p>
              <button className="action" disabled={busy} onClick={() => connect('create')}>
                둘만의 방 만들기
              </button>
              <div className="join">
                <b>초대 코드를 받았다면</b>
                <div className="flex gap-2">
                  <input
                    aria-label="초대 코드"
                    maxLength={24}
                    placeholder="초대 코드 입력"
                    value={invite}
                    onChange={(e) => setInvite(e.target.value)}
                  />
                  <button
                    className="action"
                    disabled={busy || !invite.trim()}
                    onClick={() => connect('join')}
                  >
                    참여
                  </button>
                </div>
              </div>
              <p>두 사람이 같은 주소에서 각자 로그인하고, 한 명이 만든 초대 코드로 참여하세요.</p>
            </>
          ) : p ? (
            <>
              {p.invite && (
                <div className="invite">
                  <small>한 번만 쓸 수 있는 초대 코드</small>
                  <button
                    aria-label="초대 코드 복사"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(p.invite)
                        copy(true)
                      } catch {
                        d.setError('코드를 직접 선택해 복사해 주세요.')
                      }
                    }}
                  >
                    <code>{p.invite}</code>
                    {copied ? <Check size={17} /> : <Copy size={17} />}
                  </button>
                </div>
              )}
              <div className="profile-buttons">
                <button onClick={() => edit(true)}>
                  <Pencil size={16} />내 프로필 수정
                </button>
                <button className="action" onClick={start}>
                  함께 산책하기
                </button>
              </div>
              <p>
                각자 바닥을 눌러 이동해요. 하트를 보내면 서로에게 다가가요. 함께 찍은 사진은 우리 달력에
                남아요.
              </p>
            </>
          ) : (
            <p>방에 연결하고 있어요.</p>
          )}
          <p className="notice">
            {viewer
              ? '내 달력은 이 기기에만 저장돼요. 우리 달력은 두 사람의 기기에 동기화돼요.'
              : '계정 없이 만든 방은 이 브라우저에 연결돼요. 기기를 바꾸기 전에 회원가입해 주세요.'}
          </p>
          {viewer && p && <LeaveRoom />}
        </>
      )}
    </div>
  )
}
function dayAt(year: number, month: number, date: number) {
  return dateKey(new Date(year, month, date, 12).getTime())
}
export function Diary({
  openDay,
  openAlbum,
  openHome,
  initialRecord,
  profiles,
  diary: d,
  openGarden,
  game,
  close,
  initialTab,
  previews,
}: {
  diary: DiaryState
  openDay: () => void
  openAlbum: () => void
  openGarden: () => void
  openHome: () => void
  initialRecord: { day: string; id: string } | null
  profiles: Profiles
  game: Game
  close: () => void
  initialTab: boolean
  previews: string[]
}) {
  const [tab, setTab] = useState(initialTab)
  const [day, select] = useState(initialRecord?.day ?? game.day)
  const source = useRef<HTMLElement>(null)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    source.current?.scrollIntoView({ block: 'nearest' })
  }, [initialRecord])
  const notebook = useRef<HTMLDivElement>(null)
  const editor = useRef<HTMLTextAreaElement>(null)
  const monthRef = useRef<HTMLDivElement>(null)
  const [direction, turn] = useState(0)
  const [result, notice] = useState('')
  const [stored, mark] = useState(true)
  const key = draftKey(day, d.shared)
  const [loaded, load] = useState('')
  const [year, month, date] = day.split('.').map(Number)
  const [kind, setKind] = useState<Entry['kind']>('일기')
  const [mood, chooseMood] = useState<HeartMood | null>(null)
  const feeling = kind === '일기' ? mood : null
  const [text, write] = useState('')
  const [time, schedule] = useState('')
  const [edit, setEdit] = useState<Entry | null>(null)
  const [saving, pending] = useState(false)
  const p = d.pair
  const shared = d.shared
  const loadingCalendar = !!d.token && !p
  const linked = !!p && !p.invite && !p.departed
  const publishable = !shared || linked || !!(p?.departed && edit)
  const scope = !shared
    ? '나만 볼 수 있어요'
    : linked
      ? '우리 둘만 볼 수 있어요'
      : p?.departed
        ? '연결이 끊어져 새 기록은 남길 수 없어요'
        : '연결이 끝나면 함께 쓸 수 있어요'
  const entries = shared ? (p?.entries ?? []) : d.personal
  const latest = shared && edit ? entries.find(e => e.id === edit.id) : undefined
  const conflict = latest && latest.version !== edit?.version
  const photos = useSnapshots(game)
  const all = shared ? entries : [...entries, ...photos]
  const records = all.filter((e) => e.day === day).sort((a, b) => a.time.localeCompare(b.time))
  const first = new Date(year, month - 1, 1).getDay()
  const days = new Date(year, month, 0).getDate()
  const weekday = '일월화수목금토'[new Date(year, month - 1, date).getDay()]
  function restore() {
    const draft = draftFor(key)
    write(draft.text)
    schedule(draft.time)
    chooseMood(draft.mood)
    setKind(draft.kind)
    setEdit(null)
    notice('')
    load(key)
  }
  useLayoutEffect(restore, [key])
  useEffect(() => {
    if (loaded !== key || edit) return
    try {
      if (text || time || mood) sessionStorage.setItem(key, JSON.stringify({ text, time, mood, kind }))
      else sessionStorage.removeItem(key)
      mark(true)
    } catch {
      mark(false)
    }
  }, [key, loaded, edit, text, time, mood, kind])
  useEffect(() => {
    const viewport = window.visualViewport
    const dialog = notebook.current?.closest('dialog')
    if (!viewport || !dialog) return
    function fit() {
      dialog!.style.setProperty('--visible-height', viewport!.height + 'px')
      dialog!.style.setProperty('--visible-top', viewport!.offsetTop + 'px')
      if (document.activeElement === editor.current) editor.current?.scrollIntoView({ block: 'nearest' })
    }
    fit()
    viewport.addEventListener('resize', fit)
    viewport.addEventListener('scroll', fit)
    return () => {
      viewport.removeEventListener('resize', fit)
      viewport.removeEventListener('scroll', fit)
    }
  }, [])
  function go(target: string, fromCalendar = false) {
    change(() => {
      const active = document.activeElement
      const dayButton = active?.closest('.date-row') ? active.getAttribute('aria-label') : null
      turn(day < target ? 1 : -1)
      select(target)
      if (dayButton)
        requestAnimationFrame(() =>
          notebook.current
            ?.querySelector<HTMLButtonElement>('.date-row [aria-label="' + dayButton + '"]')
            ?.focus({ preventScroll: true }),
        )
      if (fromCalendar && matchMedia('(max-width: 799px)').matches)
        notebook.current?.closest('dialog')?.scrollTo({ top: 0 })
    })
  }
  function reset() {
    if (edit) {
      restore()
      return
    }
    setKind('일기')
    chooseMood(null)
    write('')
    schedule('')
    setEdit(null)
    d.setError('')
  }
  function change(run: () => void) {
    if (saving) return
    if (
      ((edit && (text !== edit.text || time !== edit.time || feeling !== (edit.mood ?? null))) ||
        (!stored && (text || time || mood))) &&
      !confirm('작성 중인 내용을 지우고 이동할까요?')
    )
      return
    if (edit) restore()
    d.setError('')
    notice('')
    run()
  }
  async function submit() {
    if ((!text.trim() && !feeling) || saving || !publishable || conflict) return
    editor.current?.blur()
    pending(true)
    const ok = await d.save({
      id: edit?.id || '',
      version: edit?.version,
      author: edit?.author ?? p?.role ?? 0,
      mood: feeling,
      day,
      text: text.trim(),
      time: kind === '약속' ? time : '',
      kind,
      image: edit?.image,
    })
    pending(false)
    if (ok) {
      if (!edit) list.current?.scrollTo({ top: 0 })
      requestAnimationFrame(() => {
        const notes = list.current?.querySelectorAll('article')
        const saved = Array.from(notes ?? []).find((n) =>
          edit
            ? n.dataset.entry === edit.id
            : n.textContent?.includes(text.trim()) && n.querySelector('b')?.textContent?.includes(kind),
        )
        saved?.scrollIntoView({ block: 'nearest' })
      })
      reset()
      notice(edit ? '수정했어요' : shared ? '우리 달력에 남겼어요' : '내 달력에 남겼어요')
    }
  }
  return (
    <div ref={notebook} className={tab ? 'journal' : 'journal notebook'}>
      <nav>
        <button
          aria-pressed={!shared && !tab}
          onClick={() =>
            change(() => {
              d.share(false)
              setTab(false)
            })
          }
        >
          <BookHeart size={16} />내 달력
        </button>
        <button
          aria-pressed={shared && !tab}
          disabled={loadingCalendar}
          aria-busy={loadingCalendar}
          onClick={() =>
            change(() => {
              if (!p || p.invite) {
                setTab(true)
                return
              }
              d.share(true)
              setTab(false)
            })
          }
        >
          <Heart size={15} />
          우리 달력
          {loadingCalendar && <span aria-hidden="true">…</span>}
        </button>
        <button aria-pressed={tab} onClick={() => change(() => setTab(true))}>
          <Users size={16} />
          {p?.invite ? '초대 대기' : p ? '커플 공간' : '둘이 쓰기'}
        </button>
      </nav>
      {d.error && (
        <p className="error" role="alert">
          {d.error}
        </p>
      )}
      {tab ? (
        <Pairing
          previews={previews}
          diary={d}
          start={() => {
            d.walk(true)
            d.share(true)
            close()
          }}
        />
      ) : (
        <div className="spread">
          <div className="rings" aria-hidden>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <i key={i} />
            ))}
          </div>
          <div className="month" ref={monthRef}>
            <Meadow profiles={shared && p ? p.profiles : profiles} />
            <div className="flex justify-between items-center">
              <button aria-label="이전 달" onClick={() => go(dayAt(year, month - 2, 1))}>
                <ChevronLeft />
              </button>
              <h3>
                {year}년 {month}월
              </h3>
              <button aria-label="다음 달" onClick={() => go(dayAt(year, month, 1))}>
                <ChevronRight />
              </button>
            </div>
            <div className="dates">
              {'일월화수목금토'.split('').map((name) => (
                <b key={name}>{name}</b>
              ))}
              {Array.from({ length: first }, (_, i) => (
                <i key={'blank' + i} />
              ))}
              {Array.from({ length: days }, (_, i) => {
                const when = dayAt(year, month - 1, i + 1)
                const onDay = all.filter(e=>e.day===when)
                const marks = new Set(onDay.map(e=>e.kind))
                const caption = onDay.map(e=>e.text).join(' ')
                const Sticker = /별자리|천문|월식|일식|혜성|슈퍼문|등대섬/.test(caption) ? MoonStar
                  : /꽃|정원/.test(caption) ? Flower2 : /바닷가|조개/.test(caption) ? Shell
                  : /편지/.test(caption) ? Mail : marks.has('사진') ? Camera : marks.has('약속') ? CalendarDays : BookHeart
                return (
                  <button
                    key={when}
                    aria-label={when}
                    aria-description={marks.size ? [...marks].join(', ') : undefined}
                    aria-pressed={day === when}
                    className={when === game.day ? 'today' : ''}
                    onClick={() => go(when, true)}
                  >
                    {i + 1}
                    {onDay.length>0 && <Sticker aria-hidden className="date-sticker" size={16}/>}
                    <span>
                      {[...marks].map((k) => (
                        <i key={k} data-kind={k} />
                      ))}
                    </span>
                  </button>
                )
              })}
            </div>
            <div className="legend">
              <i data-kind="일기" />
              일기
              <i data-kind="약속" />
              약속
              <i data-kind="사진" />
              사진
              <button onClick={() => go(game.day, true)}>오늘</button>
            </div>
            <div className="book-links">
              <button className="walk-link" onClick={()=>change(openAlbum)}><Camera size={17}/>사진첩</button>
              {shared && p && <DayLink pair={p} open={() => change(openDay)} />}
              {(!shared || p) && (
                <button
                  className="walk-link garden-link"
                  onClick={() =>
                    change(() => {
                      d.setError('')
                      openGarden()
                    })
                  }
                >
                  <Sprout size={17} />
                  둘만의 정원
                </button>
              )}
              {(!shared || p) && (
                <button className="walk-link" onClick={() => change(openHome)}>
                  <House size={16} />
                  둘만의 집
                </button>
              )}
              {shared && p && (
                <button
                  className="walk-link"
                  onClick={() =>
                    change(() => {
                      d.walk(true)
                      close()
                    })
                  }
                >
                  <Heart size={16} fill="#f48889" /> {animals[p.profiles[p.role].species]}
                  {['rabbit', 'cat'].includes(p.profiles[p.role].species) ? '로' : '으로'} 함께 산책하기
                </button>
              )}
            </div>
          </div>
          <div className="page" key={key} data-turn={direction}>
            <div className="date-row">
              <button aria-label="이전 날" onClick={() => go(dayAt(year, month - 1, date - 1))}>
                <ChevronLeft size={21} />
              </button>
              <h3 aria-live="polite">
                {month}월 {date}일 <small>{weekday}요일</small>
              </h3>
              <button aria-label="다음 날" onClick={() => go(dayAt(year, month - 1, date + 1))}>
                <ChevronRight size={21} />
              </button>
              <button
                className="month-jump"
                aria-label="달력으로 이동"
                onClick={() => {
                  monthRef.current?.scrollIntoView({ block: 'start' })
                  monthRef.current?.querySelector('button')?.focus({ preventScroll: true })
                }}
              >
                <CalendarDays size={17} /> 달력
              </button>
            </div>
            <fieldset disabled={saving || !publishable} className="composer">
              <p className="scope-note diary-scope" id="diary-writing-scope" data-shared={shared}>
                {shared && linked ? <Users size={15} aria-hidden /> : <LockKeyhole size={15} aria-hidden />}
                {scope}
              </p>
              <div className="kinds">
                {edit ? (
                  <>
                    <b>{kind} 수정</b>
                    <button onClick={reset}>취소</button>
                  </>
                ) : (
                  <>
                    <button aria-pressed={kind === '일기'} onClick={() => setKind('일기')}>
                      <PenLine size={15} />
                      일기
                    </button>
                    <button aria-pressed={kind === '약속'} onClick={() => setKind('약속')}>
                      <CalendarDays size={15} />
                      약속
                    </button>
                  </>
                )}
                {kind === '약속' && (
                  <input
                    type="time"
                    aria-label="약속 시각"
                    value={time}
                    onChange={(e) => schedule(e.target.value)}
                  />
                )}
              </div>
              {kind === '일기' && <MoodPicker value={mood} choose={chooseMood} />}
              {conflict && <section role="alert" className="save-conflict">
                <b>다른 기기에서 수정한 글이에요</b>
                <p>{latest.time} {latest.mood} {latest.text}</p>
                <p>아래 작성 중인 내용은 그대로 남아 있어요.</p>
                <button type="button" onClick={()=>{setEdit(latest); d.setError('')}}>내 초안을 유지하고 다시 편집</button>
              </section>}
              <textarea
                ref={editor}
                onKeyDown={(e) => {
                  if (
                    !e.nativeEvent.isComposing &&
                    (e.ctrlKey || e.metaKey) &&
                    e.key === 'Enter' &&
                    publishable
                  )
                    void submit()
                }}
                aria-label="기록 내용"
                aria-describedby="diary-writing-scope"
                maxLength={1800}
                rows={5}
                placeholder={
                  kind === '일기'
                    ? shared
                      ? '함께 기억하고 싶은 순간이 있나요?'
                      : '오늘 기억하고 싶은 순간, 한 줄이어도 좋아요.'
                    : '언제, 어디서 만날까요?'
                }
                value={text}
                onChange={(e) => write(e.target.value)}
              />
              <div className="paper-footer">
                <button
                  className="action"
                  title="Ctrl / ⌘ + Enter"
                  disabled={saving || conflict || (!text.trim() && !feeling) || !publishable}
                  onClick={submit}
                >
                  {saving ? '저장 중…' : edit ? '수정 완료' : shared ? '함께 기록하기' : '내 달력에 저장'}
                  <CornerDownLeft size={15} />
                </button>
              </div>
              <div className="ink-info">
                <span role="status">
                  {text || time || mood
                    ? edit
                      ? '수정 중'
                      : stored
                        ? '이 탭에 임시 저장됨'
                        : '임시 저장 불가'
                    : result}
                </span>
                <span>{text.length.toLocaleString()} / 1,800</span>
              </div>
            </fieldset>
            <h4 className="memory-title">
              <Heart size={15} fill="currentColor" />
              이날의 기록 <span>{records.length}</span>
            </h4>
            <div className="entries" ref={list}>
              {!records.length && <p className="cozy-note">아직 빈 페이지예요. 마음 하나만 남겨도 좋아요.</p>}
              {records.map((e) => (
                <article
                  key={e.id}
                  ref={e.id === initialRecord?.id ? source : undefined}
                  data-memory={e.id === initialRecord?.id}
                  data-entry={e.id}
                >
                  <div className="flex items-center gap-2">
                    <i data-kind={e.kind} />
                    <b>
                      {isDailyRecord(e.id) ? '함께한 하루' : e.kind} {e.time}
                    </b>
                    <small>
                      {isDailyRecord(e.id)
                        ? '둘의 답변'
                        : shared && p
                          ? p.profiles[e.author].nickname + ' · ' + (p.role === e.author ? '나' : '상대')
                          : ''}
                    </small>
                    {!isDailyRecord(e.id) &&
                      !e.id.startsWith('snap') &&
                      (!shared || e.author === p?.role) && (
                        <>
                          <button
                            aria-label="기록 수정"
                            onClick={() =>
                              change(() => {
                                requestAnimationFrame(() => {
                                  editor.current?.focus()
                                  editor.current?.scrollIntoView({ block: 'center' })
                                })
                                setEdit(e)
                                chooseMood(isHeart(e.mood) ? e.mood : null)
                                write(e.text)
                                schedule(e.time)
                                setKind(e.kind)
                              })
                            }
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            aria-label="기록 삭제"
                            onClick={async () => {
                              if (
                                confirm('이 기록을 삭제할까요?') &&
                                (await d.save(e, true)) &&
                                edit?.id === e.id
                              )
                                reset()
                            }}
                          >
                            <Trash2 size={15} />
                          </button>
                        </>
                      )}
                  </div>
                  {e.image && (
                    <>
                      <img loading="lazy" src={e.image} alt="여행 사진" />
                      {shared && (
                        <a className="save-shared" href={e.image} download={e.day + '-우리사진.webp'}>
                          사진 저장
                        </a>
                      )}
                    </>
                  )}
                  {isHeart(e.mood) && (
                    <div className="mood-stamp">
                      <MoodFace mood={e.mood} /> {e.mood}
                    </div>
                  )}
                  {e.text && <p>{e.text}</p>}
                  {!shared && <CopyMemory entry={e} diary={d} />}
                  {!isDailyRecord(e.id) && (
                    <Reply entry={e} profiles={profiles} previews={previews} focus={game.end !== null} />
                  )}
                  {!isDailyRecord(e.id) && shared && p && e.kind === '일기' && (
                    <PartnerReply entry={e} pair={p} command={d.command} />
                  )}
                </article>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export function WalkBar({
  diary: d,
  capture,
  open,
}: {
  diary: DiaryState
  capture: () => void
  open: () => void
}) {
  const p = d.pair!
  return (
    <div className="walk">
      <div className="walk-status glass">
        <button onClick={open}>
          <i className={p.online ? 'online' : ''} />나 · {p.profiles[p.role].nickname} {' · '}
          {p.partnerWalking
            ? '함께 산책 중'
            : p.online
              ? '상대 접속 중'
              : p.invite
                ? '상대 초대하기'
                : '상대 오프라인'}
        </button>
        <span>
          {d.error ||
            p.outcome?.text ||
            (p.proposal
              ? '교감 제안을 확인해 주세요'
              : p.moment
                ? '방향키나 바닥을 누르면 동작을 멈춰요'
                : '♥ 교감도 ' +
                  p.bond.total +
                  ' · ' +
                  (p.partnerWalking ? '함께할 동작을 골라요' : '바닥이나 방향키로 걸어요'))}
        </span>
      </div>
      <div className="walk-actions glass">
        <button disabled={!!p.moment} onClick={() => d.command({ action: 'hug' })}>
          <Heart fill="#ff999d" />
          하트 보내기
        </button>
        <button onClick={capture}>
          <Camera />
          둘이 한 컷
        </button>
        <button onClick={() => d.command({ action: 'trip' })}>
          다음 장소
          <ChevronRight />
        </button>
        <button onClick={() => d.walk(false)}>산책 끝내기</button>
      </div>
    </div>
  )
}
