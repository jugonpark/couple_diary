import { useState, useRef, useEffect, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { Bell, Stars, Orbit, Medal, MoonStar, Sparkles, Power, X, Check } from 'lucide-react'
import { charts, medals, upcoming } from '../travel/skyBook'
import { eventFor, periodOf, calendar } from '../travel/celestial'
import { motif } from '../home/skyLamp'
import type { DiaryState } from '../journal/useDiary'
import '../styles/skyBook.css'
const key = 'our-trip-sky-reminder'
function subscribe(refresh: () => void) {
  window.addEventListener('storage', refresh)
  window.addEventListener(key, refresh)
  return () => {
    window.removeEventListener('storage', refresh)
    window.removeEventListener(key, refresh)
  }
}
function Mini({ id }: { id: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!.getContext('2d')!
    c.clearRect(0, 0, 160, 160)
    motif(c, id, 80, 80, 46)
  }, [id])
  return <canvas aria-hidden ref={ref} width="160" height="160" />
}
export function SkyKey({
  diary,
  spot,
  current,
}: {
  diary: DiaryState
  spot: 'notice' | 'desktop' | 'deck' | 'profile'
  current?: string
}) {
  const [open, show] = useState(false)
  const limit = useSyncExternalStore(subscribe, () => Number(localStorage.getItem(key) ?? 14))
  const pass = diary.pair?.rewards
  if (!pass) return null
  const next = upcoming(pass.day)
  const alert =
    limit && next && next.days <= limit
      ? (next.days ? 'D-' + next.days : '오늘') + ' · ' + next.event.title
      : ''
  const deck = spot === 'deck'
  const added = current && pass.collection?.some((e) => e.event === current)
  const text = deck
    ? added
      ? '수집 완료 · 우리 별빛 도감'
      : '둘이 보면 자동 수집 · 도감'
    : spot === 'profile'
      ? '별빛 도감 · 무드등'
      : alert || '별빛 도감'
  return (
    <>
      <button
        className={'sky-key m-secondary sky-' + spot}
        onClick={() => show(true)}
        aria-label={'별빛 도감 열기 · ' + text}
      >
        {added ? <Check /> : alert && !deck ? <Bell /> : <MoonStar />}
        <span aria-live="polite">{text}</span>
      </button>
      {open && createPortal(<Book diary={diary} limit={limit} close={() => show(false)} />, document.body)}
    </>
  )
}
function Book({ diary, limit, close }: { diary: DiaryState; limit: number; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const pass = diary.pair!.rewards!,
    book = pass.collection ?? [],
    stars = pass.discoveries ?? []
  const [stellar, tab] = useState(
    () => !!charts.find((s) => s.id === pass.projection) || (!book.length && !!stars.length),
  )
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  const next = upcoming(pass.day)
  const badges = medals(book, stars)
  const events = book.flatMap((r) => {
    const e = eventFor(r.event)
    return e
      ? [{ id: e.day, name: e.title, info: r.day.replaceAll('-', '.') + ' · ' + periodOf(e, r.day) }]
      : []
  })
  const found = charts
    .filter((s) => stars.some((d) => d.id === s.id))
    .map((s) => ({
      id: s.id,
      name: s.name,
      info: stars.filter((d) => d.id === s.id).length === 2 ? '둘이 찾았어요' : '한 명이 발견했어요',
    }))
  const active = [...events, ...found].find((e) => e.id === pass.projection)
  async function light(item: string) {
    setBusy(true)
    try {
      await diary.command({ action: 'skyLamp', item })
    } finally {
      setBusy(false)
    }
  }
  const items = stellar ? found : events
  return (
    <dialog
      className="sky-book"
      aria-label="우리 별빛 도감"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <header>
        <Stars />
        <h2>우리 별빛 도감</h2>
        <button aria-label="도감 닫기" onClick={close}>
          <X />
        </button>
      </header>
      <section>
        <div className="sky-next">
          {next && (
            <>
              <Mini id={next.event.day} />
              <div>
                <small>
                  서울 기준 · {next.event.day.replaceAll('-', '.')} {next.days ? 'D-' + next.days : '오늘'}
                </small>
                <strong>{next.event.title}</strong>
              </div>
            </>
          )}
          <label>
            <Bell size={16} /> 집 화면 알림
            <select
              aria-label="천문 이벤트 미리 알림"
              value={limit}
              onChange={(e) => {
                localStorage.setItem(key, e.target.value)
                window.dispatchEvent(new Event(key))
              }}
            >
              {[14, 7, 3, 1, 0].map((n) => (
                <option value={n} key={n}>
                  {n ? n + '일 전부터' : '알림 끄기'}
                </option>
              ))}
            </select>
          </label>
        </div>
        <h3>
          기념 배지{' '}
          <small>
            {badges.filter((b) => b.count >= b.goal).length} / {badges.length}
          </small>
        </h3>
        <div className="sky-medals">
          {badges.map((b, i) => {
            const Icon = [Medal, Orbit, MoonStar, Sparkles][i]
            const earned = b.count >= b.goal
            return (
              <div key={b.name} data-earned={earned}>
                <Icon />
                <b>{b.name}</b>
                <small>
                  {b.hint} {earned ? '✓' : b.count + '/' + b.goal}
                </small>
              </div>
            )
          })}
        </div>
        <h3>
          집 천장 무드등{' '}
          {active && (
            <button disabled={busy} onClick={() => light('')}>
              <Power size={15} />
              끄기
            </button>
          )}
        </h3>
        <p role="status">
          {active ? active.name + ' · 둘의 집에 비추고 있어요' : '모은 별빛을 골라 둘의 집에 비춰 보세요.'}
        </p>
        {diary.error && <p role="alert">{diary.error}</p>}
        <nav>
          {[
            '천체 ' + events.length + '/' + calendar.length,
            '별자리 ' + found.length + '/' + charts.length,
          ].map((t, i) => (
            <button key={i} aria-pressed={stellar === !!i} onClick={() => tab(!!i)}>
              {t}
            </button>
          ))}
        </nav>
        {items.map((e) => (
          <button
            className="sky-item"
            key={e.id}
            aria-pressed={active === e}
            disabled={busy}
            onClick={() => light(active === e ? '' : e.id)}
          >
            <Mini id={e.id} />
            <span>
              {e.name}
              <small>{e.info}</small>
            </span>
            <b>{active === e ? '투영 중' : '비추기'}</b>
          </button>
        ))}
        <footer>
          {stellar
            ? '등대섬 전망대 망원경으로 별자리를 찾으면 여기에 모여요.'
            : '등대섬 전망대에서 둘이 천문 달력의 같은 현상을 열면 모여요. 미리 본 현상도 당일에 다시 만나면 당일 기록으로 바뀌어요.'}
        </footer>
      </section>
    </dialog>
  )
}
