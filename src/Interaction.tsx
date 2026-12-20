import { useRef } from 'react'
import { Check, Cookie, Hand, HandHeart, Heart, Hourglass, X } from 'lucide-react'
import { bondProgress } from './coupleStatus'
import { careActions, affectionLevel, friendship, type Care, type Game } from './game'
import type { DiaryState } from './journal/useDiary'
import { moments } from './moments'
import { flowerById } from './garden/flowerCatalog'
import { type Pair } from './pair'
import './interaction.css'

const icons = { pet: HandHeart, snack: Cookie, hello: Hand }
export type Target = { index: number; x: number; y: number }
export function CareFan({
  target,
  game,
  friend,
  name,
  choose,
}: {
  target: Target
  game: Game
  friend: string
  name: string
  choose: (kind: Care, level: number) => void
}) {
  const panel = useRef<HTMLDivElement>(null)
  const { total, done } = friendship(game, friend)
  return (
    <div
      id="care"
      popover="auto"
      ref={panel}
      aria-label={name + ' 돌보기'}
      style={{ left: target.x, top: target.y }}
    >
      <div className="care-level glass">
        <Heart size={15} fill="#ff8d96" />
        <b>{name}</b> 친밀도 Lv.{affectionLevel(total)}
        <span>{total % 3}/3</span>
        <button aria-label="돌보기 닫기" popoverTarget="care" popoverTargetAction="hide">
          <X size={15} />
        </button>
      </div>
      <div className="care-fan">
        {(Object.keys(careActions) as Care[]).map((k) => {
          const Icon = icons[k]
          const earned = done.includes(k)
          return (
            <button
              className="glass"
              key={k}
              aria-label={careActions[k]}
              title={earned ? '오늘 이미 돌봤어요' : '오늘 첫 교감 +1'}
              onClick={() => {
                panel.current?.hidePopover()
                choose(k, affectionLevel(total))
              }}
            >
              <Icon size={23} fill="currentColor" fillOpacity=".18" />
              {careActions[k]}
              {earned && (
                <i>
                  <Check size={12} />
                </i>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function Bond({ pair }: { pair: Pair }) {
  const total = pair.bond.total
  const {level, title, remaining} = bondProgress(total)
  return (
    <div className="bond">
      <strong>
        <Heart size={15} fill="currentColor" /> Lv.{level} {title}
      </strong>
      <span>
        교감도 {total}
        {remaining ? ' / ' + level * 3 : ''}
      </span>
      <p>
        {pair.partnerWalking
          ? '둘이 끝까지 함께하면 하루에 동작별로 +1 · Lv.2부터 산책길에 하트가 피어요.'
          : '둘 다 산책에 들어오면 동작을 제안할 수 있어요.'}
      </p>
    </div>
  )
}

export function Invitation({ diary: d }: { diary: DiaryState }) {
  const pair = d.pair!
  const { proposal, moment } = pair
  const flower = flowerById(proposal?.flowerId)
  if (!proposal && !moment) return null
  const mine = proposal?.from === pair.role
  const name = proposal?.name ?? moment!.name
  const respond = (action: string) => d.command({ action, id: proposal?.id, momentId: moment?.id })
  return (
    <section className="invitation glass" aria-label="함께하는 동작">
      <div>
        <span className="invite-icon">{moment ? <Heart fill="currentColor" /> : <Hourglass />}</span>
        <div role="status">
          <small>
            {moment
              ? '함께하는 중'
              : mine
                ? '답변을 기다려요'
                : pair.profiles[proposal!.from].nickname + '의 제안'}
          </small>
          <strong>
            {moment?.bouquetFrom !== undefined
              ? '꽃다발을 선물했어요!'
              : proposal?.bouquetNote !== undefined
                ? flower
                  ? flower.name + ' 선물'
                  : '꽃다발 선물'
                : moment?.walk
                  ? '바닥을 눌러 함께 걸어요'
                  : moments[name]}
          </strong>
          {(flower || proposal?.bouquetNote) && (
            <div className="gift-message">
              {flower && (
                <>
                  <b>{flower.meaning}</b>
                  <span>{flower.note}</span>
                </>
              )}
              {proposal?.bouquetNote && <p>{proposal.bouquetNote}</p>}
            </div>
          )}
        </div>
        {proposal && <time>{proposal.seconds}초</time>}
      </div>
      {moment ? (
        <button onClick={() => respond('stopMoment')}>{moment.walk ? '손 놓기' : '그만하기'}</button>
      ) : mine ? (
        <button onClick={() => respond('withdraw')}>제안 취소</button>
      ) : (
        <div className="invite-options">
          <button onClick={() => respond('decline')}>거절하기</button>
          <button onClick={() => respond('accept')}>
            <Heart size={14} fill="currentColor" /> 수락하기
          </button>
        </div>
      )}
    </section>
  )
}
