import { useState } from 'react'
import {
  Archive,
  Camera,
  Flower2,
  Frame,
  Heart,
  Shell,
  Ship,
  Sparkles,
  Star,
  Sun,
  Waves,
  Wind,
  MapPin,
  Check,
} from 'lucide-react'
import { Sheet } from './MobileSpaces'
import type { Entry } from '../pair'
import { finds, type Display, type DisplayChange } from '../home/display'
import '../styles/display.css'

const icons = [Flower2, Wind, Sparkles, Heart, Ship, Star, Shell, Waves, MapPin]
const labels = ['왼쪽 액자', '오른쪽 액자']
export function DisplayEditor({
  display,
  photos,
  owned,
  bottle,
  shared,
  close,
  save,
  error,
}: {
  display: Display
  photos: Entry[]
  owned: string[]
  bottle?: string | null
  shared: boolean
  close: () => void
  save: (change: DisplayChange) => Promise<boolean>
  error: string
}) {
  const [tab, setTab] = useState<'frames' | 'shelf'>('frames')
  const [index, select] = useState(0)
  const [saving, wait] = useState(false)
  const [status, report] = useState('')
  const frames = tab === 'frames'
  const active = display[tab][index]
  const title = (id: string) => (id === 'bottle' ? bottle : finds.find((f) => f.id === id)?.name)
  async function assign(item: string | null, slot = index) {
    if (saving) return
    wait(true)
    try {
      if (await save({ type: 'display', section: tab, slot, item, revision: display.revision })) {
        select(slot)
        report(item ? '집에 전시했어요.' : '보관했어요. 언제든 다시 꺼낼 수 있어요.')
      } else report('')
    } finally {
      wait(false)
    }
  }
  const switchTab = (next: typeof tab) => {
    setTab(next)
    select(0)
    report('')
  }
  return (
    <Sheet title="우리의 추억 전시" close={close}>
      <div className="exhibit">
        <div className="exhibit-tabs">
          <button
            className="m-secondary"
            aria-pressed={frames}
            onClick={() => switchTab('frames')}
            disabled={saving}
          >
            <Frame />
            사진 액자
          </button>
          <button
            className="m-secondary"
            aria-pressed={!frames}
            onClick={() => switchTab('shelf')}
            disabled={saving}
          >
            <Shell />
            기념품 선반
          </button>
        </div>
        <p>{shared ? '둘만의 집 · 두 사람에게 똑같이 보여요.' : '내 집 · 방문객에게는 보이지 않아요.'}</p>
        <div className={frames ? 'portrait-row' : 'display-rail'}>
          {display[tab].map((id, i) => {
            const photo = frames ? photos.find((p) => p.id === id) : null
            const Icon = icons[finds.findIndex((f) => f.id === id)] ?? Sun
            return (
              <button
                key={i}
                aria-pressed={i === index}
                disabled={saving}
                aria-label={frames ? labels[i] : '선반 ' + (i + 1) + '번'}
                title={frames ? photo?.text : id ? (title(id) ?? '') : ''}
                onClick={() => {
                  select(i)
                  report('')
                }}
              >
                {frames ? (
                  <>
                    {photo ? <img src={photo.image} alt={photo.text} /> : <Camera />}
                    <span>{labels[i]}</span>
                  </>
                ) : id ? (
                  <Icon size={22} />
                ) : (
                  i + 1
                )}
              </button>
            )
          })}
        </div>
        <div className="exhibit-title">
          <b>{frames ? labels[index] : index + 1 + '번 · ' + (active ? title(active) : '빈자리')}</b>
          {active && (
            <button className="m-secondary" disabled={saving} onClick={() => assign(null)}>
              <Archive />
              보관
            </button>
          )}
        </div>
        <p role="status">{error || status || '위에서 자리를 고르고 아래에서 전시할 추억을 눌러 주세요.'}</p>
        {frames ? (
          <div className="exhibit-album">
            {photos.map((photo) => (
              <button
                key={photo.id}
                disabled={saving}
                aria-pressed={photo.id === active}
                onClick={() => assign(photo.id)}
              >
                <img loading="lazy" src={photo.image} alt="" />
                <b>{photo.day}</b>
                <span>{photo.text || '우리 사진'}</span>
              </button>
            ))}
            {!photos.length && (
              <p className="cozy-note">
                {shared
                  ? '함께 산책하며 ‘둘이 한 컷’으로 찍은 사진을 우리 달력에 남겨 보세요.'
                  : '벤치 사진을 찍거나 여행지에서 폴라로이드를 모아 보세요.'}
              </p>
            )}
          </div>
        ) : (
          <>
            <div className="exhibit-list">
              {owned.map((id) => {
                const Icon = icons[finds.findIndex((f) => f.id === id)] ?? Sun
                const pos = display.shelf.indexOf(id)
                return (
                  <button
                    className="m-secondary"
                    key={id}
                    disabled={saving}
                    aria-pressed={active === id}
                    onClick={() => assign(id)}
                  >
                    <Icon />
                    {title(id)}
                    <span>{pos < 0 ? '보관 중' : pos + 1 + '번'}</span>
                    {active === id && <Check />}
                  </button>
                )
              })}
            </div>
            {!owned.length && (
              <p className="cozy-note">
                첫 기념품은 뭘로 할까요? 산책 수첩에서 모은 기념품이나 바닷가에서 함께 만든 유리병을 놓을 수
                있어요.
              </p>
            )}
            {!!owned.length && <p>전시 중인 소품을 고르면 두 자리가 바뀌어요.</p>}
          </>
        )}
      </div>
    </Sheet>
  )
}
