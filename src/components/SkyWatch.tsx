import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { ChevronLeft, BookHeart, Compass, Heart, Telescope, Stars, Check } from 'lucide-react'
import type { DiaryState } from '../journal/useDiary'
import { skies, skySeason, seasons, oldStars, focused, distance, type Season, type Aim } from '../travel/starAtlas'
import { skyEvents } from '../travel/skyEvents'
import '../styles/skyWatch.css'

const dust = Array.from({ length: 900 }, (_, i) => (
  <circle
    key={i}
    cx={((i * 237.37) % 1300) - 170}
    cy={((i * i * 1.59 + i * 39.2) % 1050) - 180}
    r={i % 13 === 0 ? 1.6 : (i % 3) * 0.32 + 0.48}
    opacity={0.25 + (i % 9) * 0.075}
  />
))
const nearby = (s: Aim) => ({ x: s.x - 67, y: s.y + 42 })
function clamp({ x, y }: Aim) {
  return { x: Math.max(0, Math.min(960, x)), y: Math.max(0, Math.min(690, y)) }
}
type Star = (typeof skies)[Season][number]
function Figure({ star, lit }: { star: Star; lit: boolean }) {
  const dots = Array.from(new Set(star.lines.join(' ').split(' ')))
  return (
    <g fill={lit ? '#fff3be' : '#e7e6ff'}>
      {star.lines.map((line, i) => (
        <polyline
          key={i}
          points={line}
          fill="none"
          stroke={lit ? '#ffdd91' : '#c4bef5'}
          strokeOpacity={lit ? 0.95 : 0.35}
          strokeWidth={lit ? 1.8 : 1.2}
          strokeDasharray={lit ? undefined : '4 5'}
        />
      ))}
      {dots.map((p, i) => {
        const [x, y] = p.split(',').map(Number)
        return (
          <g key={p} transform={'translate(' + x + ' ' + y + ')'}>
            <circle r={i % 3 ? 7 : 11} fill="url(#pointHalo)" />
            {i % 3 === 0 ? <path d="M0 -8 L1.8 -2 7 0 1.8 2 0 8 -1.8 2 -7 0 -1.8 -2Z" /> : <circle r={2.4} />}
          </g>
        )
      })}
    </g>
  )
}
export function SkyWatch({ diary, close }: { diary: DiaryState; close: () => void }) {
  const pair = diary.pair!,
    records = pair.rewards?.discoveries ?? []
  const day = pair.rewards!.day,
    season = skySeason(day),
    atlas = skies[season],
    events = skyEvents(day)
  const [page, turn] = useState<Season>(season)
  const archive = Object.entries(oldStars).filter(([id]) => records.some((r) => r.id === id))
  const seen = (s: Star) => records.filter((r) => r.id === s.id)
  const mine = (s: Star) => seen(s).some((r) => r.role === pair.role)
  const shared = (s: Season) => skies[s].filter((s) => seen(s).length === 2).length
  const total = atlas.filter((s) => seen(s).length).length
  const ref = useRef<HTMLDialogElement>(null)
  const [book, open] = useState(false)
  const [aim, move] = useState(() => nearby(atlas.find((s) => !mine(s)) ?? atlas[0]))
  const [busy, wait] = useState(false)
  const drag = useRef<{ start: Aim; origin: Aim; scale: number; id: number } | null>(null)
  const star = focused(aim, day)
  const nearest = atlas.reduce((a, b) => (distance(a, aim) < distance(b, aim) ? a : b))
  const bearing = Math.atan2(nearest.y - aim.y, nearest.x - aim.x)
  const far = distance(nearest, aim) > 120
  const saved = star && mine(star)
  const next = atlas.find((s) => !mine(s))
  function go(s: Star) {
    move(mine(s) ? s : nearby(s))
    open(false)
  }
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  function start(e: PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary || busy) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = {
      id: e.pointerId,
      origin: aim,
      start: { x: e.clientX, y: e.clientY },
      scale: 340 / e.currentTarget.getBoundingClientRect().width,
    }
  }
  function pan(e: PointerEvent<SVGSVGElement>, end = false) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.start.x,
      dy = e.clientY - d.start.y
    if (end) drag.current = null
    if (end && Math.hypot(dx, dy) < 6) {
      const box = e.currentTarget.getBoundingClientRect()
      move(
        clamp({
          x: d.origin.x + (e.clientX - box.left) * d.scale - 170,
          y: d.origin.y + (e.clientY - box.top) * d.scale - 170,
        }),
      )
    } else move(clamp({ x: d.origin.x - dx * d.scale, y: d.origin.y - dy * d.scale }))
  }
  async function collect() {
    if (!star || busy) return
    wait(true)
    try {
      if (await diary.command({ action: 'discoverStar', starId: star.id, skyAim: { x: aim.x, y: aim.y } }))
        move(star)
    } finally {
      wait(false)
    }
  }
  return (
    <dialog
      ref={ref}
      className="sky-watch"
      aria-label="별빛 망원경"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) book ? open(false) : close()
      }}
      onKeyDown={(e) => {
        if (book || busy) return
        const dir = (
          { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] } as Record<
            string,
            number[]
          >
        )[e.key]
        if (dir) {
          e.preventDefault()
          move((a) => clamp({ x: a.x + dir[0] * 18, y: a.y + dir[1] * 18 }))
        }
      }}
    >
      <div className="watch-wrap">
        <div className="watch-nav">
          <button
            disabled={busy}
            aria-label={book ? '관측으로' : '전망대로'}
            onClick={() => (book ? open(false) : close())}
          >
            <ChevronLeft size={22} />
          </button>
          <strong>{book ? '우리 별자리 도감' : '별빛 망원경'}</strong>
          <button disabled={busy} onClick={() => open(!book)}>
            {book ? (
              <>
                <Telescope size={17} />
                관측
              </>
            ) : (
              <>
                <BookHeart size={17} />
                도감 {total}/{atlas.length}
              </>
            )}
          </button>
        </div>
        <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
          <defs>
            <linearGradient id="meteorTail">
              <stop stopColor="#fff6bd" />
              <stop offset="1" stopColor="#ffefdb" stopOpacity="0" />
            </linearGradient>
            <radialGradient id="pointHalo">
              <stop stopColor="#fff4cf" stopOpacity=".8" />
              <stop offset="1" stopColor="#ffbc6e" stopOpacity="0" />
            </radialGradient>
          </defs>
        </svg>
        {book ? (
          <div className="atlas-page">
            <div className="watch-summary">
              <Heart size={17} fill="currentColor" /> {page} · 함께 발견 {shared(page)} / {atlas.length}
            </div>
            <div className="season-switch">
              {seasons.map((s) => (
                <button key={s} onClick={() => turn(s)} aria-pressed={s === page}>
                  {s} {skies[s].filter((a) => seen(a).length).length}/6
                </button>
              ))}
            </div>
            <p>
              {shared(page) === atlas.length
                ? '둘의 밤하늘을 완성해 우리 다이어리에 남겼어요.'
                : '같은 별자리를 둘 다 찾으면 하트가 채워져요.'}
            </p>
            <div className="atlas-grid">
              {skies[page].map((s) => {
                const rows = seen(s),
                  both = rows.length === 2
                return (
                  <button
                    key={s.id}
                    disabled={page !== season}
                    onClick={() => go(s)}
                    data-found={!!rows.length}
                  >
                    <svg viewBox="-95 -82 190 154" aria-hidden="true">
                      <Figure star={s} lit={!!rows.length} />
                    </svg>
                    <b>{s.name}</b>
                    <span>
                      {both ? (
                        <>
                          <Heart size={14} fill="currentColor" />
                          함께 발견
                        </>
                      ) : rows.length ? (
                        mine(s) ? (
                          '내가 발견'
                        ) : (
                          '짝꿍이 발견'
                        )
                      ) : page === season ? (
                        '방향 찾기 ›'
                      ) : (
                        page + '에 관측'
                      )}
                    </span>
                    {rows.length > 0 && <small>{rows[0].day.replaceAll('-', '.')} · 첫 발견</small>}
                  </button>
                )
              })}
            </div>
            <p>
              {page === season
                ? '카드를 누르면 해당 하늘로 이동해요.'
                : '지금은 ' + season + ' 별자리를 관측할 수 있어요.'}
            </p>
            {archive.length > 0 && (
              <details>
                <summary>예전 창작 별자리 추억 · {archive.length}개</summary>
                {archive.map(([id, name]) => (
                  <p key={id}>
                    {name} · {records.find((r) => r.id === id)?.day}
                  </p>
                ))}
              </details>
            )}
            <small>한국의 계절별 대표 별자리 · 위치와 크기는 관측용으로 조정했어요.</small>
          </div>
        ) : (
          <div className="watch-view">
            <div className="watch-summary">
              <Stars size={17} /> {season} · {total}개 수집 <i /> <Heart size={15} fill="currentColor" />
              함께 발견 {shared(season)}개
            </div>
            <div className="sky-calendar">
              <b>{events.special ?? events.name + '과 함께하는 밤'}</b>
              <small>
                {events.shower
                  ? '예년 활동 시기 · ' + events.name + ' 무렵'
                  : '다음 유성우 · ' + events.upcoming}
              </small>
            </div>
            <div className="watch-rim">
              <svg
                viewBox="0 0 340 340"
                className="watch-lens"
                tabIndex={0}
                aria-label="밤하늘을 드래그하거나 방향키로 움직이세요"
                onPointerDown={start}
                onPointerMove={(e) => pan(e)}
                onPointerUp={(e) => pan(e, true)}
                onPointerCancel={() => (drag.current = null)}
              >
                <g transform={'translate(' + (170 - aim.x) + ' ' + (170 - aim.y) + ')'} fill="#fff8dc">
                  {dust}
                  {atlas.map((s) => (
                    <g key={s.id} transform={'translate(' + s.x + ' ' + s.y + ')'}>
                      <Figure star={s} lit={s === star || mine(s)} />
                      <circle r="5" fill={s === star ? '#ffe682' : '#fff'} />
                      <circle r="12" fill="none" stroke="#ffe094" strokeDasharray="2 4" />
                    </g>
                  ))}
                </g>
                {events.shower && (
                  <g className="shower-trails" aria-hidden="true">
                    {[0, 1, 2].map((i) => (
                      <path
                        key={i}
                        d="M0 0l53 -34"
                        stroke="url(#meteorTail)"
                        strokeWidth="1.8"
                        style={{ animationDelay: i * 3 + 's' }}
                        transform={'translate(' + (60 + i * 90) + ' ' + (70 + i * 62) + ')'}
                      />
                    ))}
                  </g>
                )}
                <g
                  transform="translate(170 170)"
                  fill="none"
                  stroke={star ? '#ffdf87' : '#e0d7ff'}
                  strokeWidth="1.35"
                >
                  <circle r="27" strokeDasharray={star ? undefined : '6 5'} />
                  <path d="M-39 0h17M22 0h17M0 -39v17M0 22v17" />
                  <circle r="158" opacity=".4" />
                  {Array.from({ length: 60 }, (_, i) => (
                    <path
                      key={i}
                      transform={'rotate(' + i * 6 + ')'}
                      d={i % 5 ? 'M0 -158v4' : 'M0 -158v9'}
                      opacity=".6"
                    />
                  ))}
                  {!star && (
                    <path
                      transform={'rotate(' + (bearing * 180) / Math.PI + ')'}
                      fill="#ffdb87"
                      stroke="none"
                      d="M132 -7L147 0 132 7 135 0Z"
                    />
                  )}
                </g>
              </svg>
            </div>
            <div className="watch-hints" aria-live="polite">
              <b>{star ? star.name : far ? '금빛 화살표를 따라가요' : '반짝이는 별무리를 찾았어요'}</b>
              <p>
                {diary.error ||
                  (star
                    ? saved
                      ? star.story
                      : seen(star).length
                        ? '짝꿍이 먼저 찾은 별이에요. 함께 완성해요!'
                        : '초점이 맞았어요. 도감에 남겨 볼까요?'
                    : '점선으로 둘러싼 별을 눌러 가운데에 맞춰요.')}
              </p>
            </div>
            <button
              className="watch-main"
              disabled={busy}
              onClick={() =>
                !star
                  ? move(far ? nearby(nearest) : nearest)
                  : !saved
                    ? collect()
                    : next
                      ? go(next)
                      : open(true)
              }
            >
              {!star ? (
                <>
                  <Compass />
                  {far ? '가까운 별무리 찾기' : '가운데 맞추기'}
                </>
              ) : saved ? (
                <>
                  <Check />
                  {next ? '수집 완료 · 다음 별 찾기' : '우리 도감 열기'}
                </>
              ) : (
                <>
                  <Stars />
                  별자리 수집하기
                </>
              )}
            </button>
            <small>화면을 밀거나 방향키로 밤하늘을 둘러보세요.</small>
          </div>
        )}
      </div>
    </dialog>
  )
}
