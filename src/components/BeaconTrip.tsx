import { useRef, useEffect, useState } from 'react'
import {
  Camera,
  Mail,
  BookHeart,
  ChevronRight,
  ArrowLeft,
  TreePine,
  Sailboat,
  Shell,
  Telescope,
  Stars,
  Footprints,
  ArrowUp,
  ArrowDown,
  Check,
} from 'lucide-react'
import type { DiaryState } from '../journal/useDiary'
import { skyEvents, moonPath } from '../travel/skyEvents'
import { CelestialNight } from './CelestialNight'
import { featured, eventFor, periodOf } from '../travel/celestial'
import { SkyWatch } from './SkyWatch'
import { lighthouse } from '../travel/lighthouse'
import { passportPrizes, unlocked } from '../seasonPass'
import '../styles/beacon.css'
import { WishLetter, PoseCamera } from './TripKeepsake'

const stops = ['집 앞 공원', '한강 피크닉', '바닷가 캠핑', '별빛 등대섬']
function count(mask: number) {
  return stops.filter((_, i) => mask & (1 << i)).length
}
type Props = { diary: DiaryState; back: () => void }
export function PassportKey({ diary, open }: { diary: DiaryState; open: () => void }) {
  const n = count(diary.pair!.rewards!.stamps)
  return (
    <button className="pass-key" onClick={open}>
      <BookHeart /> 공동 여행 여권 <span>{n} / 4</span>
      <ChevronRight size={18} />
    </button>
  )
}
export function Passport({ diary, back, enter }: Props & { enter: () => void }) {
  const p = diary.pair!,
    pass = p.rewards!,
    n = count(pass.stamps)
  const [busy, set] = useState(false)
  const [notice, say] = useState('')
  return (
    <div className="our-pass">
      <button onClick={back}>
        <ArrowLeft size={18} /> 출석 · 해금
      </button>
      <div className="pass-title">
        <BookHeart />
        <b>공동 여행 여권</b>
        <span>{n} / 4</span>
      </div>
      <p>둘 중 한 명이 도착하면 함께 도장을 받아요.</p>
      <div className="pass-map">
        {[TreePine, Sailboat, Shell, Telescope].map((Icon, i) => {
          const stamped = !!(pass.stamps & (1 << i))
          return (
            <div key={i} data-ink={stamped}>
              <div>
                <Icon size={31} />
                <small>TRIP · 0{i + 1}</small>
              </div>
              <b>{stops[i]}</b>
              <small>
                {stamped ? '방문 완료' : i === 3 && !unlocked(p.bond.total, 4) ? '친밀도 Lv.4' : '방문 전'}
              </small>
            </div>
          )
        })}
      </div>
      {unlocked(p.bond.total, 4) && (
        <button className="pass-sail" onClick={enter}>
          <Telescope size={18} /> 등대섬으로 떠나기
        </button>
      )}
      <b>도장 선물 · 각자 한 번씩</b>
      {passportPrizes.map((amount, i) => {
        const taken = !!(pass.redeemed & (1 << i)),
          need = (i + 1) * 2
        return (
          <div className="pass-gift" key={i}>
            <span>
              {need}곳 · 핑크별 {amount}개
            </span>
            <button
              disabled={busy || taken || n < need}
              onClick={async () => {
                set(true)
                try {
                  if (await diary.command({ action: 'redeemPassport', milestone: i }))
                    say('우리 핑크별 ' + amount + '개를 받았어요.')
                } finally {
                  set(false)
                }
              }}
            >
              {taken ? (
                <>
                  <Check size={16} />
                  받음
                </>
              ) : n < need ? (
                need - n + '곳 더'
              ) : (
                '받기'
              )}
            </button>
          </div>
        )
      })}
      <small>
        {n === 4
          ? '완주 선물 · 전망대에 황금 유성우가 내려요!'
          : '네 곳을 모두 방문하면 황금 유성우가 열려요.'}
      </small>
      <small role="status">{diary.error || notice}</small>
    </div>
  )
}

