import { useState } from 'react'
import { Heart, MapPin, ChevronRight, BookHeart, Sparkles, Lock, Check } from 'lucide-react'
import { species, type Profiles, type Pair, type Entry } from './pair'
import { artwork } from './characters/paper'
import { dishImage } from './cooking/campDinnerArt'
import { moments, type Moment } from './moments'
import { levels, goals, type Growth } from './growth'
import './growth.css'
import { moods, type Feeling } from './feelings'

export function GrowthBook({
  feelings,
  quiet,
  toggle,
  gift,
  showGift,
  profiles,
  growth,
  previews,
  read,
  pair,
  play,
  running,
}: {
  feelings: Feeling[]
  quiet: boolean
  toggle: () => void
  gift: boolean
  showGift: () => void
  profiles: Profiles
  growth: Growth[]
  previews: string[]
  read: (e: Entry) => void
  pair: Pair | null
  play: (name: Moment) => Promise<boolean>
  running: boolean
}) {
  const [index, choose] = useState(pair ? 1 - pair.role : 0)
  const [busy, wait] = useState(false)
  const [failed, report] = useState(false)
  const p = profiles[index],
    g = growth[index]
  const state = feelings[index],
    mood = moods[state.mood]
  const portrait = (i: number) =>
    previews[species.indexOf(profiles[i].species)] || artwork[profiles[i].species]
  const blocked = running
    ? '집중이 끝나면 함께해요'
    : pair && !pair.partnerWalking
      ? '짝꿍이 산책에 오면 제안해요'
      : pair?.proposal || pair?.moment
        ? '지금 교감이 끝나면 함께해요'
        : ''
  return (
    <div className="growth-book" data-species={p.species}>
      <div className="growth-tabs">
        {profiles.map((friend, i) => (
          <button
            key={i}
            aria-pressed={i === index}
            disabled={busy}
            onClick={() => {
              choose(i)
              report(false)
            }}
          >
            <img src={portrait(i)} alt="" />
            {friend.nickname}
            <small>Lv. {growth[i].level + 1}</small>
          </button>
        ))}
      </div>
      <div className="growth-hero">
        <div className="growth-portrait">
          <Sparkles size={20} />
          <img src={portrait(index)} alt={p.nickname} />
          <Heart size={19} fill="currentColor" />
        </div>
        <div aria-live="polite">
          <small>
            {p.personality} {p.nickname} · {pair ? '우리 달력' : '내 달력'}
          </small>
          <h3>{levels[g.level]}</h3>
          <div className="growth-meter">
            <div style={{ width: g.progress * 100 + '%' }} />
          </div>
          <div className="growth-score">
            <b>마음 {g.points}</b>
            <span>{g.next ? '다음 단계까지 ' + (g.next - g.points) : '모든 단계 달성'}</span>
          </div>
          <div className="growth-quote">“{state.mood === 'peaceful' ? g.voice : mood.line}”</div>
        </div>
      </div>
      <div className="feeling-row">
        <div>
          <b style={{ color: mood.color }}>
            <Heart size={15} fill="currentColor" />
            {mood.label}
          </b>
          <small>{state.reason}</small>
        </div>
        <button aria-label="자율 행동" aria-pressed={!quiet} onClick={toggle}>
          자율 행동 <i />
        </button>
      </div>
      {gift && (
        <button className="gift-link" onClick={showGift}>
          🎁 기념일 선물 보기 <ChevronRight size={16} />
        </button>
      )}
      <div className="growth-likes">
        <div>
          <img src={dishImage(g.recipe)} alt="" />
          <div>
            <small>좋아하는 음식{g.meals ? ' · ' + g.meals + '회' : ''}</small>
            {g.taste.food}
          </div>
        </div>
        <div>
          <MapPin />
          <div>
            <small>좋아하는 장소</small>
            {g.taste.place}
          </div>
        </div>
        <div>
          <Heart />
          <div>
            <small>취미</small>
            {g.taste.hobby}
          </div>
        </div>
      </div>
      <div className="growth-detail">
        <div className="growth-summary">
          <b>마음을 키운 순간</b>
          <small>
            {pair ? '교감도' : '친밀도'} {g.affection} · 기록 {g.count} · 취향 보너스 {g.bonus + 2 * g.meals}
          </small>
        </div>
        {g.source ? (
          <button className="growth-source" onClick={() => read(g.source!)}>
            {g.source.image ? <img src={g.source.image} alt="" /> : <BookHeart size={22} />}
            <span>
              <small>
                {g.source.day} · {g.source.kind}
              </small>
              {g.source.text.split('\n').at(-1)}
            </span>
            <ChevronRight size={18} />
          </button>
        ) : (
          <p>첫 일기에 {g.taste.food} 이야기를 남겨 보세요.</p>
        )}
        <details>
          <summary>성장 단계와 점수 보기</summary>
          <p>
            일기와 사진 한 건에 1점, 취향에 맞으면 1점 더 받아요. 캠핑 식탁에 남은 좋아하는 요리는 한 접시에
            2점이에요. 기록이나 캐릭터를 바꾸면 점수도 달라져요.
          </p>
          {levels.map((name, i) => (
            <div key={name}>
              {i <= g.level ? <Check size={15} /> : <Lock size={14} />} {goals[i]}점 · {name}
              <span>{moments[g.taste.actions[i]]}</span>
            </div>
          ))}
        </details>
      </div>
      <div className="growth-invite">
        <span>{g.idea}</span>
        <button
          disabled={busy || !!blocked}
          onClick={async () => {
            wait(true)
            try {
              report(!(await play(g.action)))
            } finally {
              wait(false)
            }
          }}
        >
          {blocked || moments[g.action] + (pair ? ' 제안' : '')}
        </button>
      </div>
      {failed && <p role="alert">지금은 시작할 수 없어요. 잠시 후 다시 시도해 주세요.</p>}
    </div>
  )
}
