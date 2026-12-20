import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Camera, Heart, Hand, Stars, Mail, Lock, BookHeart, X, RotateCcw } from 'lucide-react'
import type { DiaryState } from '../journal/useDiary'
import { dateKey } from '../game'
import type { PhotoPose } from '../travel/travelCamera'
import '../styles/keepsake.css'

type Props = { diary: DiaryState; close: () => void }
function Sheet({
  children,
  title,
  close,
  busy,
}: {
  children: ReactNode
  title: string
  close: () => void
  busy: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="trip-keepsake"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="keepsake-body">
        <div className="keepsake-heading">
          <strong>{title}</strong>
          <button disabled={busy} aria-label="닫기" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function WishLetter({ diary, close }: Props) {
  const pair = diary.pair!,
    w = pair.rewards!.wish!
  const [draft, write] = useState(''),
    [again, next] = useState(false),
    [busy, set] = useState(false)
  const entry = pair.entries.find((e) => e.id === w.memory)
  const opened = !!w.memory && !again
  const round = w.round + Number(!!w.memory && again)
  async function submit(open: boolean) {
    set(true)
    try {
      if (
        await diary.command({
          action: open ? 'openWishes' : 'sealWish',
          wishRound: round,
          note: open ? undefined : draft.trim(),
        })
      ) {
        write('')
        next(false)
      }
    } finally {
      set(false)
    }
  }
  return (
    <Sheet title="별똥별 소원 편지" close={close} busy={busy}>
      <div className="wish-night">
        <Stars size={26} />
        <b>
          {round}번째 밤 ·{' '}
          {opened
            ? '함께 펼친 소원'
            : w.mine
              ? w.ready
                ? '두 통이 도착했어요'
                : '내 편지를 봉인했어요'
              : '별 하나에 소원 하나'}
        </b>
        <span>
          {opened
            ? '우리 다이어리에 남긴 마음'
            : w.ready
              ? '짝꿍의 편지가 도착했어요'
              : '서로 다른 시간에 남겨도 괜찮아요.'}
        </span>
      </div>
      {opened ? (
        <>
          <div className="wish-paper">{entry?.text ?? '다이어리에서 삭제된 편지예요.'}</div>
          <button className="ink-action" onClick={() => next(true)}>
            <Mail />새 소원 쓰기
          </button>
        </>
      ) : w.mine ? (
        <>
          <div className="wish-paper">{w.mine}</div>
          <button className="ink-action" disabled={!w.ready || busy} onClick={() => submit(true)}>
            {w.ready ? (
              <>
                <BookHeart />두 편지 함께 열기
              </>
            ) : (
              <>
                <Lock />
                짝꿍의 편지를 기다려요
              </>
            )}
          </button>
        </>
      ) : (
        <>
          <textarea
            aria-label="나의 소원"
            className="wish-paper"
            placeholder="우리의 다음 여행에서 꼭 하고 싶은 건…"
            maxLength={240}
            value={draft}
            disabled={busy}
            onChange={(e) => write(e.target.value)}
          />
          <small>봉인한 편지는 수정할 수 없어요. · {draft.length}/240</small>
          <button className="ink-action" disabled={busy || !draft.trim()} onClick={() => submit(false)}>
            <Mail />내 편지 봉인하기
          </button>
        </>
      )}
      {!opened && (
        <small>
          두 통이 모이면 누구든 열 수 있어요. 열기 전에는 상대의 내용을 볼 수 없고, 열면 우리 다이어리에 함께
          기록돼요.
        </small>
      )}
      {diary.error && <small role="alert">{diary.error}</small>}
    </Sheet>
  )
}

export function PoseCamera({
  diary,
  place,
  close,
  shoot,
  canShoot = true,
  eventId,
}: Props & {
  place: string
  shoot: (pose: PhotoPose, wide: boolean) => string | null
  canShoot?: boolean
  eventId?: string
}) {
  const [target, choose] = useState(-1)
  const [pose, select] = useState<PhotoPose>(['heart', 'heart']),
    [wide, zoom] = useState(false),
    [image, preview] = useState(''),
    [take, retry] = useState(0)
  const [note, write] = useState(''),
    [busy, set] = useState(false),
    [done, save] = useState(false),
    [error, fail] = useState('')
  const latest = useRef(shoot)
  latest.current = shoot
  const pair = diary.pair,
    shared = !!pair && !pair.departed && !pair.invite
  useEffect(() => {
    if (done || busy) return
    preview('')
    fail('')
    if (!canShoot) return
    let timer = 0,
      count = 0
    function snap() {
      try {
        const result = latest.current(pose, wide)
        if (result) preview(result)
        else if (++count < 35) timer = window.setTimeout(snap, 120)
        else fail('동작이 끝나면 다시 찍어 주세요.')
      } catch {
        fail('사진을 불러오지 못했어요. 다시 찍어 주세요.')
      }
    }
    timer = window.setTimeout(snap, 100)
    return () => clearTimeout(timer)
  }, [pose, wide, take, canShoot, place])
  async function keep() {
    if (!image || busy) return
    set(true)
    try {
      const ok = eventId
        ? await diary.command({
            action: 'write',
            eventId,
            entry: {
              id: '',
              day: pair!.rewards!.day.replaceAll('-', '.'),
              time: '',
              author: pair!.role,
              kind: '사진',
              text: note.trim(),
              image,
            },
          })
        : await diary.save(
            {
              id: '',
              day: dateKey(Date.now()),
              time: '',
              author: pair?.role ?? 0,
              kind: '사진',
              text: place + ' · ' + (note.trim() || '우리 둘의 여행 한 컷'),
              image,
            },
            false,
            shared,
          )
      if (ok) {
        diary.share(shared)
        save(true)
      }
    } finally {
      set(false)
    }
  }
  const book = shared ? '우리 다이어리' : '내 다이어리'
  return (
    <Sheet title={done ? '사진을 남겼어요' : '우리 둘의 포즈 사진'} close={close} busy={busy}>
      <div className="trip-print">
        {image ? (
          <img src={image} alt={place + '에서 찍은 둘의 사진'} />
        ) : (
          <div role="status">
            {!canShoot
              ? eventId
                ? '짝꿍과 같은 천문 이벤트를 열어 주세요.'
                : '짝꿍과 같은 층에서 찍을 수 있어요.'
              : error || '포즈를 준비하고 있어요…'}
          </div>
        )}
        <b>{place}</b>
      </div>
      {done ? (
        <>
          <small role="status">{book}에 저장했어요.</small>
          <button className="ink-action" onClick={close}>
            여행 계속하기
          </button>
        </>
      ) : (
        <>
          <div className="pose-picks pose-subject" role="group" aria-label="포즈를 바꿀 캐릭터">
            {['둘 다', pair?.profiles[0].nickname || '첫째', pair?.profiles[1].nickname || '둘째'].map(
              (name, i) => (
                <button key={i} aria-pressed={target === i - 1} disabled={busy} onClick={() => choose(i - 1)}>
                  <span>{name}</span>
                </button>
              ),
            )}
          </div>
          <div className="pose-picks">
            {(
              [
                ['heart', '하트', Heart],
                ['wave', '인사', Hand],
                ['jump', '점프', Stars],
              ] as const
            ).map(([id, name, Icon]) => (
              <button
                disabled={busy}
                key={id}
                aria-pressed={target < 0 ? pose.every((p) => p === id) : pose[target] === id}
                onClick={() => select([target === 1 ? pose[0] : id, target === 0 ? pose[1] : id])}
              >
                <Icon size={17} />
                {name}
              </button>
            ))}
          </div>
          <div className="pose-picks">
            <button disabled={busy} aria-pressed={!wide} onClick={() => zoom(false)}>
              인물 중심
            </button>
            <button disabled={busy} aria-pressed={wide} onClick={() => zoom(true)}>
              풍경까지
            </button>
            <button disabled={busy} onClick={() => retry(take + 1)}>
              <RotateCcw size={15} />
              재촬영
            </button>
          </div>
          <input
            aria-label="사진 한 줄 기록"
            maxLength={100}
            value={note}
            placeholder="이 순간을 한 줄로 남겨요"
            onChange={(e) => write(e.target.value)}
          />
          <button className="ink-action" disabled={!image || busy} onClick={keep}>
            <Camera />
            {book}에 저장
          </button>
          {diary.error && <small role="alert">{diary.error}</small>}
        </>
      )}
    </Sheet>
  )
}
