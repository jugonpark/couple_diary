import { useEffect, useRef, useState, type RefObject } from 'react'
import { deviceKey, viewer } from './account'
import { edition } from './content'
import { type Game } from './game'
import { wardrobe } from './shop/wardrobe'
import { type StarWallet } from './starWallet'

const archive = 'our-trip-pre-account-stars-v1'
function backup(g: Game) {
  if (g.starEvents?.length) {
    const pending = deviceKey(archive + '-pending')
    if (!localStorage.getItem(pending))
      localStorage.setItem(pending, JSON.stringify({ stars: g.stars, events: g.starEvents }))
  }
  if (
    g.starRevision !== undefined ||
    (!g.stars && !g.wardrobe.inventory && !g.furniture.length && !g.gardenItems.length && !g.giftCost)
  )
    return
  const key = deviceKey(archive)
  if (localStorage.getItem(key)) return
  localStorage.setItem(
    key,
    JSON.stringify({
      ...g.wardrobe,
      stars: g.stars,
      furniture: g.furniture,
      gardenItems: g.gardenItems,
      purchaseOffset: g.purchaseOffset ?? 0,
      giftCost: g.giftCost ?? 0,
    }),
  )
}

class Rejected extends Error {}
class PendingFocus extends Error {
  delay:number
  constructor(delay:number){super();this.delay=delay}
}
async function call(action: string, fields: Record<string, unknown> = {}, retry = true): Promise<StarWallet> {
  const response = await fetch('/api/space', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(10000),
    body: JSON.stringify({ ...fields, action, userId: viewer?.id, contentVersion: edition.version }),
  })
  const data = await response.json()
  if(response.status===409 && (fields.event as {kind?:string})?.kind==='finish' &&
    Number.isSafeInteger(data.retryAfter) && data.retryAfter>0) throw new PendingFocus(data.retryAfter)
  if (
    response.status === 409 &&
    retry &&
    action === 'starActivity' &&
    Number.isInteger(data.retryAfter) &&
    data.retryAfter <= 2000
  ) {
    await new Promise((resolve) => setTimeout(resolve, data.retryAfter + 50))
    return call(action, fields, false)
  }
  if (response.status === 400) throw new Rejected(data.error)
  if (!response.ok) throw Error(data.error ?? '계정 지갑을 확인해 주세요.')
  return data
}

