export type Viewer = { id: string; name: string; linked: boolean; room: string | null }
export let viewer: Viewer | null = null
export let loginRequired = false
export let inviteRequired = false
let scope = ''
export function deviceKey(name: string) {
  return scope + name
}
export const legacyKey = 'our-trip-pair'
export async function authCall(action: string, fields: Record<string, string> = {}) {
  const response = await fetch('/api/account', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...fields }),
    signal: AbortSignal.timeout(12000),
  })
  const data = await response.json()
  if (!response.ok) throw Error(data.error || '계정에 연결할 수 없어요.')
  return data as { tickets?: {message:string;created:number;reply:string|null}[]; user: Viewer | null; recovery?: string; requireLogin?: boolean; inviteRequired?: boolean }
}
// Existing keys stay in place. A new account can claim this device's guest journal, never another user's.
const owners = 'our-trip-profiles'
function profiles() {
  return JSON.parse(localStorage.getItem(owners) ?? '{}') as Record<string, string>
}
export function keepDevice(id: string) {
  const map = profiles()
  map[id] = scope
  localStorage.setItem(owners, JSON.stringify(map))
  localStorage.removeItem(deviceKey(legacyKey))
}
export async function bootstrap() {
  try {
    const data = await authCall('me')
    viewer = data.user
    loginRequired = !!data.requireLogin
    inviteRequired = !!data.inviteRequired
  } catch {
    loginRequired = typeof location !== 'undefined' && location.protocol === 'https:'
    inviteRequired = loginRequired
  }
  try {
    const map = profiles()
    scope = viewer
      ? (map[viewer.id] ?? 'user:' + viewer.id + ':')
      : Object.keys(map).length
        ? 'guest:' + Object.keys(map).length + ':'
        : ''
  } catch {
    if (viewer) scope = 'user:' + viewer.id + ':'
  }
}
