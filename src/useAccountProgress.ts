import { useEffect, useRef, useState } from 'react'
import { deviceKey, viewer, reserveGuest } from './account'
import {guestProgress} from './guestProgress'
import { cleanProgress, mergeProgress, type Progress } from './accountProgress'
import type { Profile, Profiles, Role } from './pair'

type Character = { role: Role; profile: Profile }
type Saved = { value: Progress; version: number }
type Snapshot = { value: Progress | null; version: number; lastCharacter?: Character }
type Choice = 'local' | 'remote' | 'previous'
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const checkpoint = 'our-trip-progress-cast-v1'
function lastCast(): (Pick<Saved, 'version'> & { cast: Profiles }) | null {
  try {
    return JSON.parse(localStorage.getItem(deviceKey(checkpoint)) ?? 'null')
  } catch {
    return null
  }
}

function request(userId: string): Promise<Snapshot>
function request(userId: string, value: Progress, version: number): Promise<Saved>
async function request(userId: string, value?: Progress, version?: number): Promise<Snapshot> {
  const response = await fetch('/api/space', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(10000),
    body: JSON.stringify({ userId, action: value ? 'saveProgress' : 'readProgress', value, version }),
  })
  if (!response.ok) throw Error()
  return response.json()
}

export function useAccountProgress(local: Progress, castKey: string, apply: (p: Progress) => boolean) {
  const [message, report] = useState('계정 진행도를 확인하고 있어요.')
  const [conflict, setConflict] = useState<Saved | null>(null)
  const [previous, setPrevious] = useState<Character>()
  const [guest,setGuest]=useState(()=>{
    try {return guestProgress(castKey)} catch {return null}
  })
  const [importing,setImporting]=useState(false)
  const [importMessage,notify]=useState('')
  const [saving,setSaving]=useState(false)
  const [base] = useState(lastCast)
  const known = useRef(base)
  const busy = useRef(false)
  const latest = useRef({ local, apply })
  const serialized = JSON.stringify(local)
  useEffect(() => {
    latest.current = { local, apply }
  })
  async function importGuest(useGuestCast:boolean) {
    if(!viewer || !guest || conflict) return
    if(busy.current) {
      notify('계정 확인 중이에요. 잠시 후 다시 눌러 주세요.')
      return
    }
    const userId=viewer.id
    busy.current=true
    setSaving(true)
    notify('')
    try {
      const remote=await request(userId)
      const device=cleanProgress(latest.current.local)
      const candidate=guestProgress(castKey)
      if(!candidate || !same(candidate,guest)) {
        setGuest(candidate)
        setImporting(false)
        throw Error()
      }
      if(!remote.value || !same(remote.value.cast,device.cast)) throw Error()
      const value=mergeProgress(mergeProgress(remote.value,device),candidate.value)
      if(useGuestCast && candidate.hasCast) value.cast=candidate.value.cast
      reserveGuest(candidate.prefix)
      const saved=await request(userId,value,remote.version)
      if(!same(saved.value.cast,value.cast) || !same(device,cleanProgress(latest.current.local)) ||
        !latest.current.apply(saved.value)) throw Error()
      known.current={cast:saved.value.cast,version:saved.version}
      localStorage.setItem(deviceKey(checkpoint),JSON.stringify(known.current))
      setImporting(false)
      notify('진행도를 가져왔어요. 기기 원본은 그대로예요.')
    } catch {
      notify('진행도를 가져오지 못했어요. 원본은 그대로예요. 계정과 연결을 확인하고 다시 시도해 주세요.')
    } finally {
      busy.current=false
      setSaving(false)
    }
  }
  async function sync(choice?: Choice) {
    if (!viewer || busy.current) return
    busy.current = true
    const userId = viewer.id
    const start = latest.current.local
    try {
      const device = cleanProgress(start)
      const remote = await request(userId)
      setPrevious(remote.lastCharacter)
      const prior = known.current
      const edited = prior && !same(device.cast, prior.cast)
      const chooseLocal = choice === 'local' && conflict?.version === remote.version
      const chooseRemote = choice === 'remote' && conflict?.version === remote.version
      const fresh = !prior && !localStorage.getItem(deviceKey(castKey))
      const useServer = chooseRemote || (!chooseLocal && (fresh || (prior && !edited)))
      const upload = remote.value ? mergeProgress(remote.value, device) : device
      if (!useServer && (chooseLocal || (edited && prior.version === remote.version)))
        upload.cast = device.cast
      const restore =
        choice === 'previous' &&
        previous &&
        same(remote.lastCharacter, previous) &&
        prior?.version === remote.version &&
        same(prior.cast, device.cast)
      if (restore) {
        upload.cast = [...device.cast]
        upload.cast[previous.role] = previous.profile
      }
      const saved =
        remote.value && same(upload, remote.value)
          ? { value: remote.value, version: remote.version }
          : await request(userId, upload, remote.version)
      if (!same(start, latest.current.local)) return
      const different = !same(saved.value.cast, device.cast)
      const clash =
        different &&
        !(useServer && remote.version === saved.version) &&
        !(restore && same(upload.cast, saved.value.cast))
      const next = clash ? { ...saved.value, cast: device.cast } : saved.value
      if (!latest.current.apply(next)) throw Error()
      setConflict(clash ? saved : null)
      if (!clash) {
        known.current = { cast: next.cast, version: saved.version }
        localStorage.setItem(deviceKey(checkpoint), JSON.stringify(known.current))
      }
      report(
        clash
          ? '진행도는 합쳤어요. 서로 다른 캐릭터 중 사용할 쪽을 골라 주세요.'
          : '개인 진행도를 계정에 저장했어요.',
      )
    } catch {
      report('진행도를 맞추지 못했어요. 연결과 기기 저장 공간을 확인해 주세요.')
    } finally {
      busy.current = false
      if (!same(start, latest.current.local)) void sync()
    }
  }
  useEffect(() => {
    if (!viewer) return
    const timer = setTimeout(() => void sync(), 150)
    return () => clearTimeout(timer)
  }, [serialized])
  useEffect(() => {
    if (!viewer) return
    const refresh = () => {
      if (!document.hidden) void sync()
    }
    window.addEventListener('online', refresh)
    window.addEventListener('focus', refresh)
    const timer = setInterval(refresh, 30000)
    return () => {
      window.removeEventListener('online', refresh)
      window.removeEventListener('focus', refresh)
      clearInterval(timer)
    }
  }, [])
  return { message, remote: conflict?.value.cast, local: local.cast, sync, previous,
    guest:guest && !conflict ? {
      xp:guest.value.xp,cast:guest.hasCast&&!same(local.cast,guest.value.cast)?guest.value.cast:null,
      importing,importMessage,saving,importGuest,
      preview:(open:boolean)=>{setImporting(open);notify('')},
    }:null }
}
export type ProgressSync = ReturnType<typeof useAccountProgress>
