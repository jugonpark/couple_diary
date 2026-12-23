import { useEffect, useRef, useState } from 'react'
import { Flower2, Mailbox, Armchair, Lamp, RotateCw, Archive, Sparkles, Tent, Flame, Trees, Sun, Star, Expand, ShoppingBag, RefreshCw } from 'lucide-react'
import {
  ISLAND_ZONES,
  YARD_PROP_LIMITS,
  initialYard,
  sanitizeIslandTier,
  validateYardProps,
  yardLayout,
  type YardPlacedProp,
  type YardPropOwner,
  type YardSpot,
} from '../home/yard'
import { ISLAND_EXPAND_COST, yardCatalog, yardCatalogItem, type YardPropItemId } from '../shop/yardCatalog'
import {
  clearPendingYard,
  readPendingYard,
  writePendingYard,
  type PendingYardRequest,
  type YardActionOutcome,
} from '../shop/pendingYard'
import { decor } from '../spaces'
import type { Home, HomeChange } from '../home/home'

const icons = [Flower2, Mailbox, Armchair, Lamp]
const propIcons: Record<string, typeof Flower2> = {
  woodenBench: Armchair,
  stoneLantern: Lamp,
  flowerArch: Flower2,
  herbPlanter: Trees,
  parasolTable: Sun,
  gardenSwing: Trees,
  campTent: Tent,
  bbqGrill: Flame,
  beachLounger: Sun,
}

export type Decorate = (index: number, spot?: YardSpot) => void
export type YardPropAction = (change: Extract<HomeChange, { type: 'yardProp' }>) => void

