import { useCallback, useEffect, useRef, useState } from 'react'
import { viewer } from '../account'
import { SaveRejected, SessionChanged, useReliableSave } from '../SaveRecovery'
import type { Entry, RequestData } from '../pair'

async function request(userId: string, input: RequestData & { cursor?: string }) {
  const res = await fetch('/api/space', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, userId }),
    signal: AbortSignal.timeout(10000),
  })
  if (res.status === 401) throw new SessionChanged('로그인한 계정이 바뀌었어요. 새로고침 후 다시 로그인해 주세요.')
  const data = await res.json()
  if (!res.ok) {
    if (res.status < 500) throw new SaveRejected(data.error || '저장할 수 없어요.')
    throw Error('서버에 연결할 수 없어요.')
  }
  return data
}

// Only a deliberate copy of one device entry uses this stable receipt.
// Do not upload tasks, game state, drafts or unrelated browser data.
async function copyRequest(userId: string, source: Entry): Promise<RequestData> {
  const { id, kind, day, text, time, image, mood } = source
  const entry = { id, kind, day, text, time, image, mood, author: 0 as const }
  const bytes = new TextEncoder().encode(JSON.stringify([userId, entry]))
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  const requestId = 'import-' + Array.from(hash, n => n.toString(16).padStart(2,'0')).join('')
  return { action:'createPrivate', requestId, entry }
}

export function usePrivateDiary() {
  const userId = viewer?.id
  const reliable = useReliableSave(true)
  const [entries, setEntries] = useState<Entry[]>([])
  const [status, setStatus] = useState(userId ? '내 계정 기록을 불러오는 중…' : '')
  const [error, setError] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const cursor = useRef<string | undefined>(undefined)
  const sequence = useRef(0)
  const refresh = useCallback(async () => {
    if (!userId) return
    const stamp = ++sequence.current
    try {
      const data = await request(userId, { action:'syncPrivate', cursor:cursor.current })
      if (stamp !== sequence.current) return
      if (typeof data.cursor !== 'string' ||
          (!Array.isArray(data.entries) && data.cursor !== cursor.current)) throw Error()
      if (data.entries) setEntries(data.entries)
      setConfirmed(true)
      cursor.current = data.cursor
      setStatus('')
    } catch (e) {
      if (stamp !== sequence.current) return
      setConfirmed(false)
      if (e instanceof SessionChanged) {
        cursor.current = undefined
        setEntries([])
        setStatus(e.message)
      } else setStatus('계정 기록을 갱신하지 못했어요. 연결되면 다시 확인해요.')
    }
  }, [userId])
  useEffect(() => {
    if (!userId) return
    const resume = () => { if (!document.hidden) void refresh() }
    resume()
    const timer = window.setInterval(resume, 15000)
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('online', resume)
    window.addEventListener('focus', resume)
    return () => {
      sequence.current++
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('online', resume)
      window.removeEventListener('focus', resume)
    }
  }, [refresh, userId])

  async function send(input: RequestData) {
    if (!userId) return false
    try {
      const result = await reliable.send(input, data => request(userId, data))
      setError(result.cleanupPending ? '기록은 삭제됐어요. 서버에서 사진 파일 정리를 다시 시도해요.' : '')
      await refresh()
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : '계정에 저장하지 못했어요.')
      await refresh()
      return false
    }
  }
  async function copy(entry: Entry) {
    if (!userId || entry.visibility === 'private') return false
    try {
      return await send(await copyRequest(userId, entry))
    } catch {
      setError('기록을 복사하지 못했어요. 기기 원본은 그대로예요.')
      return false
    }
  }
  return { entries, confirmed, status, error, send, copy, enabled:!!userId, recovery:reliable.recovery(send) }
}
