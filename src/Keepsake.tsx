import { useState } from 'react'
import { Gift, ChevronRight, X, Flower2, Shell, Star, Mail, Sparkles, BookHeart } from 'lucide-react'
import type { Surprise } from './feelings'
import type { Entry, Profile } from './pair'
import './keepsake.css'

export function GiftNotice({ gift, open, later }: { gift: Surprise; open: () => void; later: () => void }) {
  return (
    <div className="companion glass gift-notice">
      <button onClick={open}>
        <Gift />
        <span>
          <small>{gift.title} · 오늘만 열 수 있어요</small>깜짝 선물이 도착했어요
        </span>
        <ChevronRight size={16} />
      </button>
      <button aria-label="선물 나중에 보기" onClick={later}>
        <X size={17} />
      </button>
    </div>
  )
}

export function Keepsake({
  sender,
  gift,
  shared,
  saved,
  read,
  open,
}: {
  gift: Surprise
  sender: Profile
  shared: boolean
  saved?: Entry
  read: (e: Entry) => void
  open: () => Promise<boolean>
}) {
  const [busy, wait] = useState(false)
  const [failed, error] = useState(false)
  const Icon = saved ? [Flower2, Shell, Star, Mail][gift.years % 4] : Gift
  return (
    <div className="keepsake" aria-live="polite">
      <small>
        {gift.entry.day}　·　{gift.title}
      </small>
      <div className="souvenir" key={saved?.id}>
        <Sparkles />
        {saved ? (
          <Icon strokeWidth={1.5} />
        ) : (
          <img
            src={'/characters/motion/' + sender.species + '-gift.webp'}
            alt={sender.nickname + '의 선물'}
          />
        )}
        <Sparkles />
      </div>
      <h3>{saved ? gift.token : sender.nickname + '의 작은 선물'}</h3>
      <p>{saved ? gift.line : '오늘을 기억하려고 몰래 준비했어. 열어 볼래?'}</p>
      <button
        disabled={busy}
        onClick={async () => {
          if (saved) return read(saved)
          wait(true)
          try {
            error(!(await open()))
          } finally {
            wait(false)
          }
        }}
      >
        {saved ? (
          <>
            <BookHeart size={18} />
            기념일 기록 보기
          </>
        ) : busy ? (
          '열고 있어요…'
        ) : (
          '리본 풀기'
        )}
      </button>
      <small>
        {shared ? '우리' : '내'} 달력에 {saved ? '간직했어요.' : '열어 본 선물이 기록돼요.'}
      </small>
      {failed && <p role="alert">저장하지 못했어요. 잠시 후 다시 시도해 주세요.</p>}
    </div>
  )
}
