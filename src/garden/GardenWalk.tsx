import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Mail,
  Camera,
  Coffee,
  X,
  Fish,
  Shell,
  MoonStar,
  Gem,
  Leaf,
  Flower as Bloom,
  Landmark,
  BookOpen,
} from 'lucide-react'
import { interactive, visitEntry, mailPrefix, type Visit } from './gardenVisit'
import { good } from '../shop/gardenShop'
import './gardenVisit.css'
import { Reply } from '../Companion'
import { thought } from '../remember'
import {
  ArrowLeft,
  Check,
  Droplets,
  Flower2,
  Footprints,
  Shovel,
  Sprout,
  Minus,
  Plus,
  Users,
} from 'lucide-react'
import { Catalog } from './FlowerStudio'
import { halls, hallAt, extensions, stages } from '../travel/museum'
import { aquaticCollection, byId } from '../travel/wildlife'
import { insects } from '../travel/insects'
import { MuseumBook, Wing } from '../components/Museum'
import { GardenExtras } from './GardenExtras'
import { gardenDay, level, seasonAt, type Season, type LifeChange } from './gardenLife'
import { flowerById, type Flower } from './flowerCatalog'
import { flowerImage } from './flowerArt'
import { stems, type GardenCommand, type Plant } from './flowers'
import type { DiaryState } from '../journal/useDiary'
import type { Pair, Profiles, Role } from '../pair'
import { species } from '../pair'
import type { startWorld } from '../travel/world'
import './garden.css'
import './gardenExtras.css'
import { GardenStore, type GardenAccount } from '../shop/GardenStore'
import { useEncounter } from '../Encounter'
import type { Placement } from '../shop/gardenShop'

