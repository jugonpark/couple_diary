import { useState } from 'react'
import {
  Sun,
  House,
  BookOpen,
  Heart,
  Footprints,
  Luggage,
  Armchair,
  Leaf,
  Sprout,
  ChevronRight,
  Mail,
  Check,
  PenLine,
} from 'lucide-react'
import { validProfile, type Profiles } from '../pair'
import type { TripController } from '../main'
import { deviceKey } from '../account'
import { coupleDay } from '../coupleStatus'
import { traveler } from '../game'
import { Presence } from './Couple'
import { SkyKey } from './SkyBook'
import { artwork } from '../characters/paper'

export function NameEditor({ trip }: { trip: TripController }) {
  const pair = trip.personal ? null : trip.diary.pair
  const profiles = trip.personal ? trip.personalCast : trip.profiles
  const [names, setNames] = useState(() => profiles.map((p) => p.nickname))
  const [saving, wait] = useState(false)
  const [status, say] = useState('')
  const next: Profiles = [{ ...profiles[0] }, { ...profiles[1] }]
  next.forEach((p, i) => {
    if (!pair || i === pair.role) p.nickname = names[i].trim()
  })
  const valid = next.every(validProfile)
  return (
    <form
      className="book-names"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!valid || saving) return
        wait(true)
        try {
          const ok = pair
            ? await trip.diary.command({ action: 'profile', profile: next[pair.role] })
            : trip.saveCast(next)
          say(ok ? '이름을 저장했어요.' : '저장하지 못했어요. 다시 시도해 주세요.')
          if (ok) setNames(next.map((p) => p.nickname))
        } finally {
          wait(false)
        }
      }}
    >
      <b>
        <PenLine size={16} /> 닉네임 직접 설정
      </b>
      {next.map((p, i) =>
        pair && pair.role !== i ? null : (
          <label key={i}>
            <img src={artwork[p.species]} alt="" />
            <input
              aria-label={pair ? '내 닉네임' : i + 1 + '번째 닉네임'}
              required
              disabled={saving}
              value={names[i]}
              maxLength={12}
              onChange={(e) => {
                say('')
                setNames(names.map((n, j) => (i === j ? e.target.value : n)))
              }}
            />
            <small>{names[i].length}/12</small>
          </label>
        ),
      )}
      <div>
        <small role="status">
          {valid ? status || '한 글자부터 열두 글자까지' : '공백이나 특수 제어 문자는 제외해 주세요.'}
        </small>
        <button type="submit" className="m-secondary" disabled={!valid || saving}>
          <Check />
          이름 저장
        </button>
      </div>
    </form>
  )
}
type Props = { trip: TripController; profile: () => void }
export function BookTitle({ trip, profile }: Props) {
  const p = trip.diary.pair
  const days = p && !p.invite && !p.departed && coupleDay(p.life.tree?.date, p.serverNow)
  return (
    <button className="book-title explorer-key space-name" aria-label="내 프로필과 상태" onClick={profile}>
      <strong>
        {trip.personal ? <span>{trip.personalCast[0].nickname}</span> : <>
          <span>{trip.profiles[0].nickname}</span>
          <Heart size={19} />
          <span>{trip.profiles[1].nickname}</span>
        </>}
      </strong>
      <small>
        <Presence d={trip.diary} />
        {trip.personal ? '내 집' : '커플 집'} ·{' '}
        {days
          ? '함께한 지 ' + days + '일'
          : p && !p.invite && !p.departed
            ? p.online
              ? '함께 접속 중'
              : '오프라인'
            : 'Lv.' + traveler(trip.game).level}
      </small>
    </button>
  )
}
export function BookDock({
  trip,
  profile,
  edit,
  stroll,
  disabled,
  quests,
  travel,
  chat,
}: Props & {
  edit: () => void
  stroll: () => void
  disabled: boolean
  quests: () => void
  travel: () => void
  chat: () => void
}) {
  const d = trip.diary,
    p = d.pair
  const [walk, focus] = useState(false)
  const guideKey = deviceKey('trip-welcome-v1')
  const [dismissed, dismiss] = useState(() => {
    try {
      return localStorage.getItem(guideKey) === 'done'
    } catch {
      return false
    }
  })
  function finishGuide() {
    dismiss(true)
    try {
      localStorage.setItem(guideKey, 'done')
    } catch {
      /* The guide stays closed for this visit. */
    }
  }
  const welcome = !dismissed && !d.token && !d.personal.length && !trip.game.photos.length
  const last = p && !p.departed && !p.invite ? p.house.messages?.at(-1) : undefined
  const note = last && p && last.author !== p.role ? last : null
  return (
    <>
      <div className="book-horizon" hidden={walk} />
      <div className="book-tools" hidden={walk}>
        <div className="book-actions">
          <button className="m-secondary" aria-label="집 꾸미기" onClick={edit}>
            <Armchair />집 꾸미기
          </button>
          <button className="m-primary" aria-label="집 앞으로 외출" disabled={disabled} onClick={stroll}>
            <Leaf />
            마당으로
          </button>
        </div>
        <div className="book-note" data-letter={!!note}>
          {welcome ? (
            <>
              <button
                className="m-secondary"
                onClick={() => {
                  finishGuide()
                  trip.openDiary(true)
                }}
              >
                <Heart aria-hidden="true" />
                <span>둘만의 방 만들기 · 초대받기</span>
              </button>
              <button className="m-secondary welcome-close" aria-label="시작 안내 닫기" onClick={finishGuide}>
                닫기
              </button>
            </>
          ) : note ? (
            <button className="m-secondary" onClick={chat}>
              <Mail />
              <span>
                <small>{p?.profiles[note.author].nickname}의 대화</small>
                {note.text}
              </span>
              <ChevronRight />
            </button>
          ) : (
            <button className="m-secondary" onClick={() => focus(true)}>
              <Footprints />
              <span>바닥을 눌러 걸어 볼까요?</span>
              <ChevronRight />
            </button>
          )}
          {p?.rewards && <SkyKey diary={d} spot="notice" />}
        </div>
      </div>
      <nav className="book-tabs" aria-label="주요 화면">
        <button
          className="m-secondary"
          aria-current="page"
          aria-label={walk ? '산책 모드 끝내기' : '우리집'}
          onClick={() => focus(!walk)}
        >
          {walk ? <Footprints /> : <House />}
          {walk ? '돌아가기' : '우리집'}
        </button>
        <button className="m-secondary" aria-label="오늘" onClick={quests}>
          <Sun />
          오늘
        </button>
        <button className="m-secondary" aria-label="여행 떠나기" onClick={travel}>
          <Luggage />
          여행
        </button>
        <button
          className="m-secondary"
          aria-label="내 다이어리"
          onClick={() => {
            d.share(false)
            trip.openDiary()
          }}
        >
          <BookOpen />
          기록
        </button>
        <button className="m-secondary" onClick={profile}>
          <Heart />
          우리
        </button>
      </nav>
    </>
  )
}
export function TodayCard({ trip }: { trip: TripController }) {
  const p = trip.diary.pair
  const q = p && !p.invite && !p.departed ? p.daily.today : null
  return (
    <div className="book-today">
      <time>
        {new Date(q ? q.day.replaceAll('.', '-') + 'T12:00:00' : trip.now).toLocaleDateString('ko-KR', {
          month: 'long',
          day: 'numeric',
          weekday: 'long',
        })}
      </time>
      <div className="book-letter">
        <div className="book-picture" aria-hidden />
        <small>✦　오늘의 질문　✦</small>
        <h3>{q?.prompt ?? '우리의 첫 질문을 열어 볼까요?'}</h3>
        <button className="m-secondary" onClick={trip.openDay}>
          {q?.memory ? '두 사람의 답 보기' : q?.mine ? '내 답변 보기' : q ? '답장 쓰기' : '함께한 하루 열기'}
        </button>
      </div>
      <h3>함께할 일</h3>
      <SkyKey diary={trip.diary} spot="profile" />
      <button
        className="m-secondary"
        onClick={() => {
          trip.setModal(null)
          trip.enterGarden(!!q)
        }}
      >
        <Sprout />
        정원에 물 주러 가기
        <ChevronRight />
      </button>
    </div>
  )
}