export function YardEditor({
  home,
  decorate,
  onYardProp,
  onBuyProp,
  onExpandIsland,
  onRefreshYard,
  stars = 0,
  canPurchase = false,
  accountId = null,
  roomId = null,
  owner = 'personal',
  disabled,
}: {
  home: Home
  decorate: Decorate
  onYardProp?: YardPropAction
  onBuyProp?: (item: YardPropItemId, requestId: string) => Promise<YardActionOutcome>
  onExpandIsland?: (targetTier: 2 | 3, requestId: string) => Promise<YardActionOutcome>
  onRefreshYard?: () => Promise<boolean>
  stars?: number
  canPurchase?: boolean
  accountId?: string | null
  roomId?: string | null
  owner?: YardPropOwner
  disabled: boolean
}) {
  const [pendingReq, setPendingReq] = useState<PendingYardRequest | null>(() =>
    readPendingYard(owner, accountId, roomId),
  )
  const [tab, setTab] = useState<'starter' | 'free'>(() =>
    readPendingYard(owner, accountId, roomId) ? 'free' : 'starter',
  )
  const [freeTab, setFreeTab] = useState<'place' | 'shop'>(() =>
    readPendingYard(owner, accountId, roomId)
      ? 'shop'
      : (Array.isArray(home.yardInventory) && home.yardInventory.length > 0) ||
          (Array.isArray(home.yardProps) && home.yardProps.length > 0)
        ? 'place'
        : 'shop',
  )
  const [selected, select] = useState(0)
  const [catalogId, setCatalogId] = useState<YardPropItemId>('woodenBench')
  const [selectedPropId, setSelectedPropId] = useState<string | null>(null)
  const [stowedId, setStowedId] = useState<string | null>(null)
  const [pending, setPending] = useState<'buy' | 'expand' | 'refresh' | null>(null)
  const inFlight = useRef(false)
  const [hint, report] = useState('')
  useEffect(() => {
    const restored = readPendingYard(owner, accountId, roomId)
    setPendingReq(restored)
    if (restored) {
      setTab('free')
      setFreeTab('shop')
      if (restored.kind === 'buyYardProp') setCatalogId(restored.item)
    }
  }, [owner, accountId, roomId])
  const spots = home.yardSpots ?? initialYard
  const mask = home.yard ?? 3
  const tier = sanitizeIslandTier(home.islandTier)
  const limit = YARD_PROP_LIMITS[tier]
  const placedProps = Array.isArray(home.yardProps) ? home.yardProps : []
  const stowedProps = Array.isArray(home.yardInventory) ? home.yardInventory : []
  const selectedProp = placedProps.find((p) => p.id === selectedPropId) ?? null
  const selectedStowed = stowedProps.find((s) => s.id === stowedId) ?? null
  const selectedCatalog = yardCatalog.find((e) => e.id === catalogId) ?? yardCatalog[0]
  const currency = owner === 'shared' ? '핑크별' : '별 조각'
  const nextTier = tier < 3 ? ((tier + 1) as 2 | 3) : null
  const expandCost = nextTier ? ISLAND_EXPAND_COST[nextTier] : null
  const active = !!(mask & (1 << selected))
  const spot = spots[selected]
  const revision = home.yardRevision ?? 0
  const scopedRoom = owner === 'shared' ? (roomId ?? null) : null

  function newRequestId(prefix: string) {
    return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : prefix + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10)
  }

  async function executeRequest(req: PendingYardRequest) {
    if (inFlight.current) return
    if (req.owner !== owner || req.accountId !== accountId || req.roomId !== scopedRoom) {
      report('계정 또는 공간 정보가 바뀌었어요. 다시 확인해 주세요.')
      return
    }
    inFlight.current = true
    setPending(req.kind === 'buyYardProp' ? 'buy' : 'expand')
    report('')
    try {
      const outcome =
        req.kind === 'buyYardProp'
          ? await onBuyProp!(req.item, req.requestId)
          : await onExpandIsland!(req.targetTier, req.requestId)
      if (outcome.status === 'ok') {
        clearPendingYard(owner, accountId, scopedRoom)
        setPendingReq(null)
        if (req.kind === 'buyYardProp') {
          report(`${yardCatalogItem(req.item)?.name ?? req.item} 구매 완료 · 보관함에서 골라 지도 위에 놓아 주세요.`)
        } else {
          report(
            `${req.targetTier}단계 ${ISLAND_ZONES[req.targetTier].name} 확장 완료! 최대 ${YARD_PROP_LIMITS[req.targetTier]}개까지 놓을 수 있어요.`,
          )
        }
      } else if (outcome.status === 'rejected') {
        clearPendingYard(owner, accountId, scopedRoom)
        setPendingReq(null)
        report(outcome.error)
      } else {
        // Uncertain outcome (network drop / timeout / abort / 5xx): keep persisted for safe idempotent retry.
        writePendingYard(req)
        setPendingReq(req)
        report(outcome.error)
      }
    } finally {
      inFlight.current = false
      setPending(null)
    }
  }

  async function handleBuy(item: YardPropItemId) {
    if (disabled || !onBuyProp || !accountId || inFlight.current) return
    if (pendingReq) {
      if (pendingReq.kind === 'buyYardProp' && pendingReq.item === item) {
        await executeRequest(pendingReq)
        return
      }
      report('이전 요청 결과를 먼저 확인해 주세요.')
      return
    }
    const req: PendingYardRequest = {
      kind: 'buyYardProp',
      owner,
      accountId,
      roomId: scopedRoom,
      item,
      requestId: newRequestId('buy'),
      createdAt: Date.now(),
    }
    if (!writePendingYard(req)) {
      report('브라우저 저장 공간을 확인할 수 없어 구매 요청을 보내지 않았어요. 저장 공간을 확인한 뒤 다시 시도해 주세요.')
      return
    }
    setPendingReq(req)
    await executeRequest(req)
  }

  async function handleExpand() {
    if (disabled || !onExpandIsland || !accountId || inFlight.current) return
    if (pendingReq) {
      if (pendingReq.kind === 'expandIsland') {
        await executeRequest(pendingReq)
        return
      }
      report('이전 요청 결과를 먼저 확인해 주세요.')
      return
    }
    if (!nextTier) return
    const req: PendingYardRequest = {
      kind: 'expandIsland',
      owner,
      accountId,
      roomId: scopedRoom,
      targetTier: nextTier,
      requestId: newRequestId('exp'),
      createdAt: Date.now(),
    }
    if (!writePendingYard(req)) {
      report('브라우저 저장 공간을 확인할 수 없어 섬 확장 요청을 보내지 않았어요. 저장 공간을 확인한 뒤 다시 시도해 주세요.')
      return
    }
    setPendingReq(req)
    await executeRequest(req)
  }

  async function handleRefreshStatus() {
    if (disabled || !onRefreshYard || inFlight.current) return
    inFlight.current = true
    setPending('refresh')
    report('')
    try {
      const ok = await onRefreshYard()
      report(ok ? '서버 잔액과 보관함 상태를 다시 확인했어요.' : '서버 상태를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.')
    } finally {
      inFlight.current = false
      setPending(null)
    }
  }

  function handleDismissPending() {
    if (!pendingReq || inFlight.current) return
    if (!window.confirm('이미 서버에 반영됐을 수 있어요. 확인을 중단하고 대기 기록을 지울까요?')) return
    clearPendingYard(owner, accountId, scopedRoom)
    setPendingReq(null)
    report('이전 요청 확인을 중단했어요. 새로 구매하기 전에 보관함과 잔액을 확인해 주세요.')
  }

  function place(next: YardSpot) {
    if (disabled) return
    try {
      yardLayout(
        spots.map((s, i) => (i === selected ? next : s)),
        mask | (1 << selected),
        placedProps,
      )
      report('')
      decorate(selected, next)
    } catch (error) {
      report((error as Error).message)
    }
  }

  function placeOrMoveProp(x: number, z: number) {
    if (disabled || !onYardProp) return
    try {
      if (selectedProp) {
        const nextList: YardPlacedProp[] = placedProps.map((p) =>
          p.id === selectedProp.id ? { ...p, x, z } : p,
        )
        validateYardProps(nextList, { tier, expectedOwner: owner, spots, mask })
        report('')
        onYardProp({
          type: 'yardProp',
          op: 'move',
          prop: { id: selectedProp.id, item: selectedProp.item, x, z, turn: selectedProp.turn },
          revision,
        })
      } else if (selectedStowed) {
        const nextProp: YardPlacedProp = {
          id: selectedStowed.id,
          item: selectedStowed.item,
          owner,
          x,
          z,
          turn: 0,
        }
        validateYardProps([...placedProps, nextProp], { tier, expectedOwner: owner, spots, mask })
        report('')
        setStowedId(null)
        setSelectedPropId(selectedStowed.id)
        onYardProp({
          type: 'yardProp',
          op: 'place',
          prop: { id: selectedStowed.id, item: selectedStowed.item, x, z, turn: 0 },
          revision,
        })
      } else {
        report('보관 중인 보유 소품을 먼저 골라 주세요.')
      }
    } catch (error) {
      report((error as Error).message)
    }
  }

  function rotateSelectedProp() {
    if (disabled || !onYardProp || !selectedProp) return
    const nextTurn = (selectedProp.turn + 1) % 4
    onYardProp({
      type: 'yardProp',
      op: 'move',
      prop: {
        id: selectedProp.id,
        item: selectedProp.item,
        x: selectedProp.x,
        z: selectedProp.z,
        turn: nextTurn,
      },
      revision,
    })
  }

  function removeSelectedProp() {
    if (disabled || !onYardProp || !selectedProp) return
    report('')
    setSelectedPropId(null)
    onYardProp({
      type: 'yardProp',
      op: 'remove',
      id: selectedProp.id,
      revision,
    })
  }

  return (
    <>
      {onYardProp && (
        <div className="yard-choices" role="tablist" aria-label="마당 꾸미기 모드">
          <button
            type="button"
            role="tab"
            className="m-secondary"
            aria-selected={tab === 'starter'}
            data-chosen={tab === 'starter'}
            onClick={() => {
              setTab('starter')
              report('')
            }}
          >
            기본 소품
          </button>
          <button
            type="button"
            role="tab"
            className="m-secondary"
            aria-selected={tab === 'free'}
            data-chosen={tab === 'free'}
            onClick={() => {
              setTab('free')
              report('')
            }}
          >
            <Sparkles size={15} />
            자유 배치 ({placedProps.length}/{limit})
          </button>
        </div>
      )}

      {tab === 'starter' ? (
        <>
          <p>소품을 고른 뒤 지도에서 놓을 자리를 눌러 주세요.</p>
          <div className="yard-choices">
            {decor.map((name, i) => {
              const Icon = icons[i]
              const visible = !!(mask & (1 << i))
              return (
                <button
                  key={name}
                  className="m-secondary"
                  disabled={disabled}
                  aria-pressed={visible}
                  data-chosen={selected === i}
                  onClick={() => {
                    select(i)
                    report('')
                    if (!visible) {
                      try {
                        yardLayout(spots, mask | (1 << i), placedProps)
                        decorate(i)
                      } catch {
                        report('빈 잔디를 눌러 새 자리를 골라 주세요.')
                      }
                    }
                  }}
                >
                  <Icon />
                  {name}
                </button>
              )
            })}
          </div>
          <button
            aria-label="마당 배치 지도"
            className="yard-map"
            disabled={disabled}
            onClick={(e) => {
              const box = e.currentTarget.getBoundingClientRect()
              const x = e.detail ? (e.clientX - box.left) / box.width : 0.7
              const z = e.detail ? (e.clientY - box.top) / box.height : 0.5
              place({ ...spot, x: Math.round((x * 16 - 8) * 4) / 4, z: Math.round((z * 13 + 3.5) * 4) / 4 })
            }}
            onKeyDown={(e) => {
              const step: Record<string, number[]> = {
                ArrowLeft: [-1, 0],
                ArrowRight: [1, 0],
                ArrowUp: [0, -1],
                ArrowDown: [0, 1],
              }
              if (!step[e.key]) return
              e.preventDefault()
              const [x, z] = step[e.key]
              place({ ...spot, x: spot.x + x * 0.5, z: spot.z + z * 0.5 })
            }}
          >
            <span>집</span>
            {spots.map(({ x, z, turn }, i) => {
              const Icon = icons[i]
              return mask & (1 << i) ? (
                <i
                  key={i}
                  data-chosen={i === selected}
                  style={{
                    left: ((x + 8) / 16) * 100 + '%',
                    top: ((z - 3.5) / 13) * 100 + '%',
                    transform: 'translate(-50%,-50%) rotate(' + turn * 90 + 'deg)',
                  }}
                >
                  <Icon size={18} />
                </i>
              ) : null
            })}
          </button>
          <div className="yard-choices">
            <button
              className="m-secondary"
              disabled={!active || disabled}
              onClick={() => place({ ...spot, turn: (spot.turn + 1) % 4 })}
            >
              <RotateCw />
              90° 회전
            </button>
            <button
              className="m-secondary"
              disabled={!active || disabled}
              onClick={() => {
                report('')
                decorate(selected)
              }}
            >
              <Archive />
              보관하기
            </button>
          </div>
          <p role="status">
            {hint || decor[selected] + ' · ' + (active ? spot.turn * 90 + '° · 자동 저장' : '보관 중')}
          </p>
        </>
      ) : (
        <>
          <div className="yard-choices yard-subtabs" role="tablist" aria-label="자유 배치 메뉴">
            <button
              type="button"
              role="tab"
              className="m-secondary"
              aria-selected={freeTab === 'place'}
              data-chosen={freeTab === 'place'}
              onClick={() => {
                setFreeTab('place')
                report('')
              }}
            >
              배치 · 보관함{stowedProps.length > 0 ? ` (${stowedProps.length})` : ''}
            </button>
            <button
              type="button"
              role="tab"
              className="m-secondary"
              aria-selected={freeTab === 'shop'}
              data-chosen={freeTab === 'shop'}
              onClick={() => {
                setFreeTab('shop')
                report('')
              }}
            >
              <ShoppingBag size={15} />
              상점 · 확장
            </button>
          </div>
          {pendingReq && (
            <div className="yard-pending" role="alert">
              <strong>
                {pendingReq.kind === 'buyYardProp'
                  ? `이전 구매 요청 결과를 확인하지 못했어요 (${yardCatalogItem(pendingReq.item)?.name ?? pendingReq.item})`
                  : `이전 ${pendingReq.targetTier}단계 섬 확장 요청 결과를 확인하지 못했어요`}
              </strong>
              <p>중복 차감을 막기 위해 같은 요청 번호로 결과를 다시 확인해요.</p>
              <div className="yard-choices">
                <button
                  type="button"
                  className="m-primary"
                  disabled={disabled || !!pending || !canPurchase}
                  onClick={() => void executeRequest(pendingReq)}
                >
                  <RefreshCw size={15} />
                  {pending ? '확인 중…' : '결과 다시 확인'}
                </button>
                {onRefreshYard && (
                  <button
                    type="button"
                    className="m-secondary"
                    disabled={disabled || !!pending}
                    onClick={() => void handleRefreshStatus()}
                  >
                    상태 조회
                  </button>
                )}
              </div>
              <button
                type="button"
                className="m-secondary yard-dismiss-btn"
                disabled={disabled || !!pending}
                onClick={handleDismissPending}
              >
                확인 중단
              </button>
            </div>
          )}
          <div className="yard-economy">
            <div className="yard-economy-head">
              <strong>
                {owner === 'shared' ? '우리 마당' : '개인 마당'} · {tier}단계 {ISLAND_ZONES[tier].name} (
                {placedProps.length}/{limit})
              </strong>
              <span className="yard-balance" aria-label={`${currency} ${stars}개`}>
                <Star size={14} fill={owner === 'shared' ? '#ff86a5' : '#f4ce83'} />
                {currency} {stars.toLocaleString('ko-KR')}
              </span>
            </div>
            {freeTab === 'shop' &&
              onExpandIsland &&
              (pendingReq?.kind === 'expandIsland' ? (
                <button
                  type="button"
                  className="m-secondary yard-expand-btn"
                  disabled={disabled || !!pending || !canPurchase}
                  onClick={() => void handleExpand()}
                >
                  <Expand size={15} />
                  {pending === 'expand'
                    ? '섬 확장 결과 확인 중…'
                    : `${pendingReq.targetTier}단계 확장 결과 다시 확인`}
                </button>
              ) : nextTier && expandCost !== null ? (
                <button
                  type="button"
                  className="m-secondary yard-expand-btn"
                  disabled={disabled || !!pending || !!pendingReq || !canPurchase || stars < expandCost}
                  onClick={() => void handleExpand()}
                >
                  <Expand size={15} />
                  {pending === 'expand'
                    ? '섬 확장 중…'
                    : pendingReq
                      ? '이전 요청 결과 확인 필요'
                      : !canPurchase
                        ? owner === 'shared'
                          ? '커플 연결 후 섬 확장 가능'
                          : '로그인 후 섬 확장 가능'
                        : stars < expandCost
                          ? `${nextTier}단계 확장 (${ISLAND_ZONES[nextTier].name}) · ${currency} ${expandCost - stars}개 부족`
                          : `${nextTier}단계 확장 (${ISLAND_ZONES[nextTier].name}) · ${currency} ${expandCost}개`}
                </button>
              ) : (
                <small className="yard-max-tier">3단계 넓은 섬까지 모두 확장했어요.</small>
              ))}
          </div>
          {freeTab === 'shop' ? (
            <>
              <div className="yard-choices yard-catalog" aria-label="마당 소품 상점">
                {yardCatalog.map((entry) => {
                  const Icon = propIcons[entry.id] ?? Sparkles
                  const locked = entry.tier > tier
                  const ownedCopies = stowedProps.filter((s) => s.item === entry.id)
                  const ownedItem = ownedCopies[0]
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      className="m-secondary"
                      disabled={disabled || locked}
                      data-chosen={catalogId === entry.id}
                      onClick={() => {
                        setCatalogId(entry.id)
                        if (ownedItem) {
                          setSelectedPropId(null)
                          setStowedId(ownedItem.id)
                        }
                        report('')
                      }}
                    >
                      <span className="yard-item-title">
                        <Icon size={15} />
                        {entry.name}
                      </span>
                      <small className="yard-item-meta">
                        {locked
                          ? `${entry.tier}단계 잠금`
                          : ownedCopies.length > 0
                            ? `보관 ${ownedCopies.length}개 · ${currency} ${entry.price}`
                            : `${currency} ${entry.price}`}
                      </small>
                    </button>
                  )
                })}
              </div>
              {onBuyProp &&
                selectedCatalog &&
                selectedCatalog.tier <= tier &&
                (() => {
                  const isSamePendingBuy =
                    pendingReq?.kind === 'buyYardProp' && pendingReq.item === selectedCatalog.id
                  const blockedByOtherPending = !!pendingReq && !isSamePendingBuy
                  return (
                    <button
                      type="button"
                      className="m-primary yard-buy-btn"
                      disabled={
                        disabled ||
                        !!pending ||
                        blockedByOtherPending ||
                        !canPurchase ||
                        (!isSamePendingBuy && stars < selectedCatalog.price)
                      }
                      onClick={() => void handleBuy(selectedCatalog.id)}
                    >
                      <ShoppingBag size={16} />
                      {pending === 'buy'
                        ? isSamePendingBuy
                          ? '구매 결과 확인 중…'
                          : '구매 중…'
                        : isSamePendingBuy
                          ? `${selectedCatalog.name} 구매 결과 다시 확인`
                          : blockedByOtherPending
                            ? '이전 요청 결과 확인 필요'
                            : !canPurchase
                              ? owner === 'shared'
                                ? '커플 연결 후 구매 가능'
                                : '로그인 후 구매 가능'
                              : stars < selectedCatalog.price
                                ? `${selectedCatalog.name} · ${currency} ${selectedCatalog.price - stars}개 부족`
                                : `${selectedCatalog.name} 구매 · ${currency} ${selectedCatalog.price}개`}
                    </button>
                  )
                })()}
              {stowedProps.length > 0 && (
                <button
                  type="button"
                  className="m-secondary yard-goto-place"
                  onClick={() => {
                    setFreeTab('place')
                    report('')
                  }}
                >
                  보관 중인 마당 소품 ({stowedProps.length}) · 배치하러 가기
                </button>
              )}
              <p role="status">
                {hint || `${selectedCatalog.name} · ${selectedCatalog.summary}`}
              </p>
            </>
          ) : (
            <>
              {stowedProps.length > 0 ? (
                <>
                  <small className="yard-inv-label">
                    보관 중인 마당 소품 ({stowedProps.length}) · 선택 후 지도를 눌러 배치
                  </small>
                  <div className="yard-choices yard-catalog yard-inv-list" aria-label="보관 중인 마당 소품">
                    {stowedProps.map((item) => {
                      const Icon = propIcons[item.item] ?? Sparkles
                      const meta = yardCatalogItem(item.item)
                      const locked = (meta?.tier ?? 1) > tier
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className="m-secondary"
                          disabled={disabled || locked}
                          data-chosen={stowedId === item.id}
                          onClick={() => {
                            setSelectedPropId(null)
                            setStowedId(item.id)
                            report('')
                          }}
                        >
                          <span className="yard-item-title">
                            <Icon size={15} />
                            {meta?.name ?? item.item}
                          </span>
                          <small className="yard-item-meta">보관 중</small>
                        </button>
                      )
                    })}
                  </div>
                </>
              ) : placedProps.length === 0 ? (
                <div className="yard-empty-place">
                  <p>아직 보관 중이거나 배치한 소품이 없어요.</p>
                  <button
                    type="button"
                    className="m-secondary"
                    onClick={() => {
                      setFreeTab('shop')
                      report('')
                    }}
                  >
                    <ShoppingBag size={15} />
                    상점 · 확장에서 소품 구매하기
                  </button>
                </div>
              ) : null}
              <button
                aria-label="자유 배치 마당 지도"
                className="yard-map yard-map-free"
                disabled={disabled}
                onClick={(e) => {
                  const box = e.currentTarget.getBoundingClientRect()
                  const nx = e.detail ? (e.clientX - box.left) / box.width : 0.3
                  const nz = e.detail ? (e.clientY - box.top) / box.height : 0.65
                  const x = Math.round((nx * 28 - 14) * 4) / 4
                  const z = Math.round((nz * 22 - 3) * 4) / 4
                  placeOrMoveProp(x, z)
                }}
              >
                <span>집</span>
                {placedProps.map((p) => {
                  const Icon = propIcons[p.item] ?? Sparkles
                  return (
                    <i
                      key={p.id}
                      data-chosen={p.id === selectedPropId}
                      style={{
                        left: ((p.x + 14) / 28) * 100 + '%',
                        top: ((p.z + 3) / 22) * 100 + '%',
                        transform: 'translate(-50%,-50%) rotate(' + p.turn * 90 + 'deg)',
                      }}
                      onClick={(ev) => {
                        ev.stopPropagation()
                        setStowedId(null)
                        setSelectedPropId(p.id)
                        report('')
                      }}
                    >
                      <Icon size={p.id === selectedPropId ? 16 : 13} />
                    </i>
                  )
                })}
              </button>
              <div className="yard-choices">
                <button
                  type="button"
                  className="m-secondary"
                  disabled={!selectedProp || disabled}
                  onClick={rotateSelectedProp}
                >
                  <RotateCw />
                  90° 회전
                </button>
                <button
                  type="button"
                  className="m-secondary"
                  disabled={!selectedProp || disabled}
                  onClick={removeSelectedProp}
                >
                  <Archive />
                  보관하기
                </button>
              </div>
              {placedProps.length > 0 && (
                <>
                  <small className="yard-inv-label">
                    배치된 소품 목록 ({placedProps.length}/{limit}) · 겹치는 소품도 여기서 선택
                  </small>
                  <div className="yard-placed-list" aria-label="배치된 마당 소품">
                    {placedProps.map((p, idx) => {
                      const Icon = propIcons[p.item] ?? Sparkles
                      const meta = yardCatalogItem(p.item)
                      return (
                        <button
                          key={p.id}
                          type="button"
                          className="m-secondary yard-placed-chip"
                          disabled={disabled}
                          data-chosen={p.id === selectedPropId}
                          onClick={() => {
                            setStowedId(null)
                            setSelectedPropId(p.id)
                            report('')
                          }}
                        >
                          <Icon size={14} />
                          <span>
                            #{idx + 1} {meta?.name ?? p.item}
                          </span>
                          <small>{p.turn * 90}°</small>
                        </button>
                      )
                    })}
                  </div>
                </>
              )}
              <p role="status">
                {hint ||
                  (selectedProp
                    ? `${yardCatalogItem(selectedProp.item)?.name ?? selectedProp.item} · ${selectedProp.turn * 90}° · 지도를 눌러 이동`
                    : selectedStowed
                      ? `${yardCatalogItem(selectedStowed.item)?.name ?? selectedStowed.item} (보관 중) · 해금된 잔디를 눌러 배치`
                      : '배치할 보관 소품이나 이동할 배치 소품을 골라 주세요.')}
              </p>
            </>
          )}
        </>
      )}
    </>
  )
}
