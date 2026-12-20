import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { ServerResponse } from 'node:http'

export function record(dir: string, event: string, actor: string, target: string, status: number) {
  append(dir, { at: Date.now(), event, actor, target, status })
}

export type AuditDetail = {
  reason?: string
  operation?: string
  keys?: string[]
  prices?: string[]
  version?: number
  restored?: number
  ticket?: string
}
type Entry = AuditDetail & {
  at: number
  event: string
  actor: string
  target: string
  status: number
}
function append(dir: string, entry: Entry) {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const file = join(dir, 'events.jsonl')
  if (existsSync(file) && statSync(file).size >= 512 * 1024) renameSync(file, file + '.previous')
  appendFileSync(file, JSON.stringify(entry) + '\n', {
    mode: 0o600,
  })
}

// The business operation may already be committed. Retry logging independently.
export function auditWriter(dir: string) {
  const pending: Entry[] = []
  function flush() {
    try {
      while (pending.length) {
        append(dir, pending[0])
        pending.shift()
      }
      return true
    } catch {
      return false
    }
  }
  function record(event: string, actor: string, target: string, status: number, detail: AuditDetail = {}) {
    if (pending.length >= 1000) {
      pending.shift()
      console.warn('관리 이력 대기열 초과 · 가장 오래된 기록 유실')
    }
    pending.push({ at: Date.now(), event, actor, target, status, ...detail })
    return flush()
  }
  return { record, flush }
}

export function recent(dir: string) {
  const file = join(dir, 'events.jsonl')
  return [file + '.previous', file]
    .flatMap((path) =>
      existsSync(path)
        ? readFileSync(path, 'utf8')
            .trim()
            .split('\n')
            .filter(Boolean)
            .slice(-100)
            .flatMap((line) => {
              try {
                return [JSON.parse(line)]
              } catch {
                return []
              }
            })
        : [],
    )
    .slice(-100)
    .reverse()
}

// Never persist request bodies, photo paths, cookies or exception messages.
export function trackErrors(dir: string, url: string | undefined, res: ServerResponse) {
  if (!url?.startsWith('/api/')) return
  const target = ['account', 'pair', 'space', 'photo'].find((k) => url.split('/')[2] === k) ?? 'other'
  res.once('finish', () => {
    if (res.statusCode < 400) return
    try {
      record(join(dir, 'operations'), 'apiError', 'app', target, res.statusCode)
    } catch {
      console.warn('API 상태 기록 실패')
    }
  })
}
