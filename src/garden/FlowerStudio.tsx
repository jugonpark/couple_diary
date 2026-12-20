import { useState } from 'react'
import {
  Flower2,
  Heart,
  Gift,
  Scissors,
  BookHeart,
  Sprout,
  Check,
  ChevronRight,
  ArrowLeft,
} from 'lucide-react'
import { stems, noteLimit } from './flowers'
import { categories, availableFlowers, hybrids, type Flower, type FlowerCategory } from './flowerCatalog'
import { bouquetImage, flowerImage } from './flowerArt'
import type { Pair, Profiles, Role } from '../pair'
import type { DiaryState } from '../journal/useDiary'
import './flowers.css'

export function Catalog({
  confirmLabel = '이 꽃으로 선택',
  unlocked,
  selected,
  choose,
  back,
}: {
  confirmLabel?: string
  unlocked: string[]
  selected: Flower
  choose: (flower: Flower) => void
  back: () => void
}) {
  const [filter, filterBy] = useState<FlowerCategory | 'all'>('all')
  const flowers = availableFlowers(unlocked)
  const [pick, setPick] = useState(selected)
  const options = flowers.filter((f) => filter === 'all' || filter === f.category)
  return (
    <div className="flower-catalog">
      <button className="back" onClick={back}>
        <ArrowLeft size={16} />꽃 고르기
      </button>
      <div className="category-chips" role="group" aria-label="마음을 고르세요">
        {(['all', ...Object.keys(categories)] as (FlowerCategory | 'all')[]).map((key) => (
          <button
            key={key}
            aria-pressed={filter === key}
            onClick={() => {
              filterBy(key)
              if (key !== 'all' && pick.category !== key) setPick(flowers.find((f) => f.category === key)!)
            }}
          >
            {key === 'all' ? '전체' : categories[key]}
          </button>
        ))}
      </div>
      <div key={filter} className="flower-grid" role="group" aria-label="꽃 도감">
        {options.map((f) => (
          <button key={f.id} data-flower-id={f.id} aria-pressed={pick.id === f.id} onClick={() => setPick(f)}>
            <img src={flowerImage(f)} alt="" />
            <span>
              <b>
                {f.name}
                {hybrids.some((h) => h.id === f.id) && ' ✦'}
              </b>
              <small>{f.meaning}</small>
            </span>
            {pick.id === f.id && <Check size={14} />}
          </button>
        ))}
      </div>
      <div className="flower-summary" aria-live="polite">
        <img alt="" src={bouquetImage(pick)} />
        <div>
          <b>{pick.name}</b>
          <strong>{pick.meaning}</strong>
          <p>{pick.note}</p>
        </div>
      </div>
      <button className="give" onClick={() => choose(pick)}>
        <Check size={17} />
        {confirmLabel}
      </button>
    </div>
  )
}

type StudioProps = {
  diary: DiaryState
  room: Pair | null
  profiles: Profiles
  role: Role
  flower: Flower
  choose: (f: Flower) => void
  openGarden: () => void
  note: string
  write: (text: string) => void
  closeEnough: boolean
  craft: () => Promise<boolean>
  give: (note: string) => Promise<boolean>
}

