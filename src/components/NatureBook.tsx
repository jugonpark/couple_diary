import { useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Fish, Leaf, Mail, Sailboat, Shell, X } from 'lucide-react'
import type { Home, HomeChange } from '../home/home'
import { seasonAt } from '../garden/gardenLife'
import { ornaments, species, conditions, habitats, found, rareAt, type Species } from '../travel/wildlife'
import './natureBook.css'

function Badge({ s, known }: { s: Species; known: boolean }) {
  const Icon = s.fish ? Fish : s.site === 6 ? Mail : s.stage === 0 ? Leaf : s.stage === 1 ? Sailboat : Shell
  return (
    <i
      className="specimen"
      style={{
        color: known ? '#' + s.tint.toString(16).padStart(6, '0') : '#b9b6af',
      }}
    >
      <Icon size={26} fill="currentColor" stroke={known ? '#5c4436' : '#77736d'} strokeWidth={1.5} />
    </i>
  )
}

export function NatureBook({
  home,
  stage,
  now,
  role,
}: {
  home: Home
  stage: number
  now: number
  role: number
}) {
  const [area, choose] = useState(stage)
  const c = conditions(now)
  return (
    <section className="nature-book">
      <header>
        우리의 생물 도감 · {species.filter((s) => found(home, s)).length}/{species.length}
        <small>
          한국 시간 · {seasonAt(now)} · {c.night ? '밤' : '낮과 저녁'} · 자동 날씨 {c.weather}
        </small>
        <small>등장 장소와 시간, 희귀도는 게임 속 설정이에요.</small>
      </header>
      <nav>
        {habitats.map((h, i) => (
          <button key={h} aria-pressed={area === i} onClick={() => choose(i)}>
            {h}
          </button>
        ))}
      </nav>
      {species
        .filter((s) => s.stage === area)
        .map((s) => {
          const bits = found(home, s)
          const live = s.season
            ? s.season === seasonAt(now)
            : !s.legendary && s.rare && rareAt(area, s.site, now)
          return (
            <article key={s.id}>
              <Badge s={s} known={!!bits} />
              <div>
                {s.rare ? '✦ ' : ''}
                {s.name}
                <small>
                  {s.hint}
                  {s.legendary
                    ? ' · 둘이 잡는 전설'
                    : s.season
                      ? ' · ' + s.season + ' 한정'
                      : s.rare
                        ? s.fish
                          ? ' · 밤 8시~아침 6시'
                          : ' · 흐림, 비, 눈'
                        : ''}
                </small>
              </div>
              <em>
                {bits === 3
                  ? '둘이 발견'
                  : bits
                    ? bits & (1 << role)
                      ? '내가 발견'
                      : '상대가 발견'
                    : live
                      ? '지금 등장'
                      : '미발견'}
              </em>
            </article>
          )
        })}
    </section>
  )
}

