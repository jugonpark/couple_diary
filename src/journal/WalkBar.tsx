import { ChevronRight, Heart, Camera } from 'lucide-react'
import type { DiaryState } from './useDiary'

export function WalkBar({
  diary: d,
  capture,
  open,
}: {
  diary: DiaryState
  capture: () => void
  open: () => void
}) {
  const p = d.pair!
  return (
    <div className="walk">
      <div className="walk-status glass">
        <button onClick={open}>
          <i className={p.online ? 'online' : ''} />나 · {p.profiles[p.role].nickname} {' · '}
          {p.partnerWalking
            ? '함께 산책 중'
            : p.online
              ? '상대 접속 중'
              : p.invite
                ? '상대 초대하기'
                : '상대 오프라인'}
        </button>
        <span>
          {d.error ||
            p.outcome?.text ||
            (p.proposal
              ? '교감 제안을 확인해 주세요'
              : p.moment
                ? '방향키나 바닥을 누르면 동작을 멈춰요'
                : '♥ 교감도 ' +
                  p.bond.total +
                  ' · ' +
                  (p.partnerWalking ? '함께할 동작을 골라요' : '바닥이나 방향키로 걸어요'))}
        </span>
      </div>
      <div className="walk-actions glass">
        <button disabled={!!p.moment} onClick={() => d.command({ action: 'hug' })}>
          <Heart fill="#ff999d" />
          하트 보내기
        </button>
        <button onClick={capture}>
          <Camera />
          둘이 한 컷
        </button>
        <button onClick={() => d.command({ action: 'trip' })}>
          다음 장소
          <ChevronRight />
        </button>
        <button onClick={() => d.walk(false)}>산책 끝내기</button>
      </div>
    </div>
  )
}
