import { useEffect, useState, useRef } from 'react'
import { Send, Heart, MessagesSquare } from 'lucide-react'
import type { DiaryState } from '../journal/useDiary'
import type { Pair } from '../pair'
import { gardenDay } from '../garden/gardenLife'
import { artwork } from '../characters/paper'
import { bondProgress, partnerStatus, coupleDay } from '../coupleStatus'
import '../styles/couple.css'

export function Presence({ d }: { d: DiaryState }) {
  const p = d.pair
  if (!p || p.invite || p.departed) return null
  const status = partnerStatus(p, d.syncFailed)
  return (
    <i
      className="partner-dot"
      data-online={p.online && !d.syncFailed}
      role="img"
      title={status}
      aria-label={'짝꿍 · ' + status}
    />
  )
}
export function Unread({ d }: { d: DiaryState }) {
  const p = d.pair
  if (!p) return null
  const count = p.house.messages?.filter((m) => m.author !== p.role && m.time > d.lastRead).length ?? 0
  return count ? (
    <span className="chat-unread" aria-label={'새 대화 ' + count + '개'}>
      {count}
    </span>
  ) : null
}
export function BondMeter({ pair }: { pair: Pair }) {
  const { level, filled } = bondProgress(pair.bond.total)
  return (
    <span className="bond-meter" aria-label={'커플 친밀도 레벨 ' + level + ' · 하트 ' + filled + '개'}>
      <b>Lv.{level}</b>
      <span>
        {[0, 1, 2].map((n) => (
          <Heart key={n} fill={n < filled ? 'currentColor' : 'none'} />
        ))}
      </span>
    </span>
  )
}
export function CoupleKey({
  d,
  compact = false,
  open,
}: {
  d: DiaryState
  compact?: boolean
  open: () => void
}) {
  const p = d.pair
  if (!p || p.invite || p.departed) return null
  return (
    <button
      type="button"
      aria-label="짝꿍과 대화"
      aria-haspopup="dialog"
      onClick={open}
      className={'couple-key ' + (compact ? 'm-icon' : 'm-secondary')}
    >
      <MessagesSquare />
      {!compact && (
        <>
          <img alt="" src={artwork[p.profiles[p.role].species]} />
          <BondMeter pair={p} />
          <img alt="" src={artwork[p.profiles[1 - p.role].species]} />
        </>
      )}
      <Presence d={d} />
      <Unread d={d} />
    </button>
  )
}

export function Talk({ d }: { d: DiaryState }) {
  const pair = d.pair
  const [text, set] = useState('')
  const [busy, wait] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const dialog = end.current?.closest('dialog.space-shade')
    const viewport = window.visualViewport
    if (!(dialog instanceof HTMLDialogElement) || !viewport) return
    const fit = () => {
      dialog.style.setProperty('--chat-top', viewport.offsetTop + 'px')
      dialog.style.setProperty('--chat-height', viewport.height + 'px')
      if (dialog.querySelector('input:focus'))
        dialog.querySelector('form')?.scrollIntoView({ block: 'nearest' })
    }
    fit()
    viewport.addEventListener('resize', fit)
    viewport.addEventListener('scroll', fit)
    return () => {
      viewport.removeEventListener('resize', fit)
      viewport.removeEventListener('scroll', fit)
    }
  }, [])
  const messages = pair?.house.messages
  const latest = messages?.at(-1)?.time
  useEffect(() => {
    const log = end.current?.parentElement
    if (!log || !latest) return
    const popup = log.closest('[popover]')
    function reveal() {
      if (
        !log ||
        document.hidden ||
        !log.getClientRects().length ||
        (popup && !popup.matches(':popover-open'))
      )
        return
      log.scrollTop = log.scrollHeight
      d.markRead((prev) => Math.max(prev, latest!))
    }
    const frame = requestAnimationFrame(reveal)
    popup?.addEventListener('toggle', reveal)
    document.addEventListener('visibilitychange', reveal)
    return () => {
      cancelAnimationFrame(frame)
      popup?.removeEventListener('toggle', reveal)
      document.removeEventListener('visibilitychange', reveal)
    }
  }, [latest, d.markRead])
  if (!pair || pair.invite || pair.departed) return <p>커플 공간에서 상대를 연결하면 대화할 수 있어요.</p>
  const other = pair.profiles[1 - pair.role]
  const { title, remaining } = bondProgress(pair.bond.total)
  const day = coupleDay(pair.life.tree?.date, pair.serverNow)
  return (
    <div className="life-talk">
      <div className="chat-profile">
        <img src={artwork[other.species]} alt="" />
        <div>
          <b>{other.nickname}</b> <Presence d={d} />
          <small>
            {partnerStatus(pair, d.syncFailed)}
            {day &&
              (day === 1 || pair.life.tree?.date.slice(5) === gardenDay(pair.serverNow).slice(5)
                ? ' · 오늘은 기념일 ♥'
                : ' · D+' + day)}
          </small>
        </div>
        <BondMeter pair={pair} />
      </div>
      <div className="bond-caption">
        {title} · {remaining ? '다음 레벨까지 하트 ' + remaining + '개' : '최고 레벨'}
        <small>함께 교감하거나 오늘의 질문에 둘 다 답하면 하트를 받아요.</small>
      </div>
      <div role="log" aria-label="최근 대화">
        {!messages?.length && <p>먼저 안부를 남겨 보세요. 최근 50개가 이 방에 남아요.</p>}
        {messages?.map((m, i) => (
          <div key={i + '-' + m.time} data-mine={m.author === pair.role}>
            <small>
              {pair.profiles[m.author].nickname} ·{' '}
              {new Date(m.time).toLocaleString('ko-KR', {
                month: 'numeric',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </small>
            <p>{m.text}</p>
          </div>
        ))}
        <div ref={end} />
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (!text.trim() || busy) return
          wait(true)
          if (await d.command({ action: 'house', houseChange: { type: 'message', text } })) set('')
          wait(false)
        }}
      >
        <input
          aria-label="메시지"
          maxLength={240}
          value={text}
          onChange={(e) => set(e.target.value)}
          readOnly={busy}
          placeholder={pair.online ? '오늘은 어땠어?' : '다음에 접속하면 볼 수 있어요'}
        />
        <button aria-label="보내기" disabled={busy || !text.trim()}>
          <Send size={19} />
        </button>
      </form>
      {d.error && <p role="alert">{d.error}</p>}
    </div>
  )
}
