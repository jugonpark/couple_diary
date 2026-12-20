import { useState } from 'react'
import {
  Heart,
  Check,
  ChevronRight,
  Camera,
  Sprout,
  LockKeyhole,
  BookHeart,
  Send,
  MessagesSquare,
} from 'lucide-react'
import { answerLimit, progress, type Question } from './daily'
import { artwork } from './characters/paper'
import type { DiaryState } from './journal/useDiary'
import type { Pair } from './pair'
import './sharedDay.css'
import { RewardBook } from './components/RewardBook'

export function DayLink({ pair, open }: { pair: Pair | null; open: () => void }) {
  const daily = pair?.daily
  const label =
    !daily || pair?.invite
      ? '둘이 시작하기'
      : daily.today.memory
        ? '답변 공개'
        : daily.today.partnerReady
          ? '답변 도착'
          : daily.today.mine
            ? '답변 대기'
            : '오늘의 질문'
  return (
    <button className="day-link" aria-label="함께한 하루" onClick={open}>
      <BookHeart size={20} />
      <b>함께한 하루</b>
      <small>
        {label}
        {daily && !pair?.invite ? ' · ' + progress(daily) + '/3' : ''}
      </small>
      <ChevronRight size={16} />
    </button>
  )
}

type Props = {
  rewardPage?: boolean
  diary: DiaryState
  connect: () => void
  garden: () => void
  walk: (greeting?: boolean) => void
  read: (q: Question) => void
}
export function SharedDay({ diary, connect, garden, walk, read, rewardPage }: Props) {
  const p = diary.pair
  const [rewards, showRewards] = useState(!!rewardPage)
  const [previous, choose] = useState(false)
  const { answerDrafts: drafts, setAnswerDrafts: update } = diary
  const [busy, wait] = useState(false)
  if (!p || p.invite)
    return (
      <div className="day-start">
        <div>
          <img src={artwork.bear} alt="곰" />
          <Heart fill="currentColor" />
          <img src={artwork.raccoon} alt="라쿤" />
        </div>
        <h3>같은 질문, 두 사람의 이야기</h3>
        <p>
          각자 답을 남기면 두 답이 함께 열려요.
          <br />
          꽃을 키우고 사진도 찍으며 교감도를 모아 보세요.
        </p>
        <button className="day-primary" onClick={connect}>
          {p ? '초대 코드 보기' : '둘만의 방 연결하기'}
          <ChevronRight size={17} />
        </button>
      </div>
    )
  const d = p.daily,
    other = p.profiles[1 - p.role],
    me = p.profiles[p.role]
  const q = previous && d.yesterday ? d.yesterday : d.today
  const draft = drafts[q.day] ?? ''
  const count = progress(d)
  const waiting = p.beds.find((b) => b && b.bloomAt === null && b.planter !== p.role)
  const planted = p.beds.some((b) => b && b.bloomAt === null)
  const gardenHint = waiting
    ? '짝꿍이 심은 꽃에 물을 주세요.'
    : planted
      ? '상대가 물을 주면 완성돼요.'
      : '한 명이 심고 다른 한 명이 물을 줘요.'
  async function submit() {
    if (!draft.trim() || busy) return
    wait(true)
    const ok = await diary.command({ action: 'answerDay', answerDay: q.day, answer: draft })
    if (ok) update((prev) => ({ ...prev, [q.day]: '' }))
    wait(false)
  }
  return (
    <div className="shared-day">
      {p.rewards && (
        <div className="day-switch">
          <button aria-pressed={!rewards} onClick={() => showRewards(false)}>
            질문 · 미션
          </button>
          <button aria-pressed={rewards} onClick={() => showRewards(true)}>
            출석 · 해금{!p.rewards.claimed.attendance ? ' ✦' : ''}
          </button>
        </div>
      )}
      {p.rewards && rewards ? (
        <RewardBook
          gardenHint={gardenHint}
          diary={diary}
          garden={garden}
          walk={walk}
          question={() => {
            choose(false)
            showRewards(false)
          }}
        />
      ) : (
        <>
          <div className="day-date">
            <span>{q.day.replaceAll('-', '. ')} · 서울 기준</span>
            {d.yesterday && (
              <button disabled={busy} onClick={() => choose(!previous)}>
                {previous ? '오늘로 돌아가기' : d.yesterday.memory ? '어제의 답변' : '어제의 질문'}
              </button>
            )}
          </div>
          <div className="day-letter">
            <div className="day-faces">
              {[me, other].map((person, i) => (
                <div key={i}>
                  <img alt={person.nickname} src={artwork[person.species]} />
                  <small>
                    {(i ? q.partnerReady : q.mine) ? <Check size={14} /> : <LockKeyhole size={12} />}{' '}
                    {i ? person.nickname : '나'}
                  </small>
                </div>
              ))}
              <Heart className="day-love" size={23} fill="currentColor" />
            </div>
            <b>{previous && d.yesterday ? '어제' : '오늘'}의 질문</b>
            <h3>{q.prompt}</h3>
            {q.mine ? (
              <div className="day-answers" aria-live="polite">
                <div>
                  <b>{me.nickname} · 나</b>
                  <p>{q.mine}</p>
                </div>
                <div>
                  <b>{other.nickname}</b>
                  {q.partner ? (
                    <p>{q.partner}</p>
                  ) : (
                    <p className="day-locked">
                      <LockKeyhole size={15} />
                      아직 답변을 기다리고 있어요.
                    </p>
                  )}
                </div>
                {q.memory ? (
                  <button className="day-record" onClick={() => read(q)}>
                    <BookHeart size={16} />
                    우리 달력에서 보기
                    <ChevronRight size={15} />
                  </button>
                ) : (
                  <small>내 답변은 상대가 답을 보낼 때까지 나만 볼 수 있어요.</small>
                )}
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void submit()
                }}
              >
                <p role="status">
                  {q.partnerReady
                    ? other.nickname + '의 답변이 도착했어요. 내 답을 보내면 함께 열려요.'
                    : '두 사람 모두 답하면 우리 달력에 함께 남아요.'}
                </p>
                <textarea
                  rows={3}
                  maxLength={answerLimit}
                  disabled={busy}
                  aria-label="내 답변"
                  placeholder="지금 떠오른 마음을 적어 보세요."
                  value={draft}
                  onChange={(e) => update({ ...drafts, [q.day]: e.target.value })}
                />
                <div>
                  <small>보낸 뒤에는 수정할 수 없어요.</small>
                  <small>
                    {draft.length} / {answerLimit}
                  </small>
                </div>
                <button className="day-primary" disabled={!draft.trim() || busy} type="submit">
                  <Send size={16} />
                  {busy ? '보내는 중…' : '답변 보내기'}
                </button>
              </form>
            )}
            {diary.error && <p role="alert">{diary.error}</p>}
          </div>
          <div className="day-progress">
            <h3>
              오늘의 커플 미션 <span>{count} / 3</span>
            </h3>
            <small role="status">{count === 3 ? '모두 완료 · 교감도 +3' : '미션마다 교감도 +1'}</small>
          </div>
          <div className="day-meter" aria-hidden>
            {[1, 2, 3].map((i) => (
              <i key={i} data-full={count >= i} />
            ))}
          </div>
          <div className="day-tasks">
            {[
              {
                Icon: MessagesSquare,
                title: '같은 질문에 답하기',
                hint: d.today.memory
                  ? '우리 달력에 두 답을 남겼어요.'
                  : d.today.mine
                    ? '내 답변을 보냈어요.'
                    : d.today.partnerReady
                      ? '상대가 먼저 답했어요.'
                      : '각자 한 줄씩 남겨 보세요.',
                complete: !!d.today.memory,
                go: () => {
                  choose(false)
                  requestAnimationFrame(() => {
                    document.querySelector('.day-letter')?.scrollIntoView({ block: 'nearest' })
                    document.querySelector<HTMLTextAreaElement>('.day-letter textarea')?.focus()
                  })
                },
              },
              {
                Icon: Sprout,
                title: '한 송이 함께 키우기',
                hint: d.water ? '함께 꽃을 돌봤어요.' : gardenHint,
                complete: d.water,
                go: garden,
              },
              {
                Icon: Camera,
                title: '함께 산책하며 사진 찍기',
                hint: d.photo
                  ? '오늘의 사진을 남겼어요.'
                  : p.partnerWalking
                    ? '상대가 산책 중이에요. 둘이 한 컷을 눌러요.'
                    : '둘 다 산책 중일 때 ‘둘이 한 컷’을 눌러요.',
                complete: d.photo,
                go: () => walk(),
              },
            ].map(({ Icon, title, hint, complete, go }) => (
              <button key={title} disabled={busy || complete} data-done={complete} onClick={go}>
                <Icon size={21} />
                <span>
                  <b>{title}</b>
                  <small>{hint}</small>
                </span>
                {complete ? (
                  <em>
                    <Check size={15} />
                    완료
                  </em>
                ) : (
                  <ChevronRight size={17} />
                )}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
