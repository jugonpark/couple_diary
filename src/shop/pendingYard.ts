import type { YardPropOwner } from '../home/yard.ts'
import { yardCatalogItem, type YardPropItemId } from './yardCatalog.ts'

export type YardActionOutcome =
  | { status: 'ok' }
  | { status: 'rejected'; error: string }
  | { status: 'uncertain'; error: string }

export type PendingYardRequest =
  | {
      kind: 'buyYardProp'
      owner: YardPropOwner
      accountId: string
      roomId: string | null
      item: YardPropItemId
      requestId: string
      createdAt: number
    }
  | {
      kind: 'expandIsland'
      owner: YardPropOwner
      accountId: string
      roomId: string | null
      targetTier: 2 | 3
      requestId: string
      createdAt: number
    }

export function pendingYardKey(
  owner: YardPropOwner,
  accountId: string | null | undefined,
  roomId: string | null | undefined,
): string | null {
  if (!accountId) return null
  if (owner === 'shared' && !roomId) return null
  return `trip-pending-yard-v1:${owner}:${accountId}:${owner === 'shared' ? roomId : 'personal'}`
}

export function readPendingYard(
  owner: YardPropOwner,
  accountId: string | null | undefined,
  roomId: string | null | undefined,
): PendingYardRequest | null {
  const key = pendingYardKey(owner, accountId, roomId)
  if (!key || !accountId) return null
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const data = JSON.parse(raw) as Record<string, unknown>
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null
    const expectedRoom = owner === 'shared' ? (roomId ?? null) : null
    if (
      data.owner !== owner ||
      data.accountId !== accountId ||
      data.roomId !== expectedRoom ||
      typeof data.requestId !== 'string' ||
      data.requestId.length < 4 ||
      data.requestId.length > 80 ||
      typeof data.createdAt !== 'number' ||
      !Number.isFinite(data.createdAt)
    )
      return null
    if (data.kind === 'buyYardProp') {
      const entry = yardCatalogItem(data.item)
      if (!entry) return null
      return {
        kind: 'buyYardProp',
        owner,
        accountId,
        roomId: expectedRoom,
        item: entry.id,
        requestId: data.requestId,
        createdAt: data.createdAt,
      }
    }
    if (data.kind === 'expandIsland') {
      if (data.targetTier !== 2 && data.targetTier !== 3) return null
      return {
        kind: 'expandIsland',
        owner,
        accountId,
        roomId: expectedRoom,
        targetTier: data.targetTier,
        requestId: data.requestId,
        createdAt: data.createdAt,
      }
    }
    return null
  } catch {
    return null
  }
}

export function writePendingYard(req: PendingYardRequest): boolean {
  const key = pendingYardKey(req.owner, req.accountId, req.roomId)
  if (!key) return false
  try {
    localStorage.setItem(key, JSON.stringify(req))
    return true
  } catch {
    return false
  }
}

export function clearPendingYard(
  owner: YardPropOwner,
  accountId: string | null | undefined,
  roomId: string | null | undefined,
): void {
  const key = pendingYardKey(owner, accountId, roomId)
  if (!key) return
  try {
    localStorage.removeItem(key)
  } catch {
    /* ignore storage errors */
  }
}
