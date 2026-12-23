import {viewer} from '../account'
import { useEffect, useMemo, useState } from 'react'
import { Fish, Users } from 'lucide-react'
import { deadline, type Angling } from '../travel/angling'
import { found, seasonalFish, giantFish } from '../travel/wildlife'
import { biteDelay, biteEnd, fishing, nearbySite } from '../travel/trails'
import type { DiaryState } from '../journal/useDiary'

export function Pier({ d, stage, near }: { d: DiaryState; stage: number; near: () => boolean }) {
  const pair = d.walking ? d.pair : null
  const home = pair?.house ?? d.house,
    role = pair?.role ?? 0
  const delta = useMemo(() => (pair ? pair.serverNow - Date.now() : 0), [pair?.serverNow])
  const [time, set] = useState(Date.now)
  const now = time + delta
  const [busy, wait] = useState(false)
  const [message, say] = useState('')
  const fish = seasonalFish(stage, now),
    giant = giantFish(stage)
  const done = !!(found(home, fish) & (1 << role)),
    won = !!found(home, giant)
  const state = home.fishingState
  const line = state?.lines?.[role]
  const age = line?.id === fish.id ? now - line.at : -1
  const cast = age >= 0 && age < biteEnd && !done
  const round = state?.duel?.stage === stage ? state.duel : undefined
  const left = round ? deadline(round) - now : 0
  const live = round && left > 0 ? round : undefined
  const both =
    pair?.partnerWalking && pair.stage === stage && nearbySite(stage, fishing, pair.positions[1 - role])
  const mode = !live ? 'invite' : live.bite === undefined ? 'join' : 'pull'
  const held = live?.pull?.role === role
  const early = live?.bite !== undefined && now < live.bite
  const fast = !!live || cast
  useEffect(() => {
    const id = window.setInterval(() => set(Date.now()), fast ? 100 : 1000)
    return () => window.clearInterval(id)
  }, [fast])
  async function act(mode: Angling['mode'], round?: number) {
    if (!near()) {
      say('부두 가까이 와 주세요.')
      return
    }
    wait(true)
    say('')
    try {
      const change: Angling = { type: 'angle', stage, mode, round }
      const ok = pair
        ? await d.command({ action: 'house', houseChange: change })
        : await d.household(change, 0)
      set(Date.now())
      if (ok && mode === 'catch') say(fish.name + ' · 도감에 등록했어요! '+(viewer?'적립 확인 중':(pair?'핑크별':'별 조각')+' +10'))
    } finally {
      wait(false)
    }
  }
  return (
    <div className="pier">
      <button
        disabled={busy || done || (cast && age < biteDelay) || !!live}
        onClick={() => act(cast ? 'catch' : 'cast', line?.at)}
      >
        <Fish />
        <span>
          {fish.name}
          <small>
            {fish.season} 한정 ·{' '}
            {done
              ? '내 도감에 있어요'
              : cast
                ? age < biteDelay
                  ? '찌가 흔들려요…'
                  : '지금 낚아채세요!'
                : age >= biteEnd
                  ? '놓쳤어요. 다시 도전해요'
                  : '계절 낚시'}
          </small>
        </span>
        <strong>{done ? '완료' : cast ? (age < biteDelay ? '대기' : '낚아채기') : '던지기'}</strong>
      </button>
      <section aria-label="전설 낚시">
        <b>
          <Users size={17} /> 전설 · {giant.name}
        </b>
        <small>
          {won
            ? '둘이 잡았어요! 우리 핑크별 +30'
            : !both
              ? '전체 메뉴에서 함께 산책을 켜고 둘 다 이 부두로 와 주세요.'
              : !live
                ? round
                  ? '놓쳤어요. 다시 도전할까요?'
                  : '입질이 오면 3초 안에 둘 다 당겨요.'
                : mode === 'join'
                  ? live.host === role
                    ? '짝꿍도 섬 탐험을 열고 참여하면 시작해요.'
                    : '짝꿍이 함께 낚시하자고 해요!'
                  : early
                    ? '둘이 낚싯대를 잡았어요. 입질을 기다려요…'
                    : held
                      ? '잘 잡았어요! 짝꿍이 당길 차례예요.'
                      : live.pull
                        ? '짝꿍이 당겼어요! 지금 당겨요!'
                        : '입질이 왔어요! 같이 당겨요!'}
        </small>
        {(won || live?.bite !== undefined) && (
          <svg viewBox="0 0 280 66" width="100%" aria-hidden="true" style={{ maxHeight: 72 }}>
            <ellipse cx="140" cy="53" rx="124" ry="10" fill="#80d5ed" opacity=".17" />
            <path d="M20 50q30 -8 60 0t60 0t60 0t60 0" stroke="#b7f6ff" strokeWidth="2" fill="none" />
            <g
              opacity={won ? 1 : early ? 0.36 : 0.81}
              transform={held ? 'translate(0 -4)' : 'translate(0 1)'}
              fill={'#' + giant.tint.toString(16)}
              stroke="#382d50"
              strokeWidth="1.8"
              strokeLinejoin="round"
            >
              <path d="M95 35Q75 16 57 16L67 35 57 54Q79 52 95 35Z" />
              <path d={stage === 0 ? 'M120 19 Q126 5 157 9L170 24Z' : 'M117 20L129 2 164 19Z'} />
              <path
                d={
                  stage === 1
                    ? 'M86 35 Q128 -3 189 26 L230 33 Q153 73 86 35Z'
                    : 'M86 35 Q165 -14 212 33 Q191 68 86 35Z'
                }
              />
              <path d="M112 43Q164 53 196 43Q163 64 112 43Z" fill="#fff4d7" stroke="none" />
              <path d="M156 32Q142 31 132 44Q148 46 156 32Z" />
              <circle cx="183" cy="29" r="4" fill="#261f3a" />
              <circle cx="184" cy="28" r="1.6" fill="white" stroke="none" />
              <path d="M192 36Q198 40 204 35" fill="none" />
              {[0, 1, 2, 3, 4].map((i) => (
                <circle
                  key={i}
                  cx={119 + i * 11}
                  cy={i % 2 ? 28 : 23}
                  r={stage === 2 ? 3 : 2}
                  fill="#fff3b8"
                  stroke="none"
                />
              ))}
            </g>
            <path
              d="M37 11l3 8 7 2-7 2-3 8-3-8-7-2 7-2ZM239 6l3 10 9 3-9 3-3 10-3-10-9-3 9-3Z"
              fill="#ffe397"
            />
          </svg>
        )}
        {live && (
          <progress
            aria-label="남은 시간"
            value={early ? live.bite! - now : left}
            max={early ? 3500 : live.pull ? 3000 : live.bite ? 9000 : 30000}
          />
        )}
        {!won && (
          <button
            disabled={busy || !both || early || held || (mode === 'join' && live?.host === role)}
            onClick={() => act(mode, live?.at)}
          >
            {mode === 'invite'
              ? '전설 낚시 제안'
              : mode === 'join'
                ? live?.host === role
                  ? '참여 대기'
                  : '함께 잡기'
                : early
                  ? '입질 대기'
                  : held
                    ? '당겼어요'
                    : '힘껏 당기기'}
            {live ? ' · ' + Math.ceil((early ? live.bite! - now : left) / 1000) + '초' : ''}
          </button>
        )}
      </section>
      {(d.error || message) && <small role="status">{d.error || message}</small>}
    </div>
  )
}
