import { useLayoutEffect, useRef, useState, type RefObject, type PointerEvent } from 'react'
import { Store, Star, Check, RotateCw, X, Archive, MousePointer2 } from 'lucide-react'
import {
  goods,
  good,
  blocked,
  maxPieces,
  samePiece,
  type Good,
  type GoodId,
  type Placement,
  type Edit,
} from './gardenShop'
import type { createGardenScene } from '../garden/gardenScene'
import './gardenStore.css'

export type GardenAccount = { stars: number; owned: GoodId[]; buy: (id: GoodId) => Promise<boolean> }
type Props = {
  account: GardenAccount
  shared: boolean
  scene: RefObject<ReturnType<typeof createGardenScene> | null>
  layout: Placement[]
  editing: boolean
  draft: Placement | null
  setDraft: (p: Placement | null) => void
  edit: (on: boolean) => void
  save: (change: Edit) => Promise<boolean>
  busy: boolean
  error: string
  clear: () => void
}
function startPiece(item: GoodId, layout: Placement[]) {
  const p = { id: 'new', item, u: 0, v: 0, turn: 0 }
  for (let j = 0; j < 150; j++) {
    const r = 0.4 * Math.sqrt(j)
    p.u = Math.cos(j * 2.4) * r
    p.v = Math.sin(j * 2.4) * r
    if (!blocked(p, layout)) break
  }
  return p
}