function Selected({ flower, browse }: { flower: Flower; browse: () => void }) {
  return (
    <button className="flower-choice" onClick={browse} aria-label="꽃 고르기">
      <img alt="" src={flowerImage(flower)} />
      <span>
        <b>{flower.name}</b>
        <strong>{flower.meaning}</strong>
        <small>{flower.note}</small>
      </span>
      <span>
        꽃 고르기
        <ChevronRight size={15} />
      </span>
    </button>
  )
}
export function FlowerStudio(props: StudioProps) {
  const { diary, room, role, profiles, flower, choose, openGarden, closeEnough, craft, give } = props
  const basket = room ? room.basket : diary.basket
  const [picking, browse] = useState(false)
  const { note, write } = props
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  async function submit(send: boolean) {
    if (busy) return
    setBusy(true)
    setStatus('')
    const ok = send ? await give(note.trim()) : await craft()
    if (ok && !send) setStatus('리본으로 예쁘게 묶었어요!')
    setBusy(false)
  }
  const missing = Math.max(0, stems - basket.flowers)
  if (picking)
    return (
      <div className="florist">
        <Catalog
          unlocked={(room ?? diary).life.unlocked}
          selected={flower}
          back={() => browse(false)}
          choose={(f) => {
            choose(f)
            browse(false)
          }}
        />
      </div>
    )
  return (
    <div className="florist">
      <nav aria-label="꽃바구니 메뉴">
        <button aria-pressed={true} disabled={busy}>
          <Gift size={17} />꽃 선물
        </button>
        <button disabled={busy} onClick={openGarden}>
          <Sprout size={17} />
          둘만의 정원
        </button>
      </nav>
      <div className="wrap-preview">
        <img src={bouquetImage(flower)} alt={flower.name + ' 꽃다발'} />
        <div>
          <small>{room ? '함께 산책 · 내 꽃바구니' : '개인 여행 · 둘의 꽃바구니'}</small>
          <h3>
            꽃 {basket.flowers}송이 · 꽃다발 {basket.bouquets}개
          </h3>
          <div className="stems">
            {Array.from({ length: stems }, (_, i) => (
              <Flower2 key={i} size={19} className={i < basket.flowers ? 'filled' : ''} />
            ))}
            <small>받은 선물 {basket.received}개</small>
          </div>
        </div>
      </div>
      <button className="wrap" disabled={busy || missing > 0} onClick={() => submit(false)}>
        <Scissors size={17} />
        꽃다발 만들기
      </button>
      <p role="status">
        {status ||
          (missing
            ? basket.bouquets
              ? '꽃말을 고르고 쪽지를 적어 보세요.'
              : '꽃밭이나 정원에서 ' + missing + '송이 더 모아 주세요.'
            : '꽃 ' + stems + '송이로 꽃다발 하나를 만들어요.')}
      </p>
      <Selected flower={flower} browse={() => browse(true)} />
      <label htmlFor="gift-note">
        <Heart size={17} fill="#ffb9bf" />
        {profiles[1 - role].nickname}에게 보내는 쪽지 <small>선택</small>
      </label>
      <textarea
        id="gift-note"
        maxLength={noteLimit}
        rows={2}
        placeholder="함께한 오늘을 오래 기억하고 싶어."
        value={note}
        onChange={(e) => write(e.target.value)}
      />
      <button
        className="give"
        disabled={busy || !closeEnough || !basket.bouquets}
        onClick={() => submit(true)}
      >
        <Gift size={18} />
        꽃다발 선물하기
      </button>
      <p>
        {!closeEnough
          ? '친구 곁으로 다가가거나 벤치에 함께 앉아 주세요.'
          : room
            ? '상대가 수락하면 꽃말과 쪽지를 우리 달력에 기록해요.'
            : '꽃말과 쪽지를 내 달력에 기록해요.'}
      </p>
      {diary.error && (
        <p className="flower-error" role="alert">
          {diary.error}
        </p>
      )}
    </div>
  )
}

export type Portrait = { image: string; caption: string; shared: boolean; day: string }
export function BenchPortrait({
  shot,
  save,
  error,
}: {
  shot: Portrait
  save: (text: string) => Promise<boolean>
  error: string
}) {
  const [caption, write] = useState(shot.caption)
  const [pending, wait] = useState(false)
  const [saved, done] = useState(false)
  return (
    <div className="florist portrait">
      <figure>
        <img src={shot.image} alt="벤치에 나란히 앉은 두 친구" />
        <figcaption>{shot.day}　·　집 앞 공원</figcaption>
      </figure>
      <textarea
        aria-label="사진에 남길 한마디"
        value={caption}
        rows={2}
        maxLength={500}
        onChange={(e) => write(e.target.value)}
      />
      <button
        className="give"
        disabled={pending || saved}
        onClick={async () => {
          wait(true)
          done(await save(caption.trim() || shot.caption))
          wait(false)
        }}
      >
        <BookHeart size={18} />
        {shot.shared ? '우리 달력에 저장' : '내 달력에 저장'}
      </button>
      {error && (
        <p className="flower-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
