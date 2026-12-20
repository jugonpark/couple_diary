import { useState, useRef } from 'react'
import { ArrowLeftRight, ZoomIn, ZoomOut, Star, ShoppingBag } from 'lucide-react'
import { type Game } from '../game'
import { type Role, type Profiles, type Pair, animals, species } from '../pair'
import { artwork } from '../characters/paper'
import { beret, slots, labels, catalog, starRibbon, has, wearItem, type Slot, type Product } from './wardrobe'
import { placement } from '../characters/accessories'
import './shop.css'
import { ParcelDesk } from '../ParcelDesk'
import type { RequestData } from '../pair'

type Props = {
  inbox?: boolean
  command: (input: RequestData) => Promise<boolean>
  profiles: Profiles
  previews: string[]
  game: Game
  pair: Pair | null
  purchase: (role: Role, item: Product, wear?: boolean) => Promise<boolean>
  error: string
}

export function Shop({ inbox, profiles, previews, game, pair, purchase, error, command }: Props) {
  const [desk, setDesk] = useState<'shop' | 'wrap' | 'inbox'>(inbox ? 'inbox' : 'shop')
  const [side, select] = useState<Role>(0)
  const role = pair?.role ?? side
  const [zoom, enlarge] = useState(false)
  const [left, flip] = useState(false)
  const [closet, openCloset] = useState(false)
  const [slot, filter] = useState<Slot>('hat')
  const [picked, pick] = useState(beret)
  const [busy, setBusy] = useState(false)
  const [failed, fail] = useState(false)
  const lock = useRef(false)
  const { species: id, nickname } = profiles[role]
  const inventory = pair?.inventory ?? game.wardrobe.inventory
  const outfits = pair?.outfits ?? game.wardrobe.outfits
  const wearing = outfits[role]
  const ownedItems = catalog.filter((p) => has(inventory, p))
  const list = closet ? ownedItems : catalog.filter((p) => p.slot === slot)
  const item = list.includes(picked) ? picked : list[0]
  const owned = !!item && has(inventory, item)
  const worn = !!item && has(wearing, item)
  const previewMask = item ? wearItem(wearing, item, true) : wearing
  const previewItems = [...catalog, starRibbon].filter((p) => has(previewMask, p))
  const after = game.stars - (item?.price ?? 0)
  function choose(p: Product) {
    pick(p)
    fail(false)
  }
  async function confirm() {
    if (!item || lock.current) return
    if (!owned && after < 0) return
    lock.current = true
    setBusy(true)
    fail(false)
    try {
      const ok = owned ? await purchase(role, item, !worn) : await purchase(role, item)
      if (!ok) fail(true)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  const unread = pair?.parcels.filter((g) => g.sender !== role && !g.opened).length ?? 0
  const sent = pair?.parcels.some((g) => g.sender === role && g.item === item?.id)
  if (pair && desk !== 'shop')
    return (
      <ParcelDesk
        pair={pair}
        stars={game.stars}
        product={desk === 'wrap' ? item : null}
        command={async (req) => {
          if (req.action === 'sendParcel' && !(await command({ action: 'sync' }))) return false
          return command(req)
        }}
        error={error}
        back={() => setDesk('shop')}
        closet={(p) => {
          openCloset(true)
          choose(p)
          setDesk('shop')
        }}
      />
    )
  return (
    <div className="shop">
      <div className="shop-side">
        <div className="fitting-room">
          <div className="shop-label">
            {nickname} · {worn ? '착용 중' : item ? item.name + ' 미리보기' : '기본 모습'}
          </div>
          <div className="doll-window">
            <div
              className="doll-preview"
              style={{
                transform: 'scale(' + (left ? -1 : 1) * (zoom ? 1.3 : 1) + ',' + (zoom ? 1.3 : 1) + ')',
              }}
            >
              <img
                className="shop-body"
                src={previews[species.indexOf(id)] || artwork[id]}
                alt={animals[id] + ' 미리보기'}
              />
              {previewItems.map((p) => {
                const pos = placement(id, p)
                return (
                  <img
                    key={p.id}
                    className={'try-item' + (p.slot === 'back' ? ' back' : '')}
                    src={p.url}
                    alt=""
                    style={{
                      left: 50 + pos.x * 89.8 + '%',
                      top: 95.3 - pos.y * 89.8 + '%',
                      width: pos.w * 89.8 + '%',
                      transform: pos.angle ? `rotate(${-pos.angle}rad)` : undefined,
                    }}
                  />
                )
              })}
            </div>
          </div>
          <div className="shop-tools">
            <button aria-label="좌우 반전" aria-pressed={left} onClick={() => flip(!left)}>
              <ArrowLeftRight size={17} />
            </button>
            <button aria-label="미리보기 확대" aria-pressed={zoom} onClick={() => enlarge(!zoom)}>
              {zoom ? <ZoomOut size={17} /> : <ZoomIn size={17} />}
            </button>
          </div>
        </div>
        {!pair && (
          <div className="wearers">
            {profiles.map((p, i) => (
              <button
                key={i}
                disabled={busy}
                aria-pressed={i === role}
                onClick={() => {
                  select(i === 0 ? 0 : 1)
                }}
              >
                {i === 0 ? '왼쪽' : '오른쪽'} · {animals[p.species]}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="shop-product">
        <div className="shop-heading">
          <button
            aria-pressed={!closet}
            disabled={busy}
            onClick={() => {
              openCloset(false)
              filter(picked.slot)
              choose(picked)
            }}
          >
            <ShoppingBag size={16} />
            상점
          </button>
          <button
            aria-pressed={closet}
            disabled={busy}
            onClick={() => {
              openCloset(true)
              choose(ownedItems[0] ?? beret)
            }}
          >
            내 옷장 <small>{ownedItems.length}</small>
          </button>
          {pair && (
            <button disabled={busy} onClick={() => setDesk('inbox')}>
              선물함{unread > 0 && <small>{unread}</small>}
            </button>
          )}
          <b>
            <Star size={16} fill="#ffd673" stroke="#b78034" />
            {game.stars}
          </b>
        </div>
        {!closet ? (
          <div className="shop-tabs">
            {slots.map((k) => (
              <button
                key={k}
                aria-pressed={slot === k}
                disabled={busy}
                onClick={() => {
                  filter(k)
                  choose(
                    catalog.find((p) => p.slot === k)!,
                  )
                }}
              >
                {labels[k]}
              </button>
            ))}
          </div>
        ) : (
          <p className="closet-hint">구매하거나 선물 받은 소품을 보관해요.</p>
        )}
        {item ? (
          <>
            <div className="shop-grid" key={closet ? 'closet' : slot}>
              {list.map((p) => (
                <button
                  key={p.id}
                  aria-label={p.name}
                  aria-pressed={p === item}
                  disabled={busy}
                  onClick={() => choose(p)}
                >
                  <img src={p.url} alt="" />
                  <span>{p.name}</span>
                  {has(wearing, p) ? (
                    <small>착용 중</small>
                  ) : has(inventory, p) ? (
                    <small>보유 중</small>
                  ) : (
                    <small>
                      <Star size={12} fill="#ffd673" stroke="#b78034" />
                      {p.price}
                    </small>
                  )}
                </button>
              ))}
            </div>
            <div className="purchase-info" role="status">
              <h3>{item.name}</h3>
              <span>
                {worn
                  ? '착용 중'
                  : owned
                    ? '보유 중'
                    : after < 0
                      ? '별 조각 ' + -after + '개 부족'
                      : '구매 후 ' + after + '개 남음'}
              </span>
            </div>
            <div className="parcel-actions">
              <button className="shop-buy" disabled={busy || (!owned && after < 0)} onClick={confirm}>
                {busy
                  ? '저장 중…'
                  : worn
                    ? '벗기기'
                    : owned
                      ? '착용하기'
                      : '별 조각 ' + item.price + '개로 구매'}
              </button>
              {pair && !pair.invite && (
                <button
                  className="parcel-start"
                  disabled={busy || sent || after < 0}
                  onClick={() => setDesk('wrap')}
                >
                  {sent ? '선물 완료' : '선물하기'}
                </button>
              )}
            </div>
            {(!pair || pair.invite) && !closet && (
              <small className="parcel-help">둘만의 방에 두 사람이 참여하면 소품을 선물할 수 있어요.</small>
            )}
            {failed && <p role="alert">{error || '저장하지 못했어요. 연결과 저장 공간을 확인해 주세요.'}</p>}
          </>
        ) : (
          <div className="closet-empty">
            <ShoppingBag size={34} />
            아직 옷장이 비어 있어요.<button onClick={() => openCloset(false)}>첫 소품 고르기</button>
          </div>
        )}
      </div>
    </div>
  )
}
