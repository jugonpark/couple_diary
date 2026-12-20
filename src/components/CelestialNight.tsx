import { SkyKey } from './SkyBook'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Camera, Heart, Users, ChevronRight } from 'lucide-react'
import type { DiaryState } from '../journal/useDiary'
import { calendar, categories, featured, eventFor, periodOf, type SkyEvent } from '../travel/celestial'
import type { PhotoPose } from '../travel/travelCamera'
import { paintBody } from '../eventArt'
import { PoseCamera } from './TripKeepsake'
import '../styles/celestial.css'

function EventView({ event }: { event: SkyEvent }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!.getContext('2d')!
    c.clearRect(0, 0, 840, 390)
    c.fillStyle = '#fff4cf'
    for (let i = 1; i <= 170; i++) {
      c.globalAlpha = 0.28 + (i % 7) * 0.1
      c.beginPath()
      c.arc((i * 127.91) % 840, (i * i * 13.7) % 390, (i % 3) * 0.67 + 0.8, 0, Math.PI * 2)
      c.fill()
    }
    c.globalAlpha = 1
    paintBody(c, event, event.body === 'comet' ? 265 : 420, 200, 112)
  }, [event])
  return (
    <canvas ref={ref} className="event-view" aria-label={event.title + ' 재현'} width={840} height={390} />
  )
}
export function CelestialNight({
  diary,
  close,
  shoot,
}: {
  diary: DiaryState
  close: () => void
  shoot: (pose: PhotoPose, wide: boolean, event: SkyEvent) => string | null
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const pass = diary.pair!.rewards!,
    today = pass.day
  const peer = eventFor(pass.companion?.event)
  const [selected, pick] = useState(peer ?? featured(today))
  const [category, filter] = useState('전체'),
    [camera, photo] = useState(false)
  const together = peer === selected && !diary.syncFailed
  const stage = periodOf(selected, today)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => {
      diary.setObservation(undefined)
      d.close()
    }
  }, [diary.setObservation])
  useEffect(() => {
    diary.setObservation(selected.day)
  }, [selected, diary.setObservation])
  function choose(event: SkyEvent) {
    pick(event)
    diary.setError('')
    ref.current?.scrollTo({ top: 0 })
  }
  const items = calendar.filter((e) => category === '전체' || e.category === category)
  const sorted = [
    ...items.filter((e) => periodOf(e, today) !== '다시보기'),
    ...items.filter((e) => periodOf(e, today) === '다시보기').reverse(),
  ]
  return (
    <dialog
      className="stargaze"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      aria-label="천문 달력"
    >
      <div className="event-content">
        <div className="event-top">
          <button aria-label="전망대로 돌아가기" onClick={close}>
            <ArrowLeft size={20} />
          </button>
          <b>둘만의 천문 달력</b>
          <small>
            서울 기준
            <br />
            {today.replaceAll('-', '.')}
          </small>
        </div>
        <div className="event-hero">
          <EventView event={selected} />
          <div className="event-meta">
            <span>{stage}</span> {selected.day.replaceAll('-', '.')}
            {selected.end ? ' ~ ' + selected.end.replaceAll('-', '.') : ''}
          </div>
          <h2>{selected.title}</h2>
          <a href={selected.url} target="_blank" rel="noreferrer">
            {selected.where} · 출처 ↗
          </a>
          <p>{selected.detail}</p>
          {selected.category === '일식' && (
            <p className="sun-caution">
              게임 속 재현이에요. 실제 태양을 맨눈이나 일반 망원경으로 보지 마세요.
            </p>
          )}
        </div>
        <div className="event-pair" role="status">
          {together ? (
            <>
              <Heart size={16} fill="currentColor" /> 지금 둘이 함께 보고 있어요
            </>
          ) : peer ? (
            <button onClick={() => choose(peer)}>
              짝꿍이 보는 {peer.title} 합류 <ChevronRight size={16} />
            </button>
          ) : (
            <>
              <Users size={17} />
              {diary.syncFailed
                ? '다시 연결하는 중…'
                : '짝꿍이 전망대에서 천문 달력을 열면 함께 볼 수 있어요.'}
            </>
          )}
        </div>
        <button className="event-photo" disabled={!together} onClick={() => photo(true)}>
          <Camera size={19} />
          둘이 기념사진 찍기
        </button>
        <SkyKey diary={diary} spot="deck" current={selected.day} />
        <div className="event-filters">
          {['전체', ...categories].map((c) => (
            <button aria-pressed={category === c} key={c} onClick={() => filter(c)}>
              {c}
            </button>
          ))}
        </div>
        <div className="event-list">
          {sorted.map((e) => (
            <button key={e.day} aria-pressed={e === selected} onClick={() => choose(e)}>
              <span>{e.day.replaceAll('-', '.')}</span>
              <b>{e.title}</b>
              <small>{periodOf(e, today)}</small>
            </button>
          ))}
        </div>
        <p>
          선정한 천문 현상을 해당 날짜에 맞춰 재현해요. 천체의 크기와 위치는 연출이며 실시간 관측 예보와 다를
          수 있어요.
        </p>
      </div>
      {camera && (
        <PoseCamera
          diary={diary}
          close={() => photo(false)}
          place={selected.title + ' · ' + stage}
          eventId={selected.day}
          canShoot={together}
          shoot={(pose, wide) => shoot(pose, wide, selected)}
        />
      )}
    </dialog>
  )
}