export function BeaconTrip({ diary, back, sky }: Props & { sky: () => void }) {
  const ref = useRef<HTMLDialogElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    scene = useRef<ReturnType<typeof lighthouse> | null>(null)
  const pair = diary.pair!,
    latest = useRef(pair)
  latest.current = pair
  const [deck, climb] = useState(false),
    [near, approach] = useState(false)
  const [panel, show] = useState<'wish' | 'photo' | 'scope' | 'events' | null>(null)
  const [approaching, walking] = useState(false)
  const [shower, rain] = useState(0)
  const gold = pair.rewards?.stamps === 15
  const events = skyEvents(pair.rewards!.day)
  const meteor = pair.rewards?.meteor
  useEffect(() => {
    if (deck && meteor) rain(meteor)
  }, [meteor, deck])
  const peer = pair.rewards?.companion
  const invited = eventFor(peer?.event),
    headline = invited ?? featured(pair.rewards!.day)
  const [failed, fail] = useState(false)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    try {
      scene.current = lighthouse(
        canvas.current!,
        () => latest.current,
        diary.setBeacon,
        approach,
        (state) => {
          walking(state === 'walking')
          if (state === 'ready') {
            diary.setError('')
            show('scope')
          }
        },
      )
    } catch (e) {
      console.error(e)
      fail(true)
    }
    return () => {
      scene.current?.dispose()
      diary.setBeacon(null)
      dialog.close()
    }
  }, [diary.setBeacon])
  const status = diary.syncFailed
    ? '다시 연결 중'
    : !peer
      ? '나 홀로 탐험'
      : peer.deck === deck
        ? '둘이 함께'
        : peer.deck
          ? '짝꿍은 전망대에 있어요'
          : '짝꿍은 해변에 있어요'
  return (
    <dialog
      className="beacon-trip"
      ref={ref}
      aria-label="별빛 등대섬 탐험"
      onCancel={(e) => {
        e.preventDefault()
        back()
      }}
      data-deck={deck}
    >
      <div
        className="isle-sky"
        data-gold={deck && gold && !!meteor}
        data-aurora={unlocked(pair.bond.total, 5)}
      >
        <svg className="isle-moon" role="img" aria-label={events.name} viewBox="0 0 100 100">
          <path d={moonPath(events.phase)} fill="#fff0bd" />
        </svg>
        {Array.from({ length: 85 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 71.51) % 100) + '%',
              top: ((i * 29.232) % 96) + '%',
              opacity: 0.35 + (i % 6) * 0.12,
            }}
          />
        ))}
        <div key={shower}>
          {Array.from({ length: meteor ? (gold && deck ? 16 : 9) : events.shower ? 7 : 1 }, (_, i) => (
            <em
              key={i}
              style={{
                left: 24 + ((i * 37) % 83) + '%',
                top: ((i * 13) % 45) + '%',
                animationDelay: i * (shower ? 0.34 : 1.65) + 's',
              }}
            />
          ))}
        </div>
      </div>
      <div className="isle-sea">
        {Array.from({ length: 75 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 43.72) % 100) + '%',
              top: ((i * 17.3) % 100) + '%',
              animationDelay: -(i % 6) + 's',
            }}
          />
        ))}
      </div>
      <canvas aria-label="섬을 눌러 걷거나 방향키로 이동" ref={canvas} />
      <header>
        <button aria-label="탐험 마치기" onClick={back}>
          <ArrowLeft />
        </button>
        <div>
          <strong>{deck ? '등대 전망대' : '별빛 등대섬'}</strong>
          <small>{status}</small>
        </div>
        <button onClick={sky}>
          <Stars size={18} />
          별자리
        </button>
      </header>
      <div className="island-tools">
        {deck && (
          <button aria-label="망원경" onClick={() => scene.current?.approachScope()}>
            <Telescope size={18} />
            망원경
          </button>
        )}
        {deck && (
          <button
            disabled={approaching}
            aria-label="소원 편지"
            onClick={() => {
              diary.setError('')
              show('wish')
              void diary.command({ action: 'meteor' })
            }}
          >
            <Mail size={18} />
            소원 편지{pair.rewards?.wish?.ready ? ' ✦' : ''}
          </button>
        )}
        <button
          disabled={approaching}
          onClick={() => {
            diary.setError('')
            show('photo')
          }}
        >
          <Camera size={18} />
          포즈 사진
        </button>
      </div>
      {deck && (
        <button
          disabled={approaching}
          className="event-key"
          aria-label="천문 달력"
          onClick={() => {
            diary.setError('')
            show('events')
          }}
        >
          <Stars size={16} />
          {invited
            ? '짝꿍 관측 중'
            : periodOf(headline, pair.rewards!.day) === '오늘의 관측'
              ? '오늘의 관측'
              : '천문 달력'}{' '}
          · {headline.title}
          <ChevronRight size={15} />
        </button>
      )}
      {panel === 'events' && (
        <CelestialNight
          diary={diary}
          close={() => show(null)}
          shoot={(pose, wide, event) => scene.current?.posePhoto(pose, wide, event) ?? null}
        />
      )}
      {panel === 'scope' && <SkyWatch diary={diary} close={() => show(null)} />}
      {panel === 'wish' && pair.rewards?.wish && <WishLetter diary={diary} close={() => show(null)} />}
      {panel === 'photo' && (
        <PoseCamera
          diary={diary}
          close={() => show(null)}
          place={deck ? '별빛 등대섬 전망대' : '별빛 등대섬'}
          canShoot={peer?.deck === deck}
          shoot={(pose, wide) => scene.current?.posePhoto(pose, wide) ?? null}
        />
      )}
      <footer>
        <span role="status">
          {failed
            ? '3D 화면을 열 수 없어요.'
            : approaching
              ? '망원경으로 걸어가고 있어요…'
              : diary.error ||
                (deck
                  ? meteor
                    ? gold
                      ? '황금 유성우가 내려요. 소원을 빌어 봐요!'
                      : '별똥별이 쏟아져요. 소원을 빌어 봐요!'
                    : (events.special ?? '밤하늘에 소원을 빌어 봐요.')
                  : near
                    ? '등대 문이 열렸어요!'
                    : '가고 싶은 곳을 터치하거나 방향키로 걸어요.')}
        </span>
        {deck && (
          <button
            onClick={() => {
              scene.current?.change(false)
              climb(false)
              rain(0)
            }}
          >
            <ArrowDown size={18} />
            해변
          </button>
        )}
        <button
          disabled={failed}
          onClick={() => {
            if (deck) void diary.command({ action: 'meteor' })
            else if (near) {
              scene.current?.change(true)
              climb(true)
            } else scene.current?.approach()
          }}
        >
          {deck ? (
            <>
              <Stars />
              별똥별 보기
            </>
          ) : near ? (
            <>
              <ArrowUp />
              전망대 오르기
            </>
          ) : (
            <>
              <Footprints />
              등대로 걷기
            </>
          )}
        </button>
      </footer>
    </dialog>
  )
}
