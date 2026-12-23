import { useRef, useState, type ReactNode } from 'react'
import {
  BookHeart,
  Check,
  ChevronRight,
  ClipboardCheck,
  FlaskConical,
  Heart,
  HandHeart,
  Handshake,
  MessagesSquare,
  HeartHandshake,
  Gift,
  Music2,
  Footprints,
  Gamepad2,
  Armchair,
  Camera,
  Flower2,
  PersonStanding,
  Sparkles,
  Rabbit,
  Hand,
  MoonStar,
  Info,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { friendship, affectionLevel, destinations } from '../game'
import { Companion, CompanionMenu } from '../Companion'
import { DayLink } from '../SharedDay'
import { partnerBriefing } from '../partnerBriefing'
import { GiftNotice } from '../Keepsake'
import { plazas } from '../travel/nearby'
import { moments, type Moment } from '../moments'
import { species, type Pair } from '../pair'
import { artwork } from '../characters/paper'
import { Pin, Star, Tomato } from '../art'
import { WalkBar } from '../journal/WalkBar'
import { LayoutGrid, Images, HouseHeart } from 'lucide-react'
import { CareFan, Bond, Invitation } from '../Interaction'
import { CampDinnerHud, CampWorldHints } from '../cooking/CampDinnerUI'
import { publicRoom } from '../spaces'
import type { TripController } from '../main'
const momentIcons = {
  hug: HeartHandshake,
  talk: MessagesSquare,
  hold: Handshake,
  kiss: Heart,
  gift: Gift,
  dance: Music2,
  starlight: HandHeart,
  walk: Footprints,
  run: Rabbit,
  wave: Hand,
  sleep: MoonStar,
}
function MomentPicker({
  stories,
  play,
  pair,
  change,
  shop,
}: {
  play: (name: Moment) => void
  stories: ReactNode
  pair: Pair | null
  change: () => void
  shop: () => void
}) {
  const panel = useRef<HTMLDivElement>(null)
  return (
    <div className="moments">
      <button className="glass moment-launch" popoverTarget="moments">
        <HandHeart size={21} fill="#ffc8c3" />
        교감하기
      </button>
      <div ref={panel} id="moments" popover="auto" className="glass">
        <div className="flex items-center justify-between">
          <h2>{pair ? '함께할 동작 제안' : '우리 뭐 할까?'}</h2>
          <button aria-label="교감 메뉴 닫기" popoverTarget="moments" popoverTargetAction="hide">
            <X size={18} />
          </button>
        </div>
        {pair ? (
          <Bond pair={pair} />
        ) : (
          <p className="mt-1 text-sm">화면 속 친구를 누르면 직접 돌볼 수 있어요.</p>
        )}
        {stories}
        <div className="moment-grid">
          {(Object.keys(moments) as Moment[]).map((name) => {
            if (name === 'starlight' && (!pair || pair.bond.total < 3)) return null
            const Icon = momentIcons[name]
            return (
              <button
                key={name}
                disabled={!!pair && (!pair.partnerWalking || !!pair.moment || !!pair.proposal)}
                aria-label={moments[name]}
                onClick={() => {
                  panel.current?.hidePopover()
                  play(name)
                }}
              >
                <Icon size={19} />
                {moments[name]}
                {pair?.bond.today.includes(name) && <span className="earned">✓</span>}
              </button>
            )
          })}
        </div>
        <div className="moment-links">
          <button
            className="change-cast"
            onClick={() => {
              panel.current?.hidePopover()
              change()
            }}
          >
            <Rabbit size={18} />
            캐릭터 바꾸기
            <ChevronRight size={16} />
          </button>
          <button
            className="change-cast"
            onClick={() => {
              panel.current?.hidePopover()
              shop()
            }}
          >
            <i className="mini-hat" />
            별빛 잡화점
          </button>
        </div>
      </div>
    </div>
  )
}

const nearbyLabels = {
  release: ['손 놓기', Handshake],
  portrait: ['벤치 사진', Camera],
  bench: ['벤치로', Armchair],
  sit: ['앉기', Armchair],
  stand: ['일어나기', PersonStanding],
  garden: ['풀숲으로', Flower2],
  pick: ['식물 채집', Flower2],
  approach: ['다가가기', Footprints],
  hold: ['손잡기', Handshake],
  hug: ['포옹하기', HeartHandshake],
} as const

function PartnerVisit({trip}: {trip: TripController}) {
  const {diary,visitReason} = trip
  const [busy,setBusy] = useState(false)
  const [failed,setFailed] = useState(false)
  const pair=diary.pair
  const published=pair?.spaces?.published
  async function request(kind:'visit'|'publish'|'hide') {
    if (busy) return
    setBusy(true)
    setFailed(false)
    try {
      const space=kind==='publish' ? {kind, view: publicRoom(diary.house)} as const : {kind}
      const ok=await diary.command({action:'space',space})
      if (!ok) {
        setFailed(true)
        await diary.command({action:'sync'})
      } else if (kind==='visit' && document.getElementById('trip-menu')?.matches(':popover-open')) {
        trip.showPartner()
      }
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  return <section className="partner-visit">
    <button className="m-primary" disabled={busy||!!visitReason} aria-describedby="visit-note"
      onClick={()=>void request('visit')}><HouseHeart/>상대 집에 놀러가기</button>
    <p id="visit-note" role="status">{visitReason || (failed?'공개 상태를 다시 확인해 주세요.':
      '공개한 집과 마당만 구경해요. 함께 꾸미는 커플 집은 우리 공간에서 열어요.')}</p>
    {!trip.mobile && pair && !pair.invite && !pair.departed &&
      <details>
        <summary>내 집 공개 설정 · {published?'공개 중':'비공개'}</summary>
        <p>현재 집과 마당 꾸밈만 상대에게 공개해요. 변경 사항은 다시 공개할 때 반영돼요.</p>
        <button className="m-secondary" disabled={busy} onClick={()=>void request('publish')}>
          {published?'공개 배치 업데이트':'내 집 공개하기'}</button>
        {published && <button className="m-secondary" disabled={busy} onClick={()=>void request('hide')}>공개 취소</button>}
      </details>}
  </section>
}

export function TripMenu({ trip }: { trip: TripController }) {
  const {
    game,
    place,
    sound,
    modal,
    setModal,
    campMenuOpen,
    setCampMenuOpen,
    testsOpen,
    setTestsOpen,
    diary,
    baseTo,
    openHouse,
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
    takePortrait,
    world,
    message,
    send,
    running,
    toggleSound,
  } = trip
  const home = modal === '둘만의 집'
  function leave() {
    document.getElementById('trip-menu')?.hidePopover()
    if (home) {
      baseTo(false)
      diary.enterHome(null)
      setModal(null)
    }
  }
  return (
    <>
      <button className="more-key glass" aria-label="메뉴" popoverTarget="trip-menu">
        <LayoutGrid size={21} />
        메뉴
      </button>
      <div
        id="trip-menu"
        className="glass"
        popover="auto"
        onToggle={(e) => {
          if (e.currentTarget.matches(':popover-open')) e.currentTarget.scrollTop = 0
          else {
            setTestsOpen(false)
            setCampMenuOpen(false)
          }
        }}
      >
        <div className="tray-head">
          우리의 여행
          <button aria-label="메뉴 닫기" popoverTarget="trip-menu" popoverTargetAction="hide">
            <X size={19} />
          </button>
        </div>
        {home && trip.personal && <PartnerVisit trip={trip} />}
        <section>
          <h3>기록</h3>
          <div className="trip-grid">
            <button
              onClick={() => {
                diary.share(home ? !trip.personal : !!diary.pair)
                openDiary()
              }}
            >
              <BookHeart />
              다이어리
            </button>
            <button className="photo-key" onClick={() => setModal('사진첩')}>
              <Images />
              사진첩
            </button>
            <button onClick={() => setModal('산책 수첩')}>
              <Footprints />
              산책 수첩
            </button>
            <DayLink pair={diary.pair} open={openDay} />
            <button onClick={() => setModal('마음 성장일지')}>
              <HeartHandshake />
              마음 성장일지
            </button>
            <button onClick={() => setModal('우리 대화')}>
              <MessagesSquare />
              우리 대화
            </button>
          </div>
        </section>
        <section>
          <h3>함께 놀기</h3>
          <div className="trip-grid">
            <button
              onClick={() => {
                leave()
                requestAnimationFrame(() => document.getElementById('moments')?.showPopover())
              }}
            >
              <HandHeart />
              교감 동작
            </button>
            {!home&&<button onClick={()=>{leave();diary.setError('');trip.setPosing(true)}}><Camera/>포즈 사진</button>}
            <button onClick={() => openCampTarget({ kind: 'basket' })}>
              <Sparkles />
              협동 요리
            </button>
            <button
              onClick={() => {
                if (nearby.includes('portrait')) takePortrait()
                else {
                  setPortrait(null)
                  setModal('벤치 사진')
                }
              }}
            >
              <Camera />
              벤치 사진
            </button>
            {!together && (
              <button
                disabled={running}
                onClick={() => {
                  leave()
                  world.current?.select(pilot ?? 0)
                }}
              >
                <Gamepad2 />
                직접 이동
              </button>
            )}
            <button onClick={() => setModal('꽃바구니')}>
              <Flower2 />
              꽃바구니
            </button>
            <button onClick={() => (diary.token ? openDiary(true) : setModal('캐릭터 바꾸기'))}>
              <Rabbit />
              캐릭터 바꾸기
            </button>
          </div>
          <CampDinnerHud
            controller={campDinner}
            profiles={profiles}
            activeRole={activeCampRole}
            isPaired={Boolean(diary.pair)}
            open={campMenuOpen}
            setOpen={(open) => {
              if (open) setTestsOpen(false)
              setCampMenuOpen(open)
            }}
            onSwitchRole={switchCampRole}
            onOpen={openCampTarget}
          />
        </section>
        <section>
          <h3>우리 공간</h3>
          <div className="trip-grid">
            <button className="house-launch" onClick={() => openHouse(false)}>
              <HouseHeart />내 집
            </button>
            <button onClick={() => openHouse(true)}>
              <HeartHandshake />커플 집
            </button>
            <button
              onClick={() => {
                leave()
                enterGarden(home ? !trip.personal : !!diary.pair)
              }}
            >
              <Flower2 />
              정원
            </button>
            <button onClick={() => setModal('별빛 잡화점')}>
              <Star />
              별빛 잡화점
            </button>
            <button onClick={() => setModal('기념일 선물')}>
              <Gift />
              기념일 선물
            </button>
            <button onClick={() => setModal('소포함')}>
              <Gift />
              소포함
            </button>
            <button onClick={() => setModal('여행 안내')}>
              <Info />
              풍경 설정
            </button>
          </div>
        </section>
        {trip.mobile && (
          <div className="trip-grid">
            <button onClick={() => openDiary(true)}>
              <HeartHandshake />
              커플 공간
            </button>
            {!home && !together && (
              <button
                onClick={() => {
                  leave()
                  requestAnimationFrame(() => document.getElementById('routine')?.showPopover())
                }}
              >
                <Timer />
                오늘의 루틴
              </button>
            )}
            {diary.pair && !together && (
              <button
                onClick={() => {
                  leave()
                  diary.walk(true)
                }}
              >
                <Footprints />
                함께 산책
              </button>
            )}
          </div>
        )}
        <div className="menu-settings">
          <button
            className="sound-key"
            aria-label="보상 효과음"
            aria-pressed={sound}
            title="보상 효과음"
            onClick={toggleSound}
          >
            {sound ? <Volume2 /> : <VolumeX />}
            효과음
          </button>
          <div className="zoom glass flex">
            <button aria-label="축소" onClick={() => world.current?.adjust(-0.1)}>
              <Minus />
            </button>
            <button aria-label="기본 배율" onClick={() => world.current?.adjust(0)}>
              <Search />
            </button>
            <button aria-label="확대" onClick={() => world.current?.adjust(0.1)}>
              <Plus />
            </button>
          </div>
        </div>
        {new URLSearchParams(location.search).has('tools') && ['localhost','127.0.0.1','[::1]'].includes(location.hostname) && <div className="tests">
          <button
            type="button"
            className="tests-toggle"
            aria-label="테스트 도구"
            aria-expanded={testsOpen}
            onClick={() => {
              setCampMenuOpen(false)
              setTestsOpen((v) => !v)
            }}
          >
            <FlaskConical />
            테스트 도구
          </button>
          {testsOpen && (
            <div className="tests-panel glass" role="region" aria-label="테스트 도구">
              <button type="button" onClick={() => send({ type: 'test' })}>
                <FlaskConical />
                +25% 게이지 테스트
              </button>
              <button
                type="button"
                aria-pressed={game.short}
                disabled={running}
                title="모드를 바꾸면 타이머가 초기화돼요"
                onClick={() => send({ type: 'toggle' })}
              >
                <Timer />
                10초 타이머 모드
                <i />
              </button>
              {!together && (
                <div className="tests-stages" role="group" aria-label="여행지 바로 이동">
                  {destinations.map((dest, idx) => (
                    <button
                      key={dest}
                      type="button"
                      disabled={running}
                      aria-pressed={place === idx}
                      onClick={() => {
                        send({ type: 'visit', stage: idx })
                        setTestsOpen(false)
                      }}
                    >
                      {dest}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>}
      </div>
    </>
  )
}

import { TravelBar } from './MobileSpaces'
export function HudLayout({ trip }: { trip: TripController }) {
  const {
    game,
    place,
    warning,
    modal,
    setModal,
    campAnchorStore,
    campHover,
    campNearby,
    campMenuOpen,
    target,
    diary,
    openHouse,
    openDay,
    enterGarden,
    campDinner,
    together,
    pilot,
    nearby,
    writeFlowerNote,
    basket,
    activeCampRole,
    openCampTarget,
    profiles,
    friendKey,
    memories,
    growth,
    revisit,
    previews,
    openDiary,
    takePortrait,
    selfie,
    toast,
    muted,
    mute,
    snooze,
    careFor,
    manual,
    ask,
    season,
    weather,
    WeatherIcon,
    text,
    input,
    editing,
    edit,
    current,
    world,
    list,
    message,
    send,
    running,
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
  } = trip

  const [dismissedBriefing, setDismissedBriefing] = useState('')
  const briefing = !together && !modal ? partnerBriefing(diary.pair) : []
  const briefingKey = briefing.map((b) => b.id).join('|')
  const leadBriefing = briefingKey && dismissedBriefing !== briefingKey ? briefing[0] : null
  function openBriefing() {
    if (!leadBriefing) return
    setDismissedBriefing(briefingKey)
    if (leadBriefing.target === 'day') openDay()
    else if (leadBriefing.target === 'inbox') setModal('별빛 잡화점')
    else if (leadBriefing.target === 'garden') enterGarden(true)
    else if (leadBriefing.target === 'house') openHouse(true)
  }

  return (
    <>
      <CareFan
        target={target}
        name={profiles[target.index].nickname}
        game={game}
        friend={friendKey(target.index)}
        choose={(kind, level) => {
          if (!world.current?.respond(target.index, kind, level)) {
            message('동작이 끝나면 다시 불러 주세요.')
            return
          }
          const friend = friendKey(target.index)
          careFor((current) => ({
            ...current,
            [friend]: { kind, until: Date.now() + 90000 },
          }))
          const f = friendship(current.current, friend)
          if (f.done.includes(kind)) return
          send({ type: 'care', friend, kind })
          message(
            affectionLevel(f.total + 1) > level
              ? '친밀도 Lv.' + (level + 1) + ' · 더 가까워졌어요!'
              : profiles[target.index].nickname + ' · 친밀도 +1',
          )
        }}
      />
      {trip.mobile && !modal && !together && <TravelBar trip={trip} />}
      <div className="hud-shell">
        <div className="top-left">
          <button
            className="location glass flex items-center"
            aria-label="여행 안내"
            title="시간 · 계절 · 날씨 설정"
            onClick={() => setModal('여행 안내')}
          >
            <Pin />
            <div>
              <small>
                <WeatherIcon size={15} />
                {season} · {weather}
              </small>
              <h1>{destinations[place]}</h1>
            </div>
          </button>
          <div className="meter glass flex items-center" title={'다음 여행지 · ' + next}>
            <Heart className="heart" fill="#ff828b" stroke="#e66470" size={39} strokeWidth={1.7} />
            <div className="grow">
              <div className="flex justify-between items-center">
                <h2>추억 게이지</h2>
                <b>{game.gauge}%</b>
              </div>
              <div
                className="track"
                role="progressbar"
                aria-label="추억 게이지"
                aria-valuenow={game.gauge}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div style={{ width: game.gauge + '%' }} />
              </div>
            </div>
          </div>
        </div>
        <div className="top-right">
          <button
            className="counter glass flex items-center"
            aria-label={
              '별빛 잡화점 열기 · 별 조각 ' + game.stars + (unopened ? ' · 새 선물 ' + unopened + '개' : '')
            }
            title={unopened ? '선물함에 새 선물이 도착했어요!' : '별빛 잡화점 열기'}
            onClick={() => setModal('별빛 잡화점')}
          >
            <Star />
            <b>{game.stars}</b>
            {unopened > 0 && <small className="parcel-count">🎁 {unopened}</small>}
          </button>
          {!modal && <TripMenu trip={trip} />}
        </div>
        <div className="hud-feedback">
          {together && <Invitation diary={diary} />}
          {gift && giftNotice && (
            <GiftNotice gift={gift} open={() => setModal('기념일 선물')} later={() => snooze(giftKey)} />
          )}
          {leadBriefing && !(gift && giftNotice) && (
            <div className="companion glass gift-notice briefing-notice" data-briefing="1">
              <button onClick={openBriefing}>
                <Sparkles size={18} />
                <span>
                  <small>
                    짝꿍이 남긴 소식{briefing.length > 1 ? ` · 외 ${briefing.length - 1}건` : ''}
                  </small>
                  {leadBriefing.text}
                </span>
                <ChevronRight size={16} />
              </button>
              <button
                aria-label="짝꿍 소식 닫기"
                onClick={() => setDismissedBriefing(briefingKey)}
              >
                <X size={17} />
              </button>
            </div>
          )}
          <Companion
            key={together ? 'shared' : 'personal'}
            muted={muted}
            manual={manual}
            profiles={profiles}
            previews={previews}
            day={game.day}
            stage={place}
            pair={together}
            entries={memories}
            growth={growth}
            blocked={blocked || giftNotice}
            speak={(i, line) => world.current?.suggest(i, line) ?? false}
            play={date}
            read={revisit}
          />
          <div className="toast" role="status">
            {warning || toast}
          </div>
        </div>
        <div
          className="hud-context"
          id="near-travel"
          popover={trip.mobile && !together ? 'auto' : undefined}
          onClick={(e) => {
            if (e.currentTarget.matches(':popover-open') && (e.target as Element).closest('button'))
              e.currentTarget.hidePopover()
          }}
        >
          {trip.mobile && !together && (
            <span className="walk-hint" role="status">
              {trip.pilot === null ? '주변에서 할 일을 골라 보세요' : '방향키로 걷거나 주변 행동을 골라 보세요'}
            </span>
          )}
          {(nearby.length > 0 || site) && (
            <div className="near-actions glass" role="group" aria-label="주변 행동">
              {site && (
                <button className="ready" onClick={() => setModal('산책 수첩')}>
                  <Footprints size={16} />
                  {site.labels[place]}
                </button>
              )}
              {nearby
                .filter((a) => !site || !['garden', 'plaza'].includes(a))
                .map((action) => {
                  const [label, Icon] =
                    action === 'festival'
                      ? ([plazas[place].activity, Sparkles] as const)
                      : action === 'plaza'
                        ? ([plazas[place].name, Footprints] as const)
                        : nearbyLabels[action]
                  const walk = ['bench', 'garden', 'approach', 'plaza'].includes(action)
                  const key =
                    action === 'hug'
                      ? 'H'
                      : action === nearby.find((a) => ['sit', 'stand', 'pick', 'hold'].includes(a))
                        ? 'E'
                        : undefined
                  return (
                    <button
                      key={action}
                      data-near={action}
                      className={walk ? 'walk-to' : 'ready'}
                      aria-label={label}
                      aria-keyshortcuts={key}
                      onClick={() =>
                        action === 'portrait' ? takePortrait() : world.current?.perform(action)
                      }
                    >
                      <Icon size={18} />
                      {label}
                      {key && <kbd>{key}</kbd>}
                    </button>
                  )
                })}
            </div>
          )}
          {!together && pilot !== null && (
            <div className="drive glass" role="group" aria-label="직접 이동">
              <span title="방향키 또는 WASD로 걷기 · Shift로 달리기">
                <Gamepad2 size={20} />
                {running ? '집중 중' : '직접 이동'}
              </span>
              {profiles.map((p, i) => (
                <button
                  key={i}
                  disabled={running}
                  aria-label={i + 1 + '번 ' + p.nickname + ' 직접 이동'}
                  aria-pressed={pilot === i}
                  aria-keyshortcuts={String(i + 1)}
                  title={p.nickname + ' 선택 (' + (i + 1) + ')'}
                  onClick={() => {
                    world.current?.select(i === 0 ? 0 : 1)
                    message(
                      matchMedia('(pointer: coarse)').matches
                        ? '바닥을 누르거나 가고 싶은 곳을 고르세요.'
                        : '방향키 · WASD로 이동하고 가까이에서 행동을 골라요.',
                    )
                  }}
                >
                  <img
                    src={previews[species.indexOf(p.species)] || artwork[p.species]}
                    alt=""
                    draggable={false}
                  />
                  <b>{i + 1}</b>
                </button>
              ))}
              <button
                aria-pressed={pilot === null}
                aria-keyshortcuts="Escape"
                title="자동 동작으로 돌아가기 (Esc)"
                onClick={() => world.current?.select(null)}
              >
                <Sparkles size={15} />
                자동
              </button>
            </div>
          )}
          {together && (
            <WalkBar
              diary={diary}
              capture={nearby.includes('portrait') ? takePortrait : selfie}
              open={() => openDiary(true)}
            />
          )}
        </div>
        <div className="bottom-left">
          {!together && (
            <button className="routine-key glass" aria-label="오늘의 루틴" popoverTarget="routine">
              <ClipboardCheck size={19} />
              {running ? clock : '루틴'}
            </button>
          )}
        </div>
        <div className="bottom-right">
          <div className="right-dock glass">
            {!together && (
              <button
                className="pair-key"
                onClick={() => {
                  if (diary.pair) {
                    diary.share(true)
                    diary.walk(true)
                  } else openDiary(true)
                }}
              >
                <HeartHandshake size={23} />
                {diary.pair ? '함께 산책' : '함께하기'}
              </button>
            )}
            <button
              className="diary-launch glass"
              onClick={() => {
                diary.share(false)
                openDiary()
              }}
            >
              <BookHeart size={24} strokeWidth={2.2} color="#bf5766" fill="#ffc2bb" />
              다이어리
              <ChevronRight size={16} />
            </button>
            <MomentPicker
              stories={
                <>
                  <button
                    className="growth-launch"
                    aria-label="마음 성장일지"
                    onClick={() => {
                      document.getElementById('moments')?.hidePopover()
                      setModal('마음 성장일지')
                    }}
                  >
                    <BookHeart size={19} />
                    마음 성장일지 <span>{gift ? '🎁 기념일' : '기분과 취향'}</span>
                    <ChevronRight size={16} />
                  </button>
                  <CompanionMenu
                    muted={muted}
                    toggle={mute}
                    show={() => {
                      document.getElementById('moments')?.hidePopover()
                      snooze(giftKey)
                      if (running) message('집중이 끝나면 이야기해요.')
                      else ask((v) => v + 1)
                    }}
                  />
                  <button
                    className="growth-launch"
                    aria-label="꽃바구니 열기"
                    onClick={() => {
                      document.getElementById('moments')?.hidePopover()
                      diary.setError('')
                      writeFlowerNote('')
                      setModal('꽃바구니')
                    }}
                  >
                    <Flower2 size={18} />
                    꽃바구니{' '}
                    <span>
                      꽃 {basket.flowers} · 꽃다발 {basket.bouquets}
                    </span>
                    <ChevronRight size={16} />
                  </button>
                  <button
                    className="growth-launch"
                    onClick={() => {
                      document.getElementById('moments')?.hidePopover()
                      openHouse(true)
                    }}
                  >
                    <BookHeart size={18} />
                    커플 집<ChevronRight size={16} />
                  </button>
                </>
              }
              pair={together || null}
              shop={() => setModal('별빛 잡화점')}
              change={() => (diary.token ? openDiary(true) : setModal('캐릭터 바꾸기'))}
              play={(name) => {
                if (together)
                  void diary.command({
                    action: 'moment',
                    moment: name,
                    stage: together.stage,
                  })
                else if (!world.current?.play(name))
                  message(running ? '집중을 마치고 같이 놀아요.' : '잠시 후에 다시 눌러 주세요.')
              }}
            />
          </div>
        </div>
      </div>
      <aside
        id="routine"
        popover="auto"
        className="glass"
        onToggle={(e) => {
          if (!e.currentTarget.matches(':popover-open')) edit(false)
        }}
      >
        <div className="tray-head">
          오늘의 루틴
          <button aria-label="루틴 접기" popoverTarget="routine" popoverTargetAction="hide">
            <X size={19} />
          </button>
        </div>
        <div className="timer glass flex items-center justify-between">
          <div>
            <h2 className="flex items-center gap-2">
              <Tomato />
              {running ? '집중 중' : '집중 타이머'}
            </h2>
            <strong role="timer">{clock}</strong>
          </div>
          <div className="flex gap-2 items-center">
            <button
              className="play round"
              aria-label={running ? '일시정지' : '시작'}
              onClick={() => send({ type: running ? 'pause' : 'start' })}
            >
              {running ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
            </button>
            <button className="reset round" aria-label="초기화" onClick={() => send({ type: 'reset' })}>
              <RotateCcw />
            </button>
          </div>
        </div>
        {game.commands?.some(e=>e.kind==='finish') ? (
          <p role="status">집중 기록 저장됨 · 별 조각 확인 대기 중이에요. 연결되면 자동으로 다시 확인해요.</p>
        ) : game.focusId ? (
          <p role="status">{game.commands?.some(e=>'key' in e && e.key===game.focusId)
            ? '서버 확인 중 · 별 조각 적립은 아직 확정되지 않았어요.'
            : '서버 시작 확인 · 일시정지를 제외한 25분 후 적립돼요.'}</p>
        ) : game.focusResult && (
          <p role="status">{game.focusResult==='credited'?'집중 완료 · 별 조각 30개 적립됨':'집중 기록은 저장했어요. 서버에서 25분을 확인하지 못해 별 조각은 적립되지 않았어요.'}</p>
        )}
        <div className="todo glass">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2">
              <ClipboardCheck size={26} strokeWidth={2.2} fill="#a4dfc6" stroke="#498776" />
              오늘의 할 일
            </h2>
            <span>
              {done} / {game.todos.length}
            </span>
          </div>
          <div className="items" ref={list}>
            {game.todos.map((t) => (
              <div className="item flex items-center" key={t.id}>
                <label className="flex gap-3 items-center grow min-w-0">
                  <input
                    type="checkbox"
                    checked={t.done}
                    disabled={t.done}
                    onChange={() => send({ type: 'check', id: t.id })}
                  />
                  <i>{t.done && <Check size={16} strokeWidth={3} />}</i>
                  <span>{t.text}</span>
                </label>
                {!t.done && (
                  <button aria-label={t.text + ' 삭제'} onClick={() => send({ type: 'remove', id: t.id })}>
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            ))}
          </div>
          {editing ? (
            <form
              className="flex"
              onSubmit={(e) => {
                e.preventDefault()
                if (!text.trim()) return
                send({ type: 'add', text })
                input('')
                edit(false)
                requestAnimationFrame(() => {
                  if (list.current) list.current.scrollTop = list.current.scrollHeight
                })
              }}
            >
              <input
                aria-label="새 할 일"
                autoFocus
                placeholder="새 할 일을 적어 주세요"
                value={text}
                maxLength={60}
                onChange={(e) => input(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') edit(false)
                }}
              />
              <button aria-label="추가" disabled={!text.trim()}>
                <Check size={19} />
              </button>
              <button type="button" aria-label="취소" onClick={() => edit(false)}>
                <X size={18} />
              </button>
            </form>
          ) : (
            <button className="add" onClick={() => edit(true)}>
              <Plus size={17} strokeWidth={2.6} />할 일 추가
            </button>
          )}
        </div>
      </aside>
      {!modal && !campMenuOpen && (
        <CampWorldHints
          anchorStore={campAnchorStore}
          controller={campDinner}
          profiles={profiles}
          activeRole={activeCampRole}
          hovered={campHover}
          nearby={pilot !== null || together ? campNearby : null}
          onOpen={openCampTarget}
        />
      )}
    </>
  )
}
