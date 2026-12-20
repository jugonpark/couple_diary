import { NatureBook } from './components/NatureBook'
import { useState, useEffect } from 'react'
import { Talk, Presence, Unread } from './components/Couple'
import {
  MapPinned,
  MessageCircleHeart,
  Footprints,
  TicketCheck,
  LockKeyhole,
  ChevronRight,
  Shell,
  Flower2,
  Waves,
  BookHeart,
  HeartHandshake,
} from 'lucide-react'
import type { DiaryState } from './journal/useDiary'
import { IslandHunt } from './components/IslandHunt'
import { sites, stamps, nearbySite, journey, discoveries, fishing } from './travel/trails'
import { destinations, traveler } from './game'
import { Portrait, ParcelKey, ProfileCard, JourneyList } from './components/Explorer'
import type { TripController } from './main'
import { Sheet } from './components/MobileSpaces'
import type { Point } from './pair'
import './life.css'

export { Talk } from './components/Couple'
export function LifeBar({
  controller,
  map,
  show,
  d,
  open,
  trip,
}: {
  d: DiaryState
  controller: TripController
  open: (key: 'diary' | 'pair' | 'day' | 'garden' | 'talk') => void
  trip: (stage: number) => void
  map: boolean
  show: (value: boolean) => void
}) {
  const p = d.pair
  const [profile, showProfile] = useState(false)
  const last = p?.house.messages?.at(-1)
  const home = d.atHome === 'shared' && p ? p.house : d.house
  const count = stamps(home)
  return (
    <>
      {!controller.mobile && profile && (
        <Sheet title="내 프로필 · 여행 퀘스트" close={() => showProfile(false)}>
          <ProfileCard trip={controller} />
          <JourneyList trip={controller} />
        </Sheet>
      )}
      <nav className="life-bar">
        {!controller.mobile && (
          <>
            <button aria-label="내 프로필과 여행 퀘스트" onClick={() => showProfile(true)}>
              <Portrait trip={controller} />
              Lv.{traveler(controller.game).level}
            </button>
            <ParcelKey trip={controller} />
          </>
        )}
        <button onClick={() => open('pair')}>
          <HeartHandshake />
          {p ? '커플 공간' : '함께하기'}
        </button>
        {p && !p.invite && !p.departed && (
          <button popoverTarget="home-chat" aria-label="대화" className="desk-chat">
            <MessageCircleHeart />
            대화
            <Presence d={d} />
            <Unread d={d} />
          </button>
        )}
        <button onClick={() => open('diary')}>
          <BookHeart />
          다이어리
        </button>
        <button onClick={() => open('garden')}>
          <Flower2 />
          정원
        </button>
        <button aria-expanded={map} onClick={() => show(!map)}>
          <MapPinned />
          외출
        </button>
      </nav>
      {!controller.mobile && p && !p.invite && !p.departed && (
        <div popover="auto" id="home-chat">
          <div className="chat-top">
            우리 대화<button popoverTarget="home-chat">접기</button>
          </div>
          <Talk d={d} />
        </div>
      )}
      {map ? (
        <div className="life-map">
          <b>어디로 떠날까요? · 도장 {count}개</b>
          {destinations.map((name, i) => {
            const Icon = [Flower2, Waves, Shell][i]
            return (
              <button key={name} onClick={() => trip(i)}>
                <Icon />
                <span>
                  {name}
                  <small>
                    {sites.map((s, j) => (home.marks?.[i + '-' + j] ? '✓ ' : '') + s.labels[i]).join(' · ')}
                  </small>
                </span>
                <ChevronRight />
              </button>
            )
          })}
          <small>
            혼자서도 한 곳에 한 개씩 모아요. 둘이 같은 곳을 찾으면 보너스 한 개가 더 생겨요. 도장 1개와 3개에
            길이 더 열려요. 외출 후 메뉴 → 산책 수첩에서 길을 찾으세요. 모은 기념품은 거실 창가에 놓여요.
          </small>
        </div>
      ) : (
        <div className="life-preview">
          <button onClick={() => open('day')}>
            <TicketCheck size={17} />
            함께한 하루
            <ChevronRight size={16} />
          </button>
          {last && p && !p.departed ? (
            <button popoverTarget="home-chat">
              {p.profiles[last.author].nickname}　{last.text}
            </button>
          ) : (
            <span>바닥을 눌러 걷거나 방향키로 움직여요. 가구를 누르면 사용해요.</span>
          )}
        </div>
      )}
    </>
  )
}

