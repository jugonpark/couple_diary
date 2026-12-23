import { BeaconTrip, Passport, PassportKey } from './BeaconTrip'
import { useState } from 'react'
import { Check, Lock, Sparkles, Star, Waves, Heart, Shirt, Moon } from 'lucide-react'
import type { DiaryState } from '../journal/useDiary'
import { promotion } from '../content'
import { calendar, prizes as normalPrizes, weeklyGoal, unlocked, type Claim } from '../seasonPass'
import { bondProgress } from '../coupleStatus'
import { artwork } from '../characters/paper'
import '../styles/rewardBook.css'

type Props = {
  diary: DiaryState
  walk: (greeting?: boolean) => void
  gardenHint: string
  garden: () => void
  question: () => void
}
const stars = [
  [19, 27],
  [81, 27],
  [31, 16],
  [69, 16],
  [41, 36],
  [59, 36],
]
export function RewardBook({ diary, walk, garden, gardenHint, question }: Props) {
  const [passport, openPassport] = useState(false)
  const [sky, watch] = useState(false)
  const [island, visit] = useState(false)
  const [busy, wait] = useState(false)
  const [notice, say] = useState('')
  const pair = diary.pair,
    pass = pair?.rewards
  if (!pair || !pass) return null
  const event=promotion(pass.day)
  const prizes=event?.prizes ?? normalPrizes
  const { role, bond, profiles } = pair
  const { level, title, remaining } = bondProgress(bond.total)
  const { quest } = calendar(pass.day)
  const lit = stars.filter((_, i) => pass.lights & (1 << i)).length
  async function run(input: Parameters<DiaryState['command']>[0], message: string) {
    if (busy) return
    wait(true)
    say('')
    try {
      if (await diary.command(input)) say(message)
    } finally {
      wait(false)
    }
  }
  function collect(kind: Claim) {
    const taken = pass!.claimed[kind]
    return (
      <button
        className="prize"
        disabled={busy || taken}
        data-prize={kind}
        onClick={() =>
          run(
            { action: 'claimPrize', prize: kind, answerDay: pass!.day },
            (kind==='attendance'?'별 조각 ':'우리 핑크별 ') + prizes[kind] + '개를 받았어요!',
          )
        }
      >
        {taken ? (
          <>
            <Check size={16} />
            받음
          </>
        ) : (
          <>
            <Star size={15} fill={kind==='attendance'?'#ffd473':'#ff86a5'} />{kind==='attendance'?'별 조각':'핑크별'} +{prizes[kind]} 받기
          </>
        )}
      </button>
    )
  }
  const feedback = (
    <div role="status" className="reward-note">
      {diary.error || notice}
    </div>
  )
  if (passport)
    return (
      <Passport
        diary={diary}
        back={() => openPassport(false)}
        enter={() => {
          openPassport(false)
          visit(true)
        }}
      />
    )
  if (island && unlocked(bond.total, 4) && !sky)
    return <BeaconTrip diary={diary} back={() => visit(false)} sky={() => watch(true)} />
  if (sky && unlocked(bond.total, 4))
    return (
      <section className="night-trip">
        <div className="book-row">
          <button
            onClick={() => {
              watch(false)
              say('')
            }}
          >
            ‹ 돌아가기
          </button>
          <b>별빛 등대섬</b>
          <span>{lit} / 6</span>
        </div>
        <div className="constellation" data-finale={level === 5}>
          <svg viewBox="0 0 300 330" aria-hidden="true">
            <defs>
              <linearGradient id="dusk" x2="0" y2="1">
                <stop stopColor="#211e52" />
                <stop offset=".58" stopColor="#ac7da7" />
                <stop offset="1" stopColor="#28578a" />
              </linearGradient>
            </defs>
            <rect width="300" height="330" fill="url(#dusk)" />
            {Array.from({ length: 48 }, (_, i) => (
              <circle
                key={i}
                cx={(i * 73) % 300}
                cy={(i * 37) % 165}
                r={(i % 3) * 0.5 + 0.4}
                fill="#fff9dc"
                opacity=".65"
              />
            ))}
            <path d="M0 179 Q34 135 64 169 T147 176 T217 168 T300 154 V200 H0Z" fill="#57507d" />
            <path d="M0 181 H300 V330 H0Z" fill="#33678c" />
            {Array.from({ length: 26 }, (_, i) => (
              <path
                key={i}
                d={'M' + ((i * 73) % 300) + ' ' + (185 + ((i * 41) % 142)) + 'h' + (6 + (i % 5) * 4)}
                stroke="#9cdefa"
                strokeWidth="2"
                opacity=".6"
              />
            ))}
            <path d="M93 163 L-20 119V167L93 173Z" fill="#ffe69b" opacity=".4" />
            <path d="M80 232L88 163H106L114 232Z" fill="#fff1cd" />
            <path d="M84 193L110 183L111 198L82 209Z" fill="#df6a75" />
            <rect
              x="84"
              y="154"
              width="26"
              height="19"
              rx="4"
              fill="#ffe495"
              stroke="#824555"
              strokeWidth="4"
            />
            <path d="M77 153L97 136L117 153Z" fill="#d75c69" />
            <ellipse cx="150" cy="260" rx="124" ry="40" fill="#25516a" />
            <ellipse cx="150" cy="250" rx="117" ry="40" fill="#edbd9c" />
            <ellipse cx="150" cy="242" rx="113" ry="36" fill="#82b5a1" />
            <ellipse cx="150" cy="250" rx="66" ry="21" fill="#fff2bf" />
            {lit === 6 && (
              <path
                d="M150 142 Q20 94 57 59Q93 19 150 65Q201 17 243 59Q280 94 150 142Z"
                fill="#ff96bc44"
                stroke="#ffeaba"
                strokeDasharray="4 4"
                strokeWidth="2"
              />
            )}
          </svg>
          {profiles.map((person, i) => (
            <img className="isle-friend" key={i} alt={person.nickname} src={artwork[person.species]} />
          ))}
          {stars.map(([x, y], i) => {
            const on = !!(pass.lights & (1 << i)),
              mine = i % 2 === role
            return (
              <button
                key={i}
                style={{ left: x + '%', top: y + '%' }}
                data-lit={on}
                aria-label={(mine ? '내' : '짝꿍의') + ' 별 ' + (1 + Math.floor(i / 2)) + (on ? ' 밝힘' : '')}
                disabled={busy || on || !mine}
                onClick={() => run({ action: 'lightStar', light: i }, '별 하나가 반짝이기 시작했어요.')}
              >
                <Star size={25} fill="currentColor" />
              </button>
            )
          })}
        </div>
        <h3>{lit === 6 ? '우리만의 별자리가 피었어요' : '여섯 개의 별, 하나의 마음'}</h3>
        <p>
          {lit === 6
            ? '처음 완성한 순간을 우리 달력에 남겼어요.'
            : '노란 별 세 개를 눌러 밝혀 주세요. 연보라색 별은 짝꿍 몫이에요. 다른 시간에 와도 이어져요.'}
        </p>
        {lit < 6 && feedback}
      </section>
    )
  return (
    <section className="reward-book">
      {event && <p className="reward-note">{event.title} · {event.end}까지</p>}
      <PassportKey diary={diary} open={() => openPassport(true)} />
      <div className="book-row">
        <b>오늘의 출석 선물</b>
        {collect('attendance')}
      </div>
      {feedback}
      <div className="quest-paper">
        <small>오늘의 커플 퀘스트 · 서울 자정에 변경</small>
        <h3>{quest.title}</h3>
        <small>
          {pass.done
            ? '오늘의 퀘스트를 함께 마쳤어요!'
            : quest.key === 'daily:water'
              ? gardenHint
              : quest.key === 'daily:photo'
                ? '둘 다 산책 중일 때 ‘둘이 한 컷’을 눌러요.'
                : pair.daily.today.mine
                  ? '내 답을 보냈어요. 짝꿍의 답을 기다려요.'
                  : '오늘의 질문에 각자 한 줄씩 답해요.'}
        </small>
        <div className="book-row">
          <span>한 사람당 핑크별 {prizes.quest}개</span>
          {pass.done ? (
            collect('quest')
          ) : (
            <button
              onClick={
                quest.key === 'daily:question'
                  ? question
                  : quest.key === 'daily:water'
                    ? garden
                    : () => walk()
              }
            >
              {quest.action} ›
            </button>
          )}
        </div>
      </div>
      <div className="week-paper">
        <div className="book-row">
          <b>이번 주 함께 모은 하트</b>
          <strong>
            {Math.min(pass.count, weeklyGoal)} / {weeklyGoal}
          </strong>
        </div>
        <div className="heart-track">
          {Array.from({ length: weeklyGoal }, (_, i) => (
            <Heart key={i} fill={pass.count > i ? 'currentColor' : 'none'} />
          ))}
        </div>
        <div className="book-row">
          <small>월요일부터 교감도 5점 모으기</small>
          {pass.count >= weeklyGoal ? collect('week') : <b>★ {prizes.week}</b>}
        </div>
      </div>
      <div className="book-row">
        <h3>
          Lv.{level} · {title}
        </h3>
        <small>{remaining ? '다음 레벨까지 ♥ ' + remaining : '최고 레벨'}</small>
      </div>
      {[
        {
          icon: Sparkles,
          name: '별빛 인사',
          hint: '함께 산책 → 교감하기에서 제안',
          go: () => walk(true),
          label: '산책하기',
        },
        {
          icon: Shirt,
          name: '별빛 커플 케이프',
          hint: pass.ribbons[role] ? '지금 산책과 집에서 착용 중이에요.' : '둘이 함께 별빛 케이프를 둘러요.',
          go: () =>
            run(
              { action: 'wearRibbon', ribbon: !pass.ribbons[role] },
              pass.ribbons[role] ? '별빛 커플 케이프를 벗겼어요.' : '별빛 커플 케이프를 착용했어요!',
            ),
          label: pass.ribbons[role] ? '벗기기' : '착용하기',
        },
        {
          icon: Waves,
          name: '비밀 여행 · 별빛 등대섬',
          hint: '등대 전망대에서 별똥별을 만나요.',
          go: () => {
            say('')
            visit(true)
          },
          label: '떠나기',
        },
        {
          icon: Moon,
          name: '오로라의 밤',
          hint: '등대섬에 오로라가 펼쳐져요.',
          go: () => {
            say('')
            visit(true)
          },
          label: '감상하기',
        },
      ].map(({ icon: Icon, name, hint, go, label }, i) => (
        <div className="reward-row" key={name}>
          <Icon size={19} />
          <div>
            <b>{name}</b>
            <small>{hint}</small>
          </div>
          {level >= i + 2 ? (
            <button disabled={busy || !go} onClick={go}>
              {label}
            </button>
          ) : (
            <span>
              <Lock size={13} /> Lv.{i + 2}
            </span>
          )}
        </div>
      ))}
    </section>
  )
}