type World = ReturnType<typeof startWorld>
type Props = {
  shop: GardenAccount
  world: World
  diary: DiaryState
  room: Pair | null
  role: Role
  select: (i: Role) => void
  profiles: Profiles
  flower: Flower
  choose: (f: Flower) => void
  previews: string[]
  now: number
  exit: () => void
}
function phase(p: Plant | null, now: number) {
  return !p ? 'empty' : !p.bloomAt ? 'seed' : p.bloomAt > now ? 'growing' : 'bloom'
}
export function GardenWalk(props: Props) {
  const { world, diary, room, role, profiles, flower, choose, previews, exit } = props
  const scene = useRef<ReturnType<World['enterGarden']> | null>(null)
  const markers = useRef<HTMLDivElement>(null)
  const destinations = useRef<HTMLDivElement>(null)
  const [target, aim] = useState<Placement | null>(null)
  const [arrived, arrive] = useState('')
  const [local, start] = useState<Visit>()
  const [mail, openMail] = useState(false)
  const [photo, showPhoto] = useState('')
  const snapped = useRef(0)
  const [editing, edit] = useState(false)
  const [draft, setDraft] = useState<Placement | null>(null)
  const [preview, setPreview] = useState<Season | null>(null)
  const [near, setNear] = useState(-1)
  const [choosing, pick] = useState(false)
  const [busy, wait] = useState(false)
  const [receipt, notify] = useState({ text: '', until: 0 })
  const beds = room ? room.beds : diary.beds
  const plant = beds[near] ?? null
  const offset = useMemo(() => (room ? room.serverNow - Date.now() : 0), [room?.serverNow])
  const now = props.now + offset
  const life = (room ?? diary).life
  const [inside, enter] = useState(false)
  const [hall, changeHall] = useState(0)
  const [details, describe] = useState(false)
  const home = (room ?? diary).house
  const desk = useRef<HTMLDialogElement>(null)
  const donations = life.museum?.donations ?? []
  const extra = extensions(donations.length)
  const aquatic = aquaticCollection(home)
  const fish = aquatic.filter((s) => s.fish).map((s) => s.id)
  const shells = aquatic.filter((s) => !s.fish).map((s) => s.id)
  const bugs = insects.map((_, i) => i).filter((i) => life.museum?.seen[i])
  const flowers = [
    ...new Set([
      ...beds.flatMap((p) => (p && phase(p, now) === 'bloom' ? [p.flowerId] : [])),
      ...life.unlocked,
      'sunflower',
      'pink-rose',
      'lavender',
      'daisy',
      'red-tulip',
      'hydrangea',
    ]),
  ]
  const exhibits = { extra, shells, fish, bugs, flowers }
  const hallIcons = [Fish, Leaf, Bloom, Gem, MoonStar]
  const collection = [
    ...aquatic.map((s) => ({
      id: s.id,
      name: s.name,
      label: (s.rare ? '희귀 ' : '') + (s.fish ? '물고기' : '수집품'),
    })),
    ...bugs.map((i) => ({ id: 'bug-' + i, name: insects[i].name, label: '곤충' })),
  ]
  const tankNames = (rare: boolean) =>
    aquatic
      .filter((s) => (!!extra && s.rare ? rare : !rare))
      .map(({ id, name }) => (home.fishNames?.[id] ? home.fishNames[id] + ' (' + name + ')' : name))
  const lists = [
    tankNames(false),
    bugs.map((i) => insects[i].name),
    flowers.map((id) => flowerById(id)?.name),
    tankNames(true),
    ['애반딧불이'],
  ]
  const activeHall = useRef(0)
  const meeting = room?.gardenVisit ?? (local && now - local.at < 4500 ? local : undefined)
  const invite = meeting && !meeting.active ? meeting : undefined
  const interaction = useEncounter(
    room,
    diary,
    'garden',
    role,
    profiles,
    !!meeting || busy || editing || !!target,
  )
  useEffect(() => {
    if (interaction.here) {
      edit(false)
      setDraft(null)
      pick(false)
      scene.current?.leave()
    }
  }, [interaction.here?.id])
  const piece = meeting?.piece ?? target
  const reached = !!piece && arrived === piece.id
  function approach(p: Placement | null) {
    aim(p)
    arrive('')
    diary.setError('')
  }
  const day = gardenDay(now)
  const season = preview ?? seasonAt(now)
  const anniversary = !!life.tree && life.tree.date <= day && life.tree.date.slice(5) === day.slice(5)
  const treeLevel = level(life.tree)
  const view = useMemo(
    () => ({ season, level: treeLevel, anniversary, layout: life.layout }),
    [season, treeLevel, anniversary, JSON.stringify(life.layout)],
  )
  const state = phase(plant, now)
  const seed = flowerById(plant?.flowerId)
  const needsPartner = plant && state === 'seed' && plant.planter === role
  const partner = profiles[1 - role].nickname
  const seconds = plant?.bloomAt ? Math.max(0, Math.ceil((plant.bloomAt - now) / 1000)) : 0
  const current = useRef({
    props,
    quick,
    offset: 0,
    role,
    view,
    editing,
    draft,
    meeting,
    encounter: interaction.active,
    moveHands: interaction.moveHands,
  })
  current.current = {
    props,
    quick,
    offset,
    role,
    view,
    editing,
    draft,
    meeting,
    encounter: interaction.active,
    moveHands: interaction.moveHands,
  }
  useLayoutEffect(() => {
    scene.current = world.enterGarden({
      tour: (point, index) => {
        diary.museumPoint.current = point ?? undefined
        if (index !== activeHall.current) {
          activeHall.current = index
          changeHall(index)
        }
      },
      markers: markers.current!,
      destinations: destinations.current!,
      visit: () => current.current.meeting,
      encounter: () => current.current.encounter,
      moveHands: (point) => current.current.moveHands(point),
      selectPiece: approach,
      arrived: arrive,
      editing: () => current.current.editing,
      draft: () => current.current.draft,
      view: () => current.current.view,
      role: () => current.current.role,
      room: () => current.current.props.room,
      beds: () => current.current.props.room?.beds ?? current.current.props.diary.beds,
      now: () => Date.now() + current.current.offset,
      select: (i) => {
        current.current.role = i
        current.current.props.select(i)
      },
      nearby: setNear,
      move: (point) => void current.current.props.diary.command({ action: 'gardenMove', point }),
      quick: () => current.current.quick(),
    })
    return () => {
      diary.museumPoint.current = undefined
      world.leaveGarden()
      scene.current = null
    }
  }, [world])
  useLayoutEffect(() => {
    if (inside) scene.current?.exhibit(exhibits)
    else scene.current?.exhibit()
  }, [world, inside, JSON.stringify(exhibits)])
  useEffect(() => {
    if (!inside) return
    world.adjust(0.46)
    return () => world.adjust(0)
  }, [world, inside])
  useEffect(() => {
    if (
      !meeting?.active ||
      meeting.piece.item !== 'fountain' ||
      meeting.from !== role ||
      snapped.current === meeting.at ||
      now - meeting.at < 1200 ||
      !scene.current?.ready(meeting.piece)
    )
      return
    snapped.current = meeting.at
    const p = meeting.piece
    const frame = scene.current.frame(p)
    const image = world.gardenPhoto(frame.u, frame.v, frame.span)
    void diary.save(visitEntry(p, role, profiles, now, '', image), false, !!room).then((ok) => {
      if (ok) showPhoto(image)
    })
  }, [now, meeting, role, world, diary, profiles, room])
  async function participate() {
    if (!piece || busy || meeting?.active) return
    if (!reached) {
      scene.current?.approachPiece(piece)
      return
    }
    if (piece.item === 'mailbox') {
      openMail(true)
      return
    }
    wait(true)
    try {
      if (room) {
        if (await diary.command({ action: 'gardenMove', point: scene.current!.position() }))
          await diary.command({ action: 'gardenVisit', piece })
      } else {
        if (
          piece.item === 'table' &&
          !(await diary.save(visitEntry(piece, role, profiles, now), false, false))
        )
          return
        start({ piece, from: role, at: Date.now(), active: true })
      }
    } finally {
      wait(false)
    }
  }
  async function sendLetter(text: string) {
    if (!target || busy) return
    wait(true)
    try {
      if (await diary.save(visitEntry(target, role, profiles, now, text), false, !!room)) {
        start({ piece: target, at: Date.now() + offset, active: true, from: role })
        notify({
          text:
            partner +
            '의 반응 · ' +
            thought(visitEntry(target, role, profiles, now, text), profiles[1 - role]).line,
          until: Date.now() + 4400,
        })
        openMail(false)
      }
    } finally {
      wait(false)
    }
  }
  async function work(input: GardenCommand) {
    const view = scene.current
    if (!view || near < 0 || view.near() !== near || busy) return
    wait(true)
    pick(false)
    const id = input.action === 'plant' ? input.flowerId : plant!.flowerId
    try {
      const ok = room
        ? (await diary.command({ action: 'gardenMove', point: view.position() })) &&
          (await diary.command({ ...input, bed: near }))
        : diary.gardenAction(input, role, profiles, near)
      if (!ok || scene.current !== view) return
      if (!room) view.act({ at: Date.now(), role, bed: near, action: input.action, flowerId: id })
      const f = flowerById(id)
      if (f) choose(f)
      const text =
        input.action === 'plant'
          ? '씨앗을 심었어요. ' + partner + '의 물을 기다려요.'
          : input.action === 'water'
            ? '물을 줬어요. 곧 꽃이 피어요!'
            : (f?.name ?? '꽃') + ' +' + stems + '송이 · ' + (room ? '우리' : '내') + ' 달력에 기록했어요!'
      notify({ text, until: Date.now() + 2500 })
    } finally {
      wait(false)
    }
  }
  async function save(change: LifeChange) {
    if (busy) return false
    wait(true)
    try {
      if (change.type === 'observe') {
        const point = scene.current?.position()
        if (!point || change.bed !== near) return false
        if (room && !(await diary.command({ action: 'gardenMove', point }))) return false
      }
      const ok = room
        ? await diary.command({ action: 'gardenLife', change })
        : diary.tendLife(change, role, profiles)
      if (ok && change.type === 'cross') choose(flowerById(change.id)!)
      return ok
    } finally {
      wait(false)
    }
  }
  function quick() {
    if (piece) {
      if (!invite || invite.from !== role) void participate()
      return
    }
    if (busy || editing || near < 0 || choosing || state === 'growing') return
    if (!plant) {
      diary.setError('')
      pick(true)
    } else if (needsPartner) {
      if (!room) scene.current?.choose(role === 0 ? 1 : 0)
    } else void work({ action: state === 'seed' ? 'water' : 'harvest', plantId: plant.id })
  }
  const status = diary.error || (props.now < receipt.until ? receipt.text : '')
  return (
    <div
      className="garden-hud"
      data-museum={inside || undefined}
      data-season={season}
      data-level={treeLevel}
      data-decorating={editing}
      data-visiting={!!meeting?.active}
    >
      <div
        ref={destinations}
        hidden={editing || !!meeting?.active || !!interaction.here}
        className="visit-pins"
      >
        {life.layout.filter(interactive).map((p) => {
          const Icon = p.item === 'table' ? Coffee : p.item === 'mailbox' ? Mail : Camera
          return (
            <button
              key={p.id}
              data-prop={p.id}
              aria-label={good(p.item)!.name + ' 다가가기'}
              onClick={() => scene.current?.approachPiece(p)}
            >
              <Icon size={17} />
            </button>
          )
        })}
      </div>
      {mail && target && (
        <Postbox
          profiles={profiles}
          role={role}
          entries={room?.entries ?? diary.personal}
          send={sendLetter}
          busy={busy}
          close={() => openMail(false)}
          error={diary.error}
        />
      )}
      {photo && (
        <button className="garden-print glass" aria-label="기념사진 닫기" onClick={() => showPhoto('')}>
          <img src={photo} alt="분수 앞 기념사진" />
          <span>달력에 저장했어요</span>
          <X size={16} />
        </button>
      )}
      <GardenExtras
        life={life}
        day={day}
        now={now}
        beds={beds}
        role={role}
        profiles={profiles}
        shared={!!room}
        switchRole={() => scene.current?.choose(role === 0 ? 1 : 0)}
        error={diary.error}
        clear={() => diary.setError('')}
        save={save}
        busy={busy || !!interaction.here}
        editing={editing}
        toggle={() => {
          if (interaction.here) return
          setDraft(null)
          edit(!editing)
        }}
        preview={preview}
        setPreview={setPreview}
      />
      <GardenStore
        scene={scene}
        shared={!!room}
        account={props.shop}
        layout={life.layout}
        editing={editing}
        edit={edit}
        draft={draft}
        setDraft={setDraft}
        save={save}
        busy={busy}
        clear={() => diary.setError('')}
        error={diary.error}
      />
      <div className="garden-title glass">
        <button aria-label="정원 나가기" onClick={exit}>
          <ArrowLeft size={21} />
        </button>
        <div>
          <small>
            {room ? '우리 달력' : '내 달력'} · {beds.filter(Boolean).length} / {beds.length} 화단 ·{' '}
            {(room?.basket ?? diary.basket).flowers}송이
          </small>
          <h1>둘만의 정원</h1>
        </div>
      </div>
      {inside && (
        <div className="gallery-hud">
          <div className="gallery-top">
            <button
              onClick={() => {
                enter(false)
                describe(false)
              }}
            >
              <ArrowLeft size={17} />
              정원
            </button>
            <b>자연사 박물관</b>
            <small>
              {room
                ? room.museumGuest
                  ? partner + ' · ' + halls[hallAt(room.museumGuest[0])]
                  : '짝꿍 기다리는 중'
                : '자유 관람'}
            </small>
          </div>
          <dialog ref={desk} className="museum donation" aria-label="박물관 기증실">
            <div className="museum-head">
              <strong>우리의 기증실</strong>
              <button aria-label="기증실 닫기" onClick={() => desk.current?.close()}>
                <X size={20} />
              </button>
            </div>
            <div className="gift-track" aria-live="polite">
              <b>함께 기증한 생물 {donations.length}종</b>
              <progress value={donations.length} max={stages[1]} />
              {stages.map((n, i) => (
                <span key={n}>
                  {n}종 · {halls[i + 3]} {extra > i ? '개관 ✓' : '까지 ' + (n - donations.length) + '종'}
                </span>
              ))}
            </div>
            <p>
              한 종류에 한 번, 둘 중 누구나 기증할 수 있어요. 도감과 집 수족관에 있는 친구들은 그대로 남아요.
            </p>
            {diary.error && <p role="alert">{diary.error}</p>}
            {!collection.length && (
              <p>여행지에서 물고기나 수집품를 모으거나 정원 화단에서 곤충을 관찰해 보세요.</p>
            )}
            {collection.map((s) => {
              const record = donations.find((d) => d.id === s.id)
              return (
                <article key={s.id}>
                  <span className="specimen" aria-hidden>
                    {s.id.startsWith('bug-') ? (
                      <Wing i={Number(s.id.slice(4))} />
                    ) : byId.get(s.id)?.fish ? (
                      <Fish fill={'#' + byId.get(s.id)!.tint.toString(16).padStart(6, '0')} />
                    ) : (
                      byId.get(s.id)?.site === 6 ? <Mail /> : byId.get(s.id)?.stage === 2 ? <Shell fill="#ffbba3" /> : <Leaf />
                    )}
                  </span>
                  <div>
                    <small>{s.label}</small>
                    <b>{s.name}</b>
                  </div>
                  {record ? (
                    <small>✓ {profiles[record.role].nickname} 기증</small>
                  ) : (
                    <button
                      disabled={busy}
                      aria-label={s.name + ' 기증'}
                      onClick={() => void save({ type: 'donate', id: s.id })}
                    >
                      기증하기
                    </button>
                  )}
                </article>
              )
            })}
          </dialog>
          <footer>
            {details && (
              <section>
                <b>
                  {halls[hall]} · {lists[hall].length}종
                </b>
                <p>
                  {lists[hall].join(' · ') ||
                    (hall === 3
                      ? '희귀 물고기와 수집품를 발견하면 이 수조에서 만날 수 있어요.'
                      : hall === 0
                        ? '여행지에서 물고기를 낚으면 이곳에 찾아와요.'
                        : '정원에서 곤충을 관찰하면 이곳에 찾아와요.')}
                </p>
              </section>
            )}
            <div className="gallery-actions">
              <button
                onClick={() => {
                  diary.setError('')
                  desk.current?.showModal()
                }}
              >
                <Landmark size={17} />
                기증실 · {donations.length}종
              </button>
              <button onClick={() => describe(!details)} aria-expanded={details}>
                <BookOpen size={17} />
                {details ? '안내 접기' : halls[hall] + ' · ' + lists[hall].length + '종 보기'}
              </button>
            </div>
            <nav>
              {halls.slice(0, 3 + extra).map((label, i) => {
                const Icon = hallIcons[i]
                return (
                  <button
                    key={i}
                    aria-pressed={i === hall}
                    onClick={() => {
                      describe(false)
                      scene.current?.visitHall(i)
                    }}
                  >
                    <Icon size={19} />
                    {label}
                  </button>
                )
              })}
            </nav>
          </footer>
        </div>
      )}
      <MuseumBook
        enter={() => enter(true)}
        museum={life.museum}
        near={near}
        role={role}
        busy={busy || editing || !!meeting || !!interaction.here || choosing}
        error={diary.error}
        save={save}
        walk={(i) => scene.current?.approach(i)}
      />
      <div ref={markers} className="plot-markers" hidden={editing || !!meeting?.active || !!interaction.here}>
        {beds.map((p, i) => {
          const f = flowerById(p?.flowerId)
          const stage = phase(p, now)
          const Icon =
            stage === 'empty' ? Plus : stage === 'seed' ? Droplets : stage === 'bloom' ? Flower2 : Sprout
          const title = i + 1 + '번 화단 · ' + (f?.name ?? '빈 화단')
          return (
            <button
              key={i}
              title={title}
              aria-label={title}
              aria-pressed={near === i}
              data-bed={i}
              data-phase={stage}
              onClick={() => scene.current?.approach(i)}
            >
              <Wing i={i} />
              {i + 1}
              <Icon size={15} />
            </button>
          )
        })}
      </div>
      <div className="garden-crew glass">
        {room ? (
          <span>
            <Users size={17} />
            {room.partnerGardening ? '함께 가꾸는 중' : '나 · ' + profiles[role].nickname}
          </span>
        ) : (
          profiles.map((p, i) => (
            <button key={i} aria-pressed={role === i} onClick={() => scene.current?.choose(i as Role)}>
              <img src={previews[species.indexOf(p.species)] || undefined} alt="" />
              {p.nickname}
              <kbd>{i + 1}</kbd>
            </button>
          ))
        )}
      </div>
      <div className="garden-zoom glass">
        <button aria-label="축소" onClick={() => world.adjust(-0.1)}>
          <Minus size={17} />
        </button>
        <button aria-label="확대" onClick={() => world.adjust(0.1)}>
          <Plus size={17} />
        </button>
      </div>
      {status && (
        <div className="garden-notice glass" role="status">
          {status}
        </div>
      )}
      <div className="garden-tools glass" data-near-bed={near}>
        {interaction.menu ??
          (piece ? (
            <>
              <div>
                <b>{good(piece.item)!.name}</b>
                <p>
                  {meeting?.active
                    ? piece.item === 'table'
                      ? '함께 차를 마셨어요 · 일기 저장 완료'
                      : piece.item === 'mailbox'
                        ? '편지를 보냈어요 · 일기 저장 완료'
                        : '하나, 둘, 셋!'
                    : invite
                      ? invite.from === role
                        ? '짝꿍을 기다리고 있어요'
                        : partner + '의 초대'
                      : !reached
                        ? '소품을 향해 걷는 중…'
                        : piece.item === 'mailbox'
                          ? partner + '에게 마음을 전해요'
                          : room
                            ? room.partnerGardening
                              ? '짝꿍을 초대해 보세요'
                              : '짝꿍도 정원에 들어와야 해요'
                            : '둘만의 추억을 남겨요'}
                </p>
              </div>
              {!meeting?.active && (
                <>
                  {invite?.from !== role && (
                    <button
                      disabled={
                        busy ||
                        (!reached && !invite) ||
                        (!reached && target?.id === piece.id) ||
                        (!!room && !room.partnerGardening && piece.item !== 'mailbox')
                      }
                      onClick={participate}
                    >
                      {!reached && invite
                        ? '함께 가기'
                        : piece.item === 'mailbox'
                          ? '편지함 열기'
                          : room && !invite
                            ? '짝꿍 초대'
                            : piece.item === 'table'
                              ? '차 마시기'
                              : '기념사진 찍기'}
                    </button>
                  )}
                  <button
                    aria-label="소품 활동 취소"
                    onClick={() => {
                      if (invite) void diary.command({ action: 'gardenCancel' })
                      scene.current?.leave()
                    }}
                  >
                    <X size={15} />
                  </button>
                </>
              )}
            </>
          ) : near === -1 ? (
            <>
              <Footprints size={25} />
              <div>
                <b>돌길을 따라 걸어 보세요</b>
                <p>화단을 누르거나 방향키로 가까이 가요.</p>
              </div>
            </>
          ) : (
            <>
              {seed ? <img src={flowerImage(seed)} alt="" /> : <Sprout size={26} />}
              <div>
                <b>
                  {near + 1}번 · {seed?.name ?? '빈 화단'}
                </b>
                <p>
                  {!plant
                    ? '키울 꽃을 골라 보세요.'
                    : needsPartner
                      ? partner + '의 물이 필요해요.'
                      : state === 'seed'
                        ? '씨앗을 심은 친구 · ' + profiles[plant.planter].nickname
                        : state === 'growing'
                          ? '꽃봉오리가 자라고 있어요.'
                          : seed?.meaning}
                </p>
              </div>
              <button
                disabled={busy || state === 'growing' || !!(room && needsPartner)}
                onClick={quick}
                aria-keyshortcuts="E"
              >
                {!plant ? (
                  <>
                    <Shovel size={17} />
                    씨앗 심기
                  </>
                ) : needsPartner ? (
                  room ? (
                    '짝꿍 차례'
                  ) : (
                    '짝꿍으로 전환'
                  )
                ) : state === 'seed' ? (
                  <>
                    <Droplets size={17} />물 주기
                  </>
                ) : state === 'growing' ? (
                  seconds + '초 남음'
                ) : (
                  <>
                    <Check size={17} />꽃 수확하기
                  </>
                )}
              </button>
            </>
          ))}
        {!piece && !interaction.menu && interaction.trigger}
      </div>
      {choosing && (
        <SeedDialog
          unlocked={life.unlocked}
          flower={flower}
          cancel={() => pick(false)}
          plant={(f) => void work({ action: 'plant', flowerId: f.id })}
        />
      )}
    </div>
  )
}
function Postbox({
  profiles,
  role,
  entries,
  send,
  busy,
  close,
  error,
}: {
  profiles: Profiles
  role: Role
  entries: DiaryState['personal']
  send: (text: string) => void
  busy: boolean
  close: () => void
  error: string
}) {
  const [text, write] = useState('')
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  const letters = entries.filter((e) => e.text.startsWith(mailPrefix + ' · '))
  return (
    <dialog className="garden-mail" ref={ref} aria-label="정원 우체통" onCancel={close}>
      <section>
        <button aria-label="편지함 닫기" onClick={close}>
          <X />
        </button>
        <h2>둘만의 우체통</h2>
        <p>
          {profiles[role].nickname} → {profiles[1 - role].nickname} · 편지는 달력에도 남아요.
        </p>
        <textarea
          aria-label="편지 내용"
          placeholder="오늘 너에게 전하고 싶은 말…"
          value={text}
          maxLength={600}
          onChange={(e) => write(e.target.value)}
        />
        <button disabled={busy || !text.trim()} onClick={() => send(text)}>
          편지 보내기
        </button>
        {error && <p role="alert">{error}</p>}
        <h3>주고받은 편지 · {letters.length}</h3>
        {letters.map((e) => (
          <article key={e.id}>
            <b>
              {e.author === role ? '보낸 편지' : '받은 편지'} · {e.day}
            </b>
            <p>{e.text.slice(e.text.indexOf('\n') + 1)}</p>
            <Reply entry={e} profiles={profiles} />
            {e.author !== role && (
              <button onClick={() => ref.current?.querySelector('textarea')?.focus()}>답장 쓰기</button>
            )}
          </article>
        ))}
      </section>
    </dialog>
  )
}
function SeedDialog({
  unlocked,
  flower,
  cancel,
  plant,
}: {
  unlocked: string[]
  flower: Flower
  cancel: () => void
  plant: (f: Flower) => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog ref={ref} onCancel={cancel} aria-label="씨앗 선택">
      <section className="florist">
        <Catalog
          unlocked={unlocked}
          selected={flower}
          choose={plant}
          back={cancel}
          confirmLabel="이 꽃으로 심기"
        />
      </section>
    </dialog>
  )
}