export function TrailGuide({
  d,
  stage,
  position,
  go,
}: {
  d: DiaryState
  stage: number
  position: () => { stage: number; point: Point } | undefined
  go: (p: Point) => boolean
}) {
  const pair = d.walking ? d.pair : null
  const home = pair?.house ?? d.house
  const count = stamps(home)
  const location = position()
  const near =
    location?.stage === stage ? sites.findIndex((_, i) => nearbySite(stage, i, location.point)) : -1
  const [msg, say] = useState('')
  const [busy, wait] = useState(false)
  const role = pair?.role ?? 0
  const quest = journey(home, stage, role)
  const [spot, updateSpot] = useState(() =>
    discoveries.findIndex(
      (_, j) => location?.stage === stage && nearbySite(stage, j + fishing, location.point),
    ),
  )
  const [explore, tab] = useState<boolean|'book'>(spot >= 0)
  useEffect(() => {
    const id = window.setInterval(() => {
      const pos = position()
      updateSpot(
        discoveries.findIndex((_, j) => pos?.stage === stage && nearbySite(stage, j + fishing, pos.point)),
      )
    }, 250)
    return () => window.clearInterval(id)
  }, [stage, position])
  return (
    <div className="trail-guide">
      <b>
        <Footprints size={20} />
        {destinations[stage]} · 도장 {count}개
      </b>
      <div className="hunt-tabs">
        <button aria-pressed={!explore} onClick={() => tab(false)}>
          여행 퀘스트
        </button>
        <button aria-pressed={explore==='book'} onClick={()=>tab('book')}>생물 도감</button>
        <button aria-pressed={explore===true} onClick={() => tab(true)}>
          섬 탐험 · {discoveries.filter((_, i) => home.marks?.[stage + '-' + (i + fishing)]).length}/5
        </button>
      </div>
      {explore==='book' ? <NatureBook home={home} role={role} now={pair?.serverNow??Date.now()} stage={stage}/> : explore ? (
        <IslandHunt d={d} stage={stage} spot={spot} position={position} go={go} />
      ) : (
        <>
          <div className="quest-story" role="status">
            <small>
              {quest.complete ? '퀘스트 완료' : '여행 퀘스트'} · {quest.progress}/3
            </small>
            <h3>{quest.name}</h3>
            <div>{quest.objective}</div>
            {!quest.complete && <small>완료 칭호 · {quest.title}</small>}
          </div>
          <p>장소를 누르면 걸어가요. 도착한 뒤 한 번 더 눌러 기념품을 다이어리에 남겨요.</p>
          {sites.map((s, i) => {
            const mark = home.marks?.[stage + '-' + i] ?? 0
            const done = quest.done[i]
            const locked = count < s.need
            return (
              <button
                key={i}
                disabled={busy || locked}
                data-ready={near === i}
                onClick={async () => {
                  say('')
                  if (near !== i) {
                    if (!go(s.point)) say('이동 중인 장면이나 교감이 끝나면 다시 눌러 주세요.')
                    return
                  }
                  if (done) {
                    say(s.finds[stage] + ' · 이미 다이어리에 남겼어요.')
                    return
                  }
                  wait(true)
                  const change = { type: 'collect' as const, stage, site: i }
                  const ok = pair
                    ? await d.command({ action: 'house', houseChange: change })
                    : await d.household(change, 0)
                  if (ok) {
                    say(s.finds[stage] + ' · ' + (pair ? '우리' : '내') + ' 달력에 남겼어요! 별 조각 +10')
                  }
                  wait(false)
                }}
              >
                {locked ? <LockKeyhole /> : <MapPinned />}
                <span>
                  {s.labels[stage]}
                  <small>
                    {done
                      ? s.finds[stage] + (mark === 3 ? ' · 둘이 완성' : ' · 획득')
                      : mark
                        ? '상대가 먼저 찾았어요 · 함께 완성하면 +2'
                        : '새 기념품 · +1'}
                  </small>
                </span>
                <strong>
                  {locked ? '도장 ' + s.need + '개' : near === i ? (done ? '보기' : '수집') : '가보기'}
                </strong>
              </button>
            )
          })}
          <p role="status">{d.error || msg || '도장 1개로 두 번째 길, 3개로 등대까지 열려요.'}</p>
        </>
      )}
    </div>
  )
}
