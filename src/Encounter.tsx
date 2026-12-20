import { useEffect, useState } from 'react'
import { Heart, HeartHandshake, Handshake, HandHeart, X } from 'lucide-react'
import type { Pair, Role, Point, Profiles } from './pair'
import { positions } from './shop/interior'
import { startHolding, steer, sampleWalk, handPositions } from './characters/handWalk'
import type { DiaryState } from './journal/useDiary'
import { moments } from './moments'
import { rooms } from './shop/interior'
import { encounterSeconds, type Encounter } from './characters/affection'
import './encounter.css'

const icons = { hold: Handshake, hug: HeartHandshake, kiss: Heart }
export function useEncounter(
  pair: Pair | null,
  diary: DiaryState,
  place: Encounter['place'],
  role: Role,
  profiles: Profiles,
  disabled: boolean,
) {
  const [local, set] = useState<Encounter>()
  const [open, toggle] = useState(false)
  const event = pair ? pair.encounter : local
  const garden = place === 'garden'
  const here = event && (event.place === 'garden') === garden ? event : undefined
  const active = here?.start != null ? here : undefined
  const available = !pair || (garden ? pair.partnerGardening : pair.partnerHome)
  useEffect(() => {
    if (!local || local.walk) return
    const timer = setTimeout(() => set(undefined), Math.max(0, local.until - Date.now()))
    return () => clearTimeout(timer)
  }, [local])
  useEffect(() => {
    if (here || disabled) toggle(false)
  }, [here?.id, disabled])
  function play(name: Encounter['name']) {
    if (pair) void diary.command({ action: 'encounter', moment: name, place })
    else {
      const start = Date.now()
      const next: Encounter = {
        name,
        from: role,
        id: String(start),
        place,
        start,
        until: start + encounterSeconds * 1000,
      }
      if (name === 'hold') next.walk = startHolding(next, positions(diary.house), diary.life.layout)
      set(next)
    }
  }
  function moveHands(point: Point) {
    if (!active?.walk) return
    if (pair) void diary.command({ action: 'handStep', id: active.id, point })
    else
      set((prev) =>
        prev?.walk
          ? {
              ...prev,
              walk: steer(prev.walk, Date.now(), point, {
                place,
                plan: positions(diary.house),
                decor: diary.life.layout,
              }),
            }
          : prev,
      )
  }
  function cancel() {
    if (pair && here) void diary.command({ action: 'endEncounter', id: here.id })
    else {
      if (active?.walk && place !== 'garden' && Date.now() >= active.walk.at) {
        const stops = handPositions(sampleWalk(active.walk, Date.now()).center, profiles)
        stops.forEach(([x, z], i) => void diary.household({ type: 'step', room: place, x, z }, i as Role))
      }
      set(undefined)
    }
    toggle(false)
  }
  const received = here && here.from !== role && !active
  const label = here && moments[here.name]
  const menu =
    here || open ? (
      <div className="tender-menu" role="group" aria-label="둘이 교감하기">
        {here ? (
          <>
            <strong aria-live="polite">
              {active
                ? { hold: '손잡고 산책 중 · 갈 곳을 눌러요', hug: '따뜻하게 안아 줘요', kiss: '볼에 살짝 뽀뽀해요' }[
                    active.name
                  ]
                : received
                  ? (here.place === 'garden' ? '정원' : rooms[here.place]) + '에서 ' + label + ' 어때요?'
                  : label + ' · 답을 기다려요'}
            </strong>
            {received && (
              <button onClick={() => void diary.command({ action: 'joinEncounter', id: here.id })}>
                수락하기
              </button>
            )}
          </>
        ) : available ? (
          (Object.keys(icons) as Encounter['name'][]).map((name) => {
            const Icon = icons[name]
            return (
              <button key={name} onClick={() => play(name)}>
                <Icon size={17} />
                {moments[name]}
              </button>
            )
          })
        ) : (
          <strong>짝꿍이 {garden ? '정원' : '집'}에 들어오면 제안할 수 있어요</strong>
        )}
        <button
          aria-label={
            active?.walk
              ? '손 놓기'
              : here
                ? received
                  ? '거절하기'
                  : active
                    ? '교감 끝내기'
                    : '제안 취소'
                : '교감 메뉴 닫기'
          }
          onClick={cancel}
        >
          {active?.walk ? '손 놓기' : received ? '다음에' : <X size={17} />}
        </button>
      </div>
    ) : null
  return {
    moveHands,
    active,
    menu,
    here,
    trigger: (
      <button
        className="tender-launch"
        aria-label="교감하기"
        aria-expanded={!!menu}
        disabled={disabled || !!here}
        onClick={() => toggle(!open)}
      >
        <HandHeart size={18} />
        교감
      </button>
    ),
  }
}