export function GardenStore(p: Props) {
  const { account, layout, scene, editing, edit, draft, setDraft, clear } = p
  const [pictures, showPictures] = useState(new Map<GoodId, string>())
  const [open, shop] = useState(false)
  const [chosen, select] = useState<Good>(goods[0])
  const [buying, buy] = useState(false)
  const [feedback, say] = useState('')
  const [original, remember] = useState<Placement>()
  const dialog = useRef<HTMLDialogElement>(null)
  const drag = useRef<{ u: number; v: number; id: number; piece: Placement } | null>(null)
  const allowed = (g: Good) => !g.price || account.owned.includes(g.id)
  const owned = allowed(chosen)
  const previousChanged = original && !layout.some((piece) => samePiece(original, piece))
  const problem = draft
    ? previousChanged
      ? '상대방이 장식을 바꿨어요. 취소 후 다시 골라 주세요.'
      : !original && layout.length >= maxPieces
        ? '소품을 하나 보관하면 더 놓을 수 있어요.'
        : blocked(draft, layout)
    : ''
  useLayoutEffect(() => {
    if ((editing || open) && !pictures.size && scene.current) showPictures(scene.current.pictures())
  }, [editing, open, pictures, scene])
  useLayoutEffect(() => {
    const d = dialog.current
    if (!d) return
    d.showModal()
    return () => d.close()
  }, [open])
  function reset() {
    remember(undefined)
    setDraft(null)
    clear()
    drag.current = null
  }
  function choose(g: Good) {
    reset()
    shop(false)
    edit(true)
    setDraft(startPiece(g.id, layout))
  }
  async function purchase() {
    if (buying || owned || account.stars < chosen.price) return
    buy(true)
    clear()
    try {
      const ok = await account.buy(chosen.id)
      say(
        ok
          ? chosen.name + ' 구매 완료! 여러 번 놓을 수 있어요.'
          : '구매하지 못했어요. 연결과 저장 공간을 확인해 주세요.',
      )
    } finally {
      buy(false)
    }
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (!scene.current || p.busy || e.button !== 0 || !e.isPrimary) return
    const { u, v, target } = scene.current.pointAt(e.clientX, e.clientY, !draft)
    const found = !draft
      ? (layout.find((o) => o.id === target) ??
        layout.find((o) => Math.hypot(o.u - u, o.v - v) < good(o.item)!.r + 0.08))
      : undefined
    if (!draft && !found) return
    clear()
    if (found) {
      remember(found)
      setDraft(found)
    }
    const piece = found ?? draft!
    const grab = !!found || Math.hypot(u - piece.u, v - piece.v) < good(piece.item)!.r + 0.1
    drag.current = { id: e.pointerId, piece, u: grab ? piece.u - u : 0, v: grab ? piece.v - v : 0 }
    e.currentTarget.setPointerCapture(e.pointerId)
    if (!grab) move(e)
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId || !scene.current) return
    const { u, v } = scene.current.pointAt(e.clientX, e.clientY)
    const x = u + d.u,
      y = v + d.v
    if (Math.abs(x) + Math.abs(y) > 6.1) return
    setDraft({ ...d.piece, u: Math.round(x * 100) / 100, v: Math.round(y * 100) / 100 })
  }
  async function commit(change: Edit) {
    if (!p.busy && (await p.save(change))) reset()
  }
  function showShop() {
    clear()
    say('')
    shop(true)
  }
  return (
    <>
      <button className="store-launch glass" aria-label="정원 상점" onClick={showShop}>
        <Store size={18} />
        정원 상점
        <span>
          <Star size={15} fill={p.shared?'#ff86a5':'#ffcc62'} />
          {p.shared?'핑크별 ':'별 조각 '}
          {account.stars}
        </span>
      </button>
      {open && (
        <dialog
          ref={dialog}
          aria-label="정원 꾸미기 상점"
          className="decor-store"
          onCancel={() => shop(false)}
        >
          <section>
            <div className="store-title">
              <h2>
                <Store size={24} />
                정원 꾸미기 상점
              </h2>
              <span>
                <Star size={18} fill={p.shared?'#ff86a5':'#ffc754'} />
                {account.stars} <small>{p.shared?'핑크별':'별 조각'}</small>
              </span>
              <button aria-label="상점 닫기" onClick={() => shop(false)}>
                <X size={20} />
              </button>
            </div>
            <p>
              {p.shared
                ? '우리 핑크별로 구매한 소품은 이 정원에 남아요.'
                : '한 번 구매하면 같은 소품을 여러 곳에 놓을 수 있어요.'}
            </p>
            <div className="store-grid">
              {goods.map((g) => (
                <button
                  aria-label={g.name}
                  disabled={buying}
                  key={g.id}
                  data-good={g.id}
                  aria-pressed={g === chosen}
                  onClick={() => {
                    select(g)
                    say('')
                    clear()
                  }}
                >
                  <img alt="" src={pictures.get(g.id)} />
                  <b>{g.name}</b>
                  {allowed(g) ? (
                    <span className="owned">
                      <Check size={14} />
                      {g.price ? '보유 중' : '기본 소품'}
                    </span>
                  ) : (
                    <span>
                      <Star size={14} fill={p.shared?'#ff86a5':'#ffca55'} />
                      {g.price}
                    </span>
                  )}
                </button>
              ))}
            </div>
            <div className="store-confirm">
              <div>
                <b>{chosen.name}</b>
                <p role="status">
                  {p.error ||
                    feedback ||
                    (owned
                      ? '보관함에서 언제든 꺼낼 수 있어요.'
                      : chosen.price > account.stars
                        ? (p.shared?'핑크별 ':'별 조각 ') + (chosen.price - account.stars) + '개가 더 필요해요.'
                        : '구매 후 잔액 · ' + (account.stars - chosen.price) + '개')}
                </p>
              </div>
              <button
                disabled={buying || (!owned && chosen.price > account.stars)}
                onClick={() => (owned ? choose(chosen) : void purchase())}
              >
                {owned ? (
                  '정원에 놓기'
                ) : buying ? (
                  '구매 중'
                ) : (
                  <>
                    <Star size={15} fill="#ffe3a2" />
                    {chosen.price}개로 구매
                  </>
                )}
              </button>
            </div>
          </section>
        </dialog>
      )}
      {editing && (
        <>
          <div
            className="decor-board"
            aria-label="정원 배치 영역"
            onPointerDown={down}
            onPointerMove={move}
            onLostPointerCapture={() => {
              drag.current = null
            }}
          />
          <div className="layout-tools glass">
            {draft ? (
              <>
                <div className="layout-row">
                  <img alt="" src={pictures.get(draft.item)} />
                  <div>
                    <b>{good(draft.item)!.name}</b>
                    <p role="status" data-invalid={!!problem}>
                      {problem || '원하는 곳을 누르거나 끌어보세요.'}
                    </p>
                  </div>
                </div>
                <div className="layout-actions">
                  <button onClick={reset}>취소</button>
                  {original && (
                    <button
                      disabled={p.busy || previousChanged}
                      onClick={() => void commit({ type: 'store', previous: original })}
                    >
                      <Archive size={16} />
                      보관
                    </button>
                  )}
                  <button onClick={() => setDraft({ ...draft, turn: (draft.turn + 1) % 8 })}>
                    <RotateCw size={16} />
                    회전
                  </button>
                  <button
                    className="confirm"
                    disabled={p.busy || !!problem}
                    onClick={() => void commit({ type: 'arrange', piece: draft, previous: original })}
                  >
                    <Check size={16} />
                    배치하기
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="layout-row">
                  <b>
                    보관함 · {layout.length}/{maxPieces}
                  </b>
                  <p>
                    <MousePointer2 size={14} />
                    놓은 소품을 눌러 이동해요
                  </p>
                  <button
                    className="confirm"
                    onClick={() => {
                      reset()
                      edit(false)
                    }}
                  >
                    완료
                  </button>
                </div>
                <div className="layout-items">
                  {goods.filter(allowed).map((g) => (
                    <button key={g.id} aria-label={g.name} disabled={p.busy} onClick={() => choose(g)}>
                      <img src={pictures.get(g.id)} alt="" />
                      {g.name}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </>
      )}
    </>
  )
}
