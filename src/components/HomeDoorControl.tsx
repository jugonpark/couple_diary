import { DoorClosed, DoorOpen, Home } from 'lucide-react'
import type { NavProps } from '../home/sceneContract'
import './HomeDoorControl.css'

export default function HomeDoorControl({
  zone,
  scope,
  busy,
  disabledReason,
  onDoor,
  onReturnHome,
}: NavProps) {
  const isOutdoor = zone === 'outdoor'
  const isVisit = scope === 'visit'
  const doorLabel = isVisit
    ? isOutdoor
      ? '실내 보기'
      : '마당 보기'
    : isOutdoor
      ? '집 안으로'
      : '마당으로'
  const disabled = busy || !!disabledReason

  return (
    <div className="home-door-control" data-zone={zone} data-scope={scope}>
      <button
        type="button"
        className="home-door-control__btn home-door-control__btn--door"
        onClick={onDoor}
        disabled={disabled}
        aria-busy={busy}
        title={disabledReason || doorLabel}
      >
        {isOutdoor ? <DoorClosed size={17} aria-hidden="true" /> : <DoorOpen size={17} aria-hidden="true" />}
        <span>{busy ? '이동 중…' : doorLabel}</span>
      </button>
      {isVisit && (
        <button
          type="button"
          className="home-door-control__btn home-door-control__btn--return"
          onClick={onReturnHome}
          disabled={busy}
        >
          <Home size={16} aria-hidden="true" />
          <span>내 집으로</span>
        </button>
      )}
    </div>
  )
}
