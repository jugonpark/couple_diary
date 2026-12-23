import {viewer} from '../account'
import { Fragment } from 'react'
import { Pier } from './Pier'
import { useEffect, useMemo, useState } from 'react'
import { available } from '../travel/wildlife'
import { Fish, Leaf, Mail, Sailboat, Shell, LockKeyhole, Sparkles } from 'lucide-react'
import type { DiaryState } from '../journal/useDiary'
import type { Point } from '../pair'
import { discoveries, fishing, secret, biteDelay, biteEnd, nearbySite, sitePoint, trailOpen } from '../travel/trails'
import './islandHunt.css'

export function IslandHunt({
  d,
  stage,
  spot,
  position,
  go,
}: {
  d: DiaryState
  stage: number
  spot: number
  position: () => { stage: number; point: Point } | undefined
  go: (p: Point) => boolean
}) {
  const pair = d.walking ? d.pair : null
  const home = pair?.house ?? d.house,
    role = pair?.role ?? 0
  const mark = (i: number) => home.marks?.[stage + '-' + i] ?? 0
  const open = trailOpen(home, stage)
  const [busy, setBusy] = useState(false)
  const [note, say] = useState('')
  const cast = home.casts?.[role]
  const [now, tick] = useState(Date.now)
  const age = cast?.stage === stage ? now - cast.at : -1
  const waiting = age >= 0 && age < biteEnd && !markDone(fishing)
  const bite = waiting && age >= biteDelay
  const offset = useMemo(() => (pair ? pair.serverNow - Date.now() : 0), [pair?.serverNow])
  useEffect(() => {
    tick(Date.now() + offset)
    const id = window.setInterval(() => tick(Date.now() + offset), 10000)
    return () => window.clearInterval(id)
  }, [offset])
  function markDone(i: number) {
    return !!(mark(i) & (1 << role)) && !available(home, stage, i, role, now)
  }
  useEffect(() => {
    if (!cast || cast.stage !== stage || spot !== 0) return
    const update = () => {
      const time = Date.now() + offset
      tick(time)
      return time - cast.at >= biteEnd
    }
    if (update()) return
    const id = window.setInterval(() => {
      if (update()) window.clearInterval(id)
    }, 120)
    return () => window.clearInterval(id)
  }, [cast?.at, cast?.stage, stage, spot, offset])
  async function act(j: number) {
    const site = fishing + j,
      s = discoveries[j],
      p = position()
    if (busy) return
    if (!p || p.stage !== stage || !nearbySite(stage, site, p.point, now)) {
      if (!go(sitePoint(stage, site, now))) say('교감이나 이동을 마친 뒤 다시 시도해 주세요.')
      return
    }
    if (markDone(site)) return
    const retry = !!(mark(site) & (1 << role))
    const bonus = available(home, stage, site, role, now)
    const casting = site === fishing && !bite
    const change = casting
      ? { type: 'cast' as const, stage }
      : { type: 'collect' as const, stage, site, retry }
    setBusy(true)
    try {
      const ok = pair
        ? await d.command({ action: 'house', houseChange: change })
        : await d.household(change, 0)
      if (ok) {
        tick(Date.now() + offset)
        say(
          casting
            ? '찌가 잠기면 낚아채세요!'
            : (bonus ? '희귀 발견! ' + bonus.name : s.finds[stage]) + ' · 다이어리 기록 · ' + (viewer?'적립 확인 중':(pair?'핑크별':'별 조각')+' +10'),
        )
      }
    } finally {
      setBusy(false)
    }
  }
  const order = discoveries.map((_, i) => i).sort((a, b) => Number(b === spot) - Number(a === spot))
  return (
    <section className="island-hunt">
      <div className="hunt-note" role="status">
        <strong>
          {open
            ? '비밀길이 열렸어요!'
            : stage === 0
              ? '연못 낚시와 공원 자연 채집'
              : stage === 1
                ? '한강 부두 낚시와 강변 보물'
                : '갯바위 낚시와 해안가 보물(조개·편지 병)'}
        </strong>
        <small>
          {d.error ||
            (spot === 0 &&
              age >= biteEnd &&
              !markDone(fishing) &&
              '물고기가 달아났어요. 다시 던져 볼까요?') ||
            note ||
            (open
              ? '남쪽 산책길 아래 금빛 돌길을 따라가세요.'
              : stage === 0
                ? '서쪽 연못 부두에서 낚시하고, 공원을 걸으며 솔방울·도토리·쪽지를 주워 봐요.'
                : stage === 1
                  ? '한강 부두에서 낚시하고, 강변 산책로에서 조약돌·종이배·소원 병을 찾아봐요.'
                  : '낚시는 부두에서, 조개와 편지 병은 해안가 모래사장에서 랜덤하게 발견할 수 있어요.')}
        </small>
      </div>
      {order.map((j) => {
        const i = j + fishing,
          s = discoveries[j],
          near = spot === j,
          done = markDone(i),
          locked = i === secret && !open
        const Icon = locked
          ? LockKeyhole
          : i === fishing
            ? Fish
            : i === secret
              ? Sparkles
              : i === fishing + 3
                ? Mail
                : stage === 0
                  ? Leaf
                  : stage === 1
                    ? Sailboat
                    : Shell
        const rare = available(home, stage, i, role, now)
        const active = near && i === fishing && waiting
        return (
          <Fragment key={i}>
            <button
              data-ready={near && !locked}
              disabled={busy || locked || (active && !bite) || (near && done)}
              onClick={() => act(j)}
            >
              <Icon size={23} />
              <span>
                {locked ? '비밀 산책길' : s.labels[stage]}
                <small>
                  {locked
                    ? '낚시와 자연 채집을 마치면 공개돼요'
                    : active
                      ? bite
                        ? '지금! 찌가 잠겼어요'
                        : '물고기가 다가오고 있어요…'
                      : rare
                        ? '✦ ' + rare.name + ' 등장!'
                        : done
                          ? s.finds[stage] + (mark(i) === 3 ? ' · 둘이 완성' : ' · 수집 완료')
                          : mark(i)
                            ? '상대가 발견했어요 · 내 몫도 찾아봐요'
                            : s.hint}
                </small>
                {active && (
                  <progress
                    aria-label="낚시 시간"
                    max={bite ? biteEnd - biteDelay : biteDelay}
                    value={bite ? biteEnd - age : age}
                  />
                )}
              </span>
              <strong>
                {locked
                  ? '잠김'
                  : !near
                    ? '가보기'
                    : done
                      ? '완료'
                      : i === fishing
                        ? bite
                          ? '낚아채기'
                          : waiting
                            ? '기다리는 중'
                            : age >= biteEnd
                              ? '다시 던지기'
                              : '낚싯대 던지기'
                        : i === secret
                          ? '발견하기'
                          : '줍기'}
              </strong>
            </button>
            {near && i === fishing && (
              <Pier
                d={d}
                stage={stage}
                near={() => {
                  const pos = position()
                  return pos?.stage === stage && nearbySite(stage, fishing, pos.point)
                }}
              />
            )}
          </Fragment>
        )
      })}
    </section>
  )
}
