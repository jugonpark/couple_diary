import { useRef, useState, useEffect } from 'react'
import { Landmark, X } from 'lucide-react'
import { insects, readMuseum, type Museum } from '../travel/insects'
import type { LifeChange } from '../garden/gardenLife'
import './museum.css'

export function Wing({ i }: { i: number }) {
  const { color, edge } = insects[i]
  const fly = i === 1 || i === 4
  return (
    <svg aria-hidden="true" viewBox="0 0 64 54" width="56" className="wing">
      <g>
        {[1, -1].map((side) => (
          <g
            key={side}
            transform={side === 1 ? '' : 'translate(64 0) scale(-1 1)'}
            stroke={edge}
            strokeWidth={1.6}
            fill={color}
          >
            {fly ? (
              <g fill="#d6f9ff" fillOpacity=".85">
                <path d="M32 18Q0 0 2 12Q3 18 32 20M32 20Q-1 21 3 29Q6 36 32 22" />
                <path d="M5 12L30 19M4 27L28 22" opacity=".5" />
              </g>
            ) : (
              <>
                <path d="M31 27Q4 19 11 37Q17 49 26 42L25 50Q32 42 31 27Z" />
                <path d="M32 29C26 5 4 0 4 9Q5 32 32 29Z" strokeWidth={i === 0 ? 3 : 1.6} />
                <path d="M32 19Q31 11 26 9" fill="none" />
                {i === 5 && <path d="M14 31L27 30 21 39 15 37Z" fill="#fff7cc" />}
                {i === 3 && <path d="M9 12Q10 20 22 26M13 11Q14 18 25 24" fill="none" stroke="#fff7ea" />}
                {i === 2 &&
                  [10, 15, 20, 25].map((x) => (
                    <circle key={x} cx={x} cy={x * 0.65 + 6} r="2" fill="white" stroke="none" />
                  ))}
                <circle cx="18" cy="38" r="2" fill={i === 5 ? '#f47655' : edge} />
              </>
            )}
          </g>
        ))}
      </g>
      <path
        d={fly ? 'M32 15V49' : 'M32 20V36'}
        stroke={fly ? color : edge}
        strokeWidth={i === 1 ? 3 : 5}
        strokeLinecap="round"
      />
      <circle cx="32" cy={fly ? 13 : 18} r="3.5" fill={edge} />
    </svg>
  )
}

export function MuseumBook({
  enter,
  museum,
  near,
  role,
  save,
  walk,
  busy,
  error,
}: {
  enter: () => void
  museum?: Museum
  near: number
  role: number
  save: (c: LifeChange) => Promise<boolean>
  walk: (i: number) => void
  busy: boolean
  error: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [target, aim] = useState(-1)
  useEffect(() => {
    if (target < 0) return
    if (near === target && !busy) {
      aim(-1)
      ref.current?.showModal()
      return
    }
    const id = setTimeout(() => aim(-1), 6000)
    return () => clearTimeout(id)
  }, [near, target, busy])
  const { seen, display } = readMuseum(museum)
  return (
    <>
      <button
        className="garden-count glass museum-key"
        aria-label="자연 박물관"
        disabled={busy}
        onClick={() => ref.current?.showModal()}
      >
        <Landmark />
        박물관 · {seen.filter(Boolean).length}/6
      </button>
      <dialog className="museum" ref={ref} aria-label="둘만의 자연 박물관">
        <div className="museum-head">
          <strong>자연 박물관</strong>
          <button aria-label="박물관 닫기" onClick={() => ref.current?.close()}>
            <X size={20} />
          </button>
        </div>
        <button
          className="enter-gallery"
          disabled={busy}
          onClick={() => {
            ref.current?.close()
            enter()
          }}
        >
          3D 박물관 입장
        </button>
        <div className="museum-case">
          {[0, 1, 2].map((n) => {
            const i = display[n]
            return (
              <div key={n}>
                {i !== undefined ? (
                  <>
                    <Wing i={i} />
                    {insects[i].name}
                  </>
                ) : (
                  <>
                    ✧<br />
                    빈자리
                  </>
                )}
              </div>
            )
          })}
        </div>
        <p>화단에 다가가 관찰하면 일기에 남아요. 발견한 곤충은 세 종류까지 전시할 수 있어요.</p>
        {error && <p role="alert">{error}</p>}
        {insects.map((bug, i) => {
          const mine = !!(seen[i] & (1 << role)),
            placed = display.includes(i)
          return (
            <article key={i}>
              <Wing i={i} />
              <div>
                <b>{bug.name}</b>
                <small>{bug.latin}</small>
                <small>
                  {i + 1}번 화단 ·{' '}
                  {seen[i] === 3 ? '둘이 발견' : mine ? '내가 발견' : seen[i] ? '짝꿍이 발견' : '미발견'}
                </small>
              </div>
              {!mine && (
                <button
                  disabled={busy}
                  aria-label={bug.name + (near === i ? ' 관찰' : ' 찾기')}
                  onClick={() => {
                    if (near === i) void save({ type: 'observe', bed: i })
                    else {
                      ref.current?.close()
                      aim(i)
                      walk(i)
                    }
                  }}
                >
                  {near === i ? '관찰' : '찾기'}
                </button>
              )}
              {!!seen[i] && (
                <button
                  aria-label={bug.name + (placed ? ' 내리기' : ' 전시')}
                  aria-pressed={placed}
                  disabled={busy || (!placed && display.length === 3)}
                  onClick={() => void save({ type: 'exhibit', bed: i, add: !placed })}
                >
                  {placed ? '내리기' : '전시'}
                </button>
              )}
            </article>
          )
        })}
      </dialog>
    </>
  )
}
