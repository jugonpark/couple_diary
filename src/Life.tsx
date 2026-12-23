import { NatureBook } from './components/NatureBook'
import { useState, useEffect } from 'react'
import { Talk, Presence, Unread } from './components/Couple'
import {
  MapPinned,
  MessageCircleHeart,
  Footprints,
  TicketCheck,
  ChevronRight,
  Shell,
  Flower2,
  Waves,
  BookHeart,
  HeartHandshake,
} from 'lucide-react'
import type { DiaryState } from './journal/useDiary'
import { IslandHunt } from './components/IslandHunt'
import { sites, stamps, nearbySite, discoveries, fishing } from './travel/trails'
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
  const location = position()
  const near =
    location?.stage === stage ? sites.findIndex((_, i) => nearbySite(stage, i, location.point)) : -1
  const [msg, say] = useState('')
  const role = pair?.role ?? 0
  const [spot, updateSpot] = useState(() =>
    discoveries.findIndex(
      (_, j) => location?.stage === stage && nearbySite(stage, j + fishing, location.point),
    ),
  )
  // Default to live exploration (fishing pier + random shoreline foraging) instead of the legacy locked checklist.
  const [explore, tab] = useState<boolean | 'book'>(true)
  useEffect(() => {
    const id = window.setInterval(() => {
      const pos = position()
      updateSpot(
        discoveries.findIndex((_, j) => pos?.stage === stage && nearbySite(stage, j + fishing, pos.point)),
      )
    }, 250)
    return () => window.clearInterval(id)
  }, [stage, position])
  const landmarkName = ['반딧불이 등불', '도심 야경 망원경', '등대 전망대'][stage] ?? '전망대'
  const landmarkHint = [
    '저녁이 되면 공원 남쪽 나무 등불에 따뜻한 빛이 들어와요.',
    '밤이 되면 한강 건너 도심 야경과 강물 반사를 망원경 앞에서 감상해 보세요.',
    '밤이 되면 해변 등대가 불빛을 비추며 파도를 밝혀요.',
  ][stage]
  const exploreDone = discoveries.filter((_, i) => home.marks?.[stage + '-' + (i + fishing)]).length
  return (
    <div className="trail-guide">
      <b>
        <Footprints size={20} />
        {destinations[stage]}
      </b>
      <div className="hunt-tabs">
        <button aria-pressed={explore === true} onClick={() => tab(true)}>
          탐색 · 낚시 ({exploreDone}/5)
        </button>
        <button aria-pressed={explore === 'book'} onClick={() => tab('book')}>
          생물 도감
        </button>
        <button aria-pressed={!explore} onClick={() => tab(false)}>
          명소 기록
        </button>
      </div>
      {explore === 'book' ? (
        <NatureBook home={home} role={role} now={pair?.serverNow ?? Date.now()} stage={stage} />
      ) : explore ? (
        <IslandHunt d={d} stage={stage} spot={spot} position={position} go={go} />
      ) : (
        <>
          <div className="quest-story" role="status">
            <small>이곳의 명소 · 감상 포인트</small>
            <h3>{landmarkName}</h3>
            <div>{landmarkHint}</div>
            <small>산책 중 들러 추억을 남기거나 사진을 찍어 보세요.</small>
          </div>
          <button
            data-ready={near === 2}
            onClick={() => {
              say('')
              if (!go(sites[2].point)) say('이동 중인 장면이나 교감이 끝나면 다시 눌러 주세요.')
              else say(landmarkName + ' 앞으로 걸어가요.')
            }}
          >
            <MapPinned />
            <span>
              {landmarkName} 앞으로 가기
              <small>이 공간의 대표 랜드마크로 바로 이동해요</small>
            </span>
            <strong>{near === 2 ? '도착' : '가보기'}</strong>
          </button>
          <p role="status">{d.error || msg || '억지 수집 대신, 걸으며 낚시·자연 채집·야경 감상을 즐겨 보세요.'}</p>
        </>
      )}
    </div>
  )
}