export function useStarWallet(
  game: Game,
  current: RefObject<Game>,
  setGame: (game: Game) => void,
  save: (game: Game) => boolean,
  pairWallet?: StarWallet,
) {
  const [error, report] = useState('')
  const [legacy, setLegacy] = useState<number | null>(null)
  const inflight = useRef<Promise<void> | null>(null)
  const latest = useRef<StarWallet | null>(null)
  const retryTimer=useRef<number | undefined>(undefined)
  function apply(w: StarWallet, acked: string[] = [], result?: Game['focusResult']) {
    const g = current.current
    const commands = (g.commands ?? []).filter((e) => !acked.includes(e.id))
    if (latest.current && latest.current.revision > w.revision) w = latest.current
    latest.current = w
    backup(g)
    const old = localStorage.getItem(deviceKey(archive))
    setLegacy(null)
    if (old)
      try {
        const count = JSON.parse(old)?.stars
        if (Number.isSafeInteger(count) && count >= 0) setLegacy(count)
      } catch {
        /* Preserve malformed archives without blocking account sync. */
      }
    if (
      g.starRevision === w.revision &&
      !acked.length &&
      !g.starEvents?.length &&
      g.giftCost === w.giftCost &&
      g.purchaseOffset === w.purchaseOffset &&
      g.stars === w.stars &&
      g.wardrobe.inventory === w.inventory &&
      g.wardrobe.outfits.join() === w.outfits.join() &&
      g.furniture.join() === w.furniture.join() &&
      g.gardenItems.join() === w.gardenItems.join()
    )
      return
    const next: Game = {
      ...g,
      stars: w.stars,
      starRevision: w.revision,
      starEvents: undefined,
      focusResult: result??g.focusResult,
      commands,
      wardrobe: wardrobe(w.inventory, w.outfits),
      gardenItems: w.gardenItems,
      furniture: w.furniture,
      giftCost: w.giftCost,
      purchaseOffset: w.purchaseOffset,
      travelXp: g.starRevision === undefined ? Math.max(g.travelXp ?? 0, w.legacyXp) : g.travelXp,
    }
    if (!save(next)) throw Error('기기 저장 공간을 확인해 주세요.')
    current.current = next
    setGame(next)
  }
  async function refresh() {
    if (!viewer) return
    if (inflight.current) return inflight.current
    const task = async () => {
      try {
        let error = ''
        do {
          const event = current.current.commands?.[0]
          if (!event) {
            apply(await call('readStars'))
            continue
          }
          const queue=current.current.commands??[]
          const existingOnly=event.kind==='start' && queue.some(e=>e.kind==='finish'&&e.key===event.key)
          try {
            const wallet=await call('starActivity',{event,existingOnly})
            apply(wallet,[event.id],event.kind==='finish'?'credited':undefined)
          } catch (e) {
            if(e instanceof PendingFocus){
              window.clearTimeout(retryTimer.current)
              retryTimer.current=window.setTimeout(()=>void refresh(),Math.min(30000,e.delay+50))
              report('집중 기록을 저장했어요. 서버 시간 확인 후 자동으로 다시 요청해요.')
              return
            }
            if (!(e instanceof Rejected)) throw e
            error = e.message
            const ids=existingOnly && event.kind==='start'
              ? queue.filter(item=>'key' in item && item.key===event.key &&
                ['start','pause','resume','finish'].includes(item.kind)).map(item=>item.id)
              : [event.id]
            apply(await call('readStars'),ids,existingOnly||event.kind==='finish'?'local':undefined)
          }
        } while (current.current.commands?.length)
        report(error)
      } catch {
        report('계정 지갑 연결을 확인해 주세요. 미전송 적립은 기기에 남아 있어요.')
      } finally {
        inflight.current = null
      }
    }
    inflight.current = task()
    return inflight.current
  }
  useEffect(() => {
    if (!viewer) return
    const update = () => {
      if (!document.hidden) void refresh()
    }
    window.addEventListener('focus', update)
    window.addEventListener('online', update)
    const timer = setInterval(update, 30000)
    return () => {
      window.clearTimeout(retryTimer.current)
      clearInterval(timer)
      window.removeEventListener('focus', update)
      window.removeEventListener('online', update)
    }
  }, [])
  useEffect(() => {
    void refresh()
  }, [])
  useEffect(() => {
    if (game.commands?.length) void refresh()
  }, [game.commands?.length])
  useEffect(() => {
    if (viewer && pairWallet)
      try {
        apply(pairWallet)
      } catch {
        report('기기 저장 공간을 확인해 주세요.')
      }
  }, [pairWallet?.revision])
  async function purchase(action: string, fields: Record<string, unknown>) {
    try {
      await refresh()
      if (current.current.commands?.length) throw Error('적립 내역을 먼저 동기화해 주세요.')
      apply(await call(action, fields))
      report('')
      return true
    } catch (e) {
      report(e instanceof Error && /[가-힣]/.test(e.message) ? e.message : '계정 지갑을 다시 확인해 주세요.')
      return false
    }
  }
  async function importLegacy() {
    if (
      legacy === null ||
      !confirm('기기의 별 조각과 구매 목록을 계정 내역과 대조할까요? 잔액과 기기 원본은 그대로 유지돼요.')
    )
      return
    if (
      await purchase('importLegacyStars', {
        legacy: JSON.parse(localStorage.getItem(deviceKey(archive)) ?? 'null'),
      })
    )
      report('계정 내역과 일치해요. 추가 지급은 없어요.')
  }
  return {
    error,
    legacy,
    importLegacy,
    purchase,
    refresh,
    stars: game.stars,
    pending: game.commands?.length ?? 0,
  }
}
export type StarControl = ReturnType<typeof useStarWallet>