export function Tank({
  home,
  busy,
  ready,
  send,
  error,
}: {
  home: Home
  busy: boolean
  ready: boolean
  send: (c: HomeChange, line: string) => void
  error?: string | null
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [slot, pick] = useState(0)
  const [editing, edit] = useState('')
  const [name, type] = useState('')
  const tank = home.tank ?? []
  const caught = species.filter((s) => s.fish && found(home, s))
  return (
    <>
      <button disabled={!ready} onClick={() => dialog.current?.showModal()}>
        어항 관리
      </button>
      {createPortal(
        <dialog ref={dialog} className="tank-book" aria-label="우리 수족관">
          <section className="nature-book">
            <button aria-label="닫기" onClick={() => dialog.current?.close()}>
              <X size={19} />
            </button>
            <header>
              우리 수족관 · {tank.length}/3
              <small>먹이 {home.fish?.meals ?? 0}회 · 빼도 도감에 남아요.</small>
              {!tank.length && <small>물고기를 고르기 전에는 기본 친구들이 살아요.</small>}
            </header>
            {
              <div className="fish-window" aria-hidden="true">
                {[0, 1, 2].map((i) => (
                  <span key={i} style={{ left: [5, 44, 80][i] + '%' }}>
                    {['', '🌿', '🪸', '🐚'][home.decorTank?.[i] ?? 0]}
                  </span>
                ))}
                {tank.map((id, i) => {
                  const s = caught.find((item) => item.id === id)
                  if (!s) return null
                  return (
                    <div key={id} style={{ top: [15, 51, 83][i], animationDelay: -i * 3 - 2 + 's' }}>
                      <svg
                        viewBox="0 0 60 32"
                        width={(s.legendary ? 62 : 44) + Math.min(6, home.fish?.meals ?? 0) * 2}
                        fill={'#' + s.tint.toString(16)}
                        stroke="#69483d"
                        strokeWidth="1.2"
                        strokeLinejoin="round"
                      >
                        <path d="M19 15Q6 3 3 6L6 16 3 26Q8 28 19 17Z" />
                        <path d="M24 10Q32 -2 40 6L38 12Z" fill="#ffe7af" />
                        <path d="M15 16Q33 -6 55 15Q51 25 35 27Q24 27 15 16Z" />
                        <path d="M32 16Q20 13 26 21Q33 21 32 16Z" fill="#fff5d9" />
                        <circle cx="44" cy="14" r="2" fill="#342537" />
                        <path d="M49 19Q51 21 53 18" fill="none" />
                        {s.rare && (
                          <path
                            d="M35 8L37 12 41 13 37 15 35 20 33 15 29 13 33 12Z"
                            stroke="none"
                            fill="#fff3aa"
                          />
                        )}
                      </svg>
                    </div>
                  )
                })}
              </div>
            }
            <details className="tank-edit">
              <summary>수족관 꾸미기</summary>
              <nav>
                {['왼쪽', '가운데', '오른쪽'].map((label, i) => (
                  <button key={label} aria-pressed={slot === i} onClick={() => pick(i)}>
                    {label}
                  </button>
                ))}
              </nav>
              <nav>
                {ornaments.map((label, i) => (
                  <button
                    key={label}
                    aria-pressed={(home.decorTank?.[slot] ?? 0) === i}
                    disabled={!ready || busy}
                    onClick={() => send({ type: 'decorateTank', slot, ornament: i }, '수족관을 꾸몄어요.')}
                  >
                    {label}
                  </button>
                ))}
              </nav>
            </details>
            {error && <p role="alert">{error}</p>}
            {!caught.length && (
              <p>여행지의 나무 부두에서 낚시를 해 보세요. 산책 수첩의 섬 탐험에서 길을 찾을 수 있어요.</p>
            )}
            {caught.map((s) => {
              const added = tank.includes(s.id)
              return (
                <article key={s.id}>
                  <Badge s={s} known />
                  <div>
                    {s.rare ? '✦ ' : ''}
                    {home.fishNames?.[s.id] || s.name}
                    <small>
                      {home.fishNames?.[s.id] ? s.name + ' · ' : ''}
                      {habitats[s.stage]} · {added ? '헤엄치는 중' : '도감'}
                    </small>
                  </div>
                  <button
                    aria-label={s.name + ' 이름 짓기'}
                    onClick={() => {
                      edit(editing === s.id ? '' : s.id)
                      type(home.fishNames?.[s.id] ?? '')
                    }}
                  >
                    이름
                  </button>
                  <button
                    disabled={busy || !ready || (!added && tank.length >= 3)}
                    onClick={() =>
                      send(
                        { type: 'stock', id: s.id, add: !added },
                        s.name + (added ? ' · 도감에 옮겼어요.' : ' · 새 식구가 왔어요!'),
                      )
                    }
                  >
                    {added ? '빼기' : '넣기'}
                  </button>
                  {editing === s.id && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault()
                        send({ type: 'nameFish', id: s.id, name }, '이름을 저장했어요.')
                        edit('')
                      }}
                    >
                      <input
                        aria-label="물고기 이름"
                        maxLength={12}
                        value={name}
                        placeholder="비우면 원래 이름으로"
                        onChange={(e) => type(e.target.value)}
                      />
                      <button disabled={busy || !ready}>저장</button>
                    </form>
                  )}
                </article>
              )
            })}
          </section>
        </dialog>,
        document.body,
      )}
    </>
  )
}
