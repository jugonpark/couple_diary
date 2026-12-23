import { Trees, Sailboat, Shell, Award, ChevronRight, Flag, Package, Star } from 'lucide-react'
import type { TripController } from '../main'
import { destinations, traveler } from '../game'
import { journey, journeys } from '../travel/trails'
import { artwork } from '../characters/paper'
import { species } from '../pair'
import '../styles/explorer.css'

const postcards = [
  { tone: 'park', detail: '연못 옆 숲길과 햇살 드는 벤치' },
  { tone: 'river', detail: '강변 나무길과 노을에 켜지는 다리' },
  { tone: 'beach', detail: '파도 소리를 따라 모닥불과 등대까지' },
] as const

export function Portrait({ trip }: { trip: TripController }) {
  const profile = trip.profiles[trip.diary.pair?.role ?? 0]
  return (
    <img
      className="traveler-face"
      alt=""
      src={trip.previews[species.indexOf(profile.species)] || artwork[profile.species]}
    />
  )
}
export function ParcelKey({ trip }: { trip: TripController }) {
  return (
    <button
      className="m-icon parcel-key"
      aria-label="소포함"
      title="소포함"
      onClick={() => trip.setModal('소포함')}
    >
      <Package />
      {trip.unopened > 0 && <span className="mail-count">{Math.min(99, trip.unopened)}</span>}
    </button>
  )
}
export function ProfileCard({ trip }: { trip: TripController }) {
  const pair = trip.diary.pair
  const role = pair?.role ?? 0
  const profile = trip.profiles[role]
  const Weather = trip.WeatherIcon
  const { level, progress } = traveler(trip.game)
  const titles = journeys.filter(
    (_, i) => journey(trip.diary.house, i).complete || (pair && journey(pair.house, i, role).complete),
  )
  return (
    <div className="passport">
      <div>
        <Portrait trip={trip} />
        <strong>
          {profile.nickname} · Lv.{level}
        </strong>
        <span>
          <Star size={16} fill="#ffcc62" />
          {trip.game.stars}
        </span>
      </div>
      <progress value={progress} max={50} aria-label="여행 레벨 경험치" />
      <p>다음 여행 레벨까지 {50 - progress} XP</p>
      {pair && <p>우리 공간 · 핑크별 {pair.pinkStars??0}개</p>}
      <div className="profile-sky">
        <Weather size={16} />
        {trip.season} · {trip.weather} ·{' '}
        {trip.period === 'night' ? '밤' : trip.period === 'dusk' ? '노을' : '낮'}
      </div>
      <div className="earned-titles">
        <Award size={16} />
        {titles.length ? titles.map((q) => q.title).join(' · ') : '첫 칭호는 여행 퀘스트를 마치면 받아요.'}
      </div>
    </div>
  )
}
export function JourneyList({ trip }: { trip: TripController }) {
  return (
    <div className="journey-list">
      <p>오늘 마음이 가는 곳으로 떠나요. 기념품은 걷다가 하나씩 발견해도 좋아요.</p>
      {journeys.map((_, stage) => {
        const q = journey(trip.diary.house, stage)
        const Landmark = [Trees, Sailboat, Shell][stage] ?? Flag
        return (
          <button type="button" key={stage} aria-label={['공원', '한강', '바닷가'][stage]} aria-description={postcards[stage].detail} data-scene={postcards[stage].tone} onClick={() => trip.travel(stage)}>
            <Landmark className="journey-illustration" size={26} aria-hidden />
            <span>
              <strong>{destinations[stage]}</strong>
              <small>{postcards[stage].detail}</small>
              <small className="journey-task">{q.objective} · <span aria-label={q.progress + '개 발견, 총 3개'}>{q.progress}/3</span></small>
            </span>
            <ChevronRight size={17} aria-hidden />
          </button>
        )
      })}
    </div>
  )
}
export function QuestKey({ trip, open }: { trip: TripController; open?: () => void }) {
  const stage = open ? trip.game.stage : trip.place
  const pair = trip.diary.walking ? trip.diary.pair : null
  const home = pair?.house ?? trip.diary.house
  const q = journey(home, stage, pair?.role ?? 0)
  const nearby = !open && trip.site && 'hint' in trip.site ? trip.site.labels[stage] : null
  const areaLabel = ['공원 산책', '한강 야경·낚시', '바닷가 탐색'][stage] ?? '산책 탐색'
  const foundCount = [3, 4, 5, 6, 7].filter((i) => !!home.marks?.[stage + '-' + i]).length
  return (
    <button
      className="m-secondary quest-key"
      aria-label={nearby ?? '여행 퀘스트'}
      onClick={open ?? (() => trip.setModal('산책 수첩'))}
    >
      {q.complete ? <Award size={17} /> : <Flag size={17} />}
      <span>{nearby ?? (open ? '퀘스트 · ' + q.name : areaLabel)}</span>
      <b>{nearby ? '발견!' : foundCount + '/5'}</b>
    </button>
  )
}
