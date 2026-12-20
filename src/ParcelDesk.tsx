import { useState } from 'react'
import { ChevronLeft, Gift, Check, Mail } from 'lucide-react'
import type { Pair, RequestData } from './pair'
import { papers, ribbons, type Wrap } from './parcels'
import { itemById, type Product, has } from './shop/wardrobe'
import { artwork } from './characters/paper'
import './parcel.css'

function Box({ wrap }: { wrap: Wrap }) {
  return (
    <div className="present-box" data-paper={wrap.paper} data-ribbon={wrap.ribbon} aria-hidden>
      <i />
      <b />
      <span>♥</span>
    </div>
  )
}
type Props = {
  pair: Pair
  stars: number
  product: Product | null
  back: () => void
  command: (request: RequestData) => Promise<boolean>
  error: string
  closet: (p: Product) => void
}
export function ParcelDesk({ pair, stars, product, back, command, error, closet }: Props) {
  const [wrap, set] = useState<Wrap>({ paper: 'peach', ribbon: 'berry', letter: '' })
  const [busy, wait] = useState(false)
  const [failed, fail] = useState(false)
  const [selected, select] = useState('')
  const [sent, showSent] = useState(false)
  const [writing, write] = useState(!!product)
  const [delivered, done] = useState(false)
  const mine = pair.profiles[pair.role],
    other = pair.profiles[1 - pair.role]
  const list = pair.parcels.filter((g) => (g.sender === pair.role) === sent)
  const gift =
    list.find((g) => g.id === selected) ??
    (delivered ? list.find((g) => g.item === product?.id) : list.find((g) => !g.opened)) ??
    list[0]
  const item = itemById(gift?.item)
  async function run(request: RequestData) {
    if (busy) return
    wait(true)
    fail(false)
    const ok = await command(request)
    if (!ok) fail(true)
    wait(false)
    return ok
  }
  const reaction = {
    bear: '이거 쓰고 같이 사진 찍을까?',
    raccoon: '나를 생각하며 골랐구나. 고마워!',
    cat: '마음에 쏙 들어. 골골골…',
    rabbit: '기뻐서 귀가 쫑긋 섰어!',
  }
  return (
    <div className="parcel-desk">
      <nav>
        <button onClick={back} disabled={busy}>
          <ChevronLeft size={16} />
          잡화점
        </button>
        {writing ? (
          <b>선물 포장</b>
        ) : (
          [false, true].map((out) => (
            <button
              key={String(out)}
              disabled={busy}
              aria-pressed={sent === out}
              onClick={() => {
                select('')
                showSent(out)
                done(false)
              }}
            >
              {out ? '보낸 선물' : '받은 선물'}
            </button>
          ))
        )}
      </nav>
      {writing && product ? (
        <div className="wrap-layout">
          <div className="parcel-preview">
            <Box wrap={wrap} />
            <b>
              <img src={product.url} alt="" />
              {product.name}
            </b>
            <small>보낸 뒤 별 조각 {stars - product.price}개</small>
          </div>
          <div className="wrap-form">
            <h3>{other.nickname}에게</h3>
            {(['paper', 'ribbon'] as const).map((key) => (
              <fieldset key={key}>
                <legend>{key === 'paper' ? '포장지' : '리본'}</legend>
                {Object.entries(key === 'paper' ? papers : ribbons).map(([value, label]) => (
                  <button
                    key={value}
                    disabled={busy}
                    data-color={value}
                    aria-pressed={wrap[key] === value}
                    onClick={() => set({ ...wrap, [key]: value })}
                  >
                    {label}
                  </button>
                ))}
              </fieldset>
            ))}
            <label>
              손편지 <small>{wrap.letter.length} / 300</small>
              <textarea
                maxLength={300}
                rows={3}
                value={wrap.letter}
                disabled={busy}
                placeholder="이 선물을 고른 이유를 적어 볼까요?"
                onChange={(e) => set({ ...wrap, letter: e.target.value })}
              />
            </label>
            <p>상대가 접속하지 않아도 선물함에 배달돼요.</p>
            <button
              className="shop-buy"
              disabled={busy || stars < product.price}
              onClick={async () => {
                if (await run({ action: 'sendParcel', item: product.id, wrap })) {
                  showSent(true)
                  write(false)
                  done(true)
                }
              }}
            >
              별 조각 {product.price}개로 선물 보내기
            </button>
          </div>
        </div>
      ) : !gift ? (
        <div className="parcel-empty">
          <Gift size={38} />
          {sent ? '잡화점에서 소품을 골라 선물해 보세요.' : '아직 받은 선물이 없어요.'}
        </div>
      ) : (
        <div className="wrap-layout">
          <div className="parcel-list">
            {list.map((g) => (
              <button
                key={g.id}
                disabled={busy}
                onClick={() => {
                  select(g.id)
                  done(false)
                }}
                aria-pressed={g === gift}
              >
                <Gift size={18} />
                <span>
                  {itemById(g.item)?.name ?? '깜짝 선물'}
                  <small>{new Date(g.sent).toLocaleDateString('ko-KR')}</small>
                </span>
                <em>{g.opened ? '개봉 완료' : sent ? '배달 완료' : '새 선물'}</em>
              </button>
            ))}
          </div>
          <div className="parcel-detail" key={gift.id}>
            {delivered && <strong role="status">선물함에 배달했어요!</strong>}
            <h3>
              {other.nickname}
              {sent ? '에게' : '의 선물'}
            </h3>
            {!gift.opened && <Box wrap={gift} />}
            {gift.opened && item && <img className="parcel-unwrapped" src={item.url} alt="" />}
            {item && <b>{item.name}</b>}
            {gift.letter && (
              <blockquote>
                <Mail size={16} />
                {gift.letter}
              </blockquote>
            )}
            {!sent && !gift.opened && (
              <button
                className="shop-buy"
                disabled={busy}
                onClick={() => {
                  select(gift.id)
                  void run({ action: 'openParcel', id: gift.id })
                }}
              >
                선물 열기
              </button>
            )}
            {!sent && gift.opened && item && (
              <>
                <p className="parcel-reaction">
                  <img src={artwork[mine.species]} alt={mine.nickname} />
                  {reaction[mine.species]}
                </p>
                <button
                  className="shop-buy"
                  disabled={!has(pair.inventory, item)}
                  onClick={() => closet(item)}
                >
                  <Check size={16} /> 옷장에서 확인하기
                </button>
              </>
            )}
          </div>
        </div>
      )}
      {failed && <p role="alert">{error || '연결을 확인한 뒤 다시 시도해 주세요.'}</p>}
    </div>
  )
}
