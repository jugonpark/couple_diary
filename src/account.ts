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
const pendingGuest = 'our-trip-guest-import'
const progressOwner = 'our-trip-progress-owner'
function guestScope(map:Record<string,string>) {
  const count=Object.keys(map).length
  return count ? 'guest:'+count+':' : ''
}
function eligible(prefix:string,id:string) {
  const map=profiles()
  const owner=localStorage.getItem(prefix+progressOwner)
  return prefix===guestScope(map) && !Object.values(map).includes(prefix) &&
    !localStorage.getItem(prefix+'our-trip-progress-cast-v1') && (!owner || owner===id)
}
// Remember only the guest namespace used by this tab before login. Never enumerate storage.
export function rememberGuest(id:string) {
  try {
    sessionStorage.removeItem(pendingGuest)
    if(!viewer && eligible(scope,id))
      sessionStorage.setItem(pendingGuest,JSON.stringify({prefix:scope,id}))
  } catch { /* No import when storage is unavailable. */ }
}
export function guestSource() {
  try {
    const candidate=JSON.parse(sessionStorage.getItem(pendingGuest)??'null')
    if(viewer && candidate?.id===viewer.id && candidate.prefix!==scope && eligible(candidate.prefix,viewer.id))
      return candidate.prefix as string
  } catch { /* Fail closed on unreadable ownership data. */ }
  return null
}
export function reserveGuest(prefix:string) {
  if(!viewer || guestSource()!==prefix) throw Error()
  // The server can commit even if the reply is lost. Allow retries only by this account.
  localStorage.setItem(prefix+progressOwner,viewer.id)
}
export function keepDevice(id: string) {
  const map = profiles()
  const owner=localStorage.getItem(scope+progressOwner)
  if(owner && owner!==id) return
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
      : guestScope(map)
  } catch {
    if (viewer) scope = 'user:' + viewer.id + ':'
  }
}
