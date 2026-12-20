import { useEffect, useRef, useState } from 'react'
import { Heart, BookOpen, ChevronRight, X, MessageCircleHeart, Bell, BellOff } from 'lucide-react'
import { artwork } from './characters/paper'
import { thought, suggest, invitation } from './remember'
import { species, type Profiles, type Entry, type Pair } from './pair'
import { moments, type Moment } from './moments'
import './companion.css'
import type { Growth } from './growth'

type Cast = { profiles: Profiles; previews: string[] }
export function Reply({
  entry,
  profiles,
  previews = [],
  focus = false,
}: {
  entry: Entry
  profiles: Profiles
  previews?: string[]
  focus?: boolean
}) {
  if (entry.kind === '약속') return null
  const friend = profiles[entry.mood ? entry.author : entry.author === 0 ? 1 : 0]
  const { line } = thought(entry, friend)
  return (
    <div className="little-reply" data-mood={!focus ? entry.mood : undefined}>
      <span
        style={{
          backgroundImage:
            'url("' + (previews[species.indexOf(friend.species)] || artwork[friend.species]) + '")',
        }}
      />
      <div>
        <strong>{entry.mood ? '캐릭터 한마디 · ' + friend.nickname : friend.nickname + '의 반응'}</strong>
        {line}
      </div>
    </div>
  )
}
const pref = 'trip-companion-muted'
export function spokenOff() {
  try {
    return localStorage.getItem(pref) === '1'
  } catch {
    return false
  }
}
export function CompanionMenu({
  muted,
  toggle,
  show,
}: {
  muted: boolean
  toggle: (b: boolean) => void
  show: () => void
}) {
  const Icon = muted ? BellOff : Bell
  return (
    <div className="companion-settings">
      <button onClick={show}>
        <MessageCircleHeart size={18} />
        캐릭터 이야기
        <ChevronRight size={16} />
      </button>
      <button
        aria-pressed={!muted}
        aria-label="먼저 말 걸기"
        onClick={() => {
          try {
            localStorage.setItem(pref, muted ? '0' : '1')
          } catch {}
          toggle(!muted)
        }}
      >
        <Icon size={15} />
        먼저 말 걸기 {muted ? '끔' : '켬'}
      </button>
    </div>
  )
}

type Props = Cast & {
  growth: Growth[]
  entries: Entry[]
  pair: Pair | null
  stage: number
  day: string
  blocked: boolean
  manual: number
  muted: boolean
  read: (entry: Entry) => void
  play: (name: Moment) => Promise<boolean>
  speak: (i: number, line: string) => boolean
}
type Card = { id?: string; turn: number; speaker: number; auto: boolean; until: number }
export function Companion(p: Props) {
  const [card, set] = useState<Card | null>(null)
  const [pending, wait] = useState(false)
  const [failure, error] = useState('')
  const next = useRef(Date.now() + 3600)
  const cursor = useRef(0)
  const seen = useRef(p.manual)
  const latest = useRef(p)
  latest.current = p
  function offer(auto: boolean) {
    const q = latest.current
    const turn = cursor.current
    const speaker = q.pair ? 1 - q.pair.role : (turn + 1) % 2
    const { memory } = suggest(q.entries, q.day, q.profiles[speaker], turn, q.stage)
    const idea = invitation(memory, q.profiles[speaker], q.growth[speaker], turn, q.stage)
    if (auto && !q.speak(speaker, idea.line || idea.idea)) return
    cursor.current++
    next.current = Date.now() + 95000
    error('')
    set({ id: memory?.id, turn, speaker, auto, until: Date.now() + 19500 })
  }
  useEffect(() => {
    if (p.manual !== seen.current) {
      seen.current = p.manual
      offer(false)
    }
  }, [p.manual])
  useEffect(() => {
    if (p.blocked || (p.muted && card?.auto)) {
      set(null)
      return
    }
    const timer = window.setInterval(() => {
      if (
        document.hidden ||
        document.querySelector('dialog[open],:popover-open,input:focus,textarea:focus,select:focus')
      )
        return
      if (card) {
        if (
          card.auto &&
          Date.now() > card.until &&
          !pending &&
          !document.querySelector('.companion:is(:hover,:focus-within)')
        )
          set(null)
      } else if (!p.muted && Date.now() >= next.current) offer(true)
    }, 500)
    return () => clearInterval(timer)
  }, [p.blocked, p.muted, card, pending])
  if (!card || p.blocked) return null
  const { speaker, turn } = card
  const friend = p.profiles[speaker]
  const source = card.id ? p.entries.find((e) => e.id === card.id) : undefined
  if (card.id && !source) return null
  const idea = invitation(source, friend, p.growth[speaker], turn, p.stage)
  const unavailable = p.pair && !p.pair.partnerWalking
  return (
    <section className="companion glass" aria-label="캐릭터 이야기" data-auto={card.auto}>
      <div className="story-top">
        <div className="story-avatar">
          <img alt="" src={p.previews[species.indexOf(friend.species)] || artwork[friend.species]} />
          <Heart size={16} fill="#ee7687" />
        </div>
        <div aria-live="polite" className="story-copy">
          <small>
            {friend.nickname} · {source ? '떠오른 추억' : '데이트 제안'}
          </small>
          <b>{idea.idea}</b>
        </div>
        {card.auto && (
          <button
            className="story-expand"
            aria-label="이야기 펼치기"
            onClick={() => set({ ...card, auto: false })}
          >
            <span>
              <small>
                {friend.nickname} · {source ? '떠오른 추억' : '데이트 제안'}
              </small>
              {idea.idea}
            </span>
            <ChevronRight size={18} />
          </button>
        )}
        <button
          aria-label="나중에 듣기"
          title="3분 뒤에 다시 이야기해요"
          onClick={() => {
            set(null)
            next.current = Date.now() + 180000
          }}
        >
          <X size={17} />
        </button>
      </div>
      {source && (
        <button
          className="story-source"
          onClick={() => {
            set(null)
            p.read(source)
          }}
        >
          {source.image ? <img src={source.image} alt="" /> : <BookOpen size={17} />}
          <span>
            {source.day} · {idea.topic} 다시 보기
          </span>
          <ChevronRight size={14} />
        </button>
      )}
      <div className="story-actions">
        <button disabled={pending} onClick={() => offer(false)}>
          다른 이야기
        </button>
        <button
          aria-label={p.pair ? undefined : '데이트 · ' + moments[idea.action]}
          disabled={!!unavailable || pending}
          onClick={async () => {
            wait(true)
            try {
              if (await p.play(idea.action)) {
                set(null)
                next.current = Date.now() + 95000
              } else error('잠시 후 다시 시도해 주세요.')
            } finally {
              wait(false)
            }
          }}
        >
          {unavailable ? '짝꿍 기다리는 중' : p.pair ? '짝꿍에게 제안' : moments[idea.action]}
        </button>
      </div>
      {failure && <small role="alert">{failure}</small>}
    </section>
  )
}
