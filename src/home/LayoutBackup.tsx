import { useState } from 'react'
import type { DiaryState } from '../journal/useDiary'
import { snapshotLayout, type Layouts, type Part } from './personalLayout'
import { themes } from './home'

const labels = {home:'내 집', yard:'마당'}

async function call(userId:string, input:Record<string,unknown>) {
  const response = await fetch('/api/space',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...input,userId}),signal:AbortSignal.timeout(10000),
  })
  const result = await response.json()
  if (!response.ok) throw Error(result.error || '계정 배치를 확인하지 못했어요.')
  return result
}

export function LayoutBackup({diary,userId}:{diary:DiaryState;userId:string}) {
  const [saved,setSaved] = useState<Layouts>()
  const [busy,setBusy] = useState(false)
  const [status,report] = useState('')
  async function run(task:()=>Promise<void>) {
    if (busy) return
    setBusy(true)
    report('')
    try {
      await task()
    } catch (e) {
      report(e instanceof Error && /[가-힣]/.test(e.message) ? e.message : '연결을 확인하고 계정 배치를 다시 확인해 주세요.')
    } finally { setBusy(false) }
  }
  const refresh = () => run(async()=>{
    setSaved(await call(userId,{action:'readLayouts'}))
    report('계정 배치를 확인했어요. 기기 배치는 그대로예요.')
  })
  async function save(part:Part) {
    if (!saved) return
    const version = saved[part]?.version ?? 0
    const destination = version ? '계정의 기존 배치(v'+version+')를 교체할까요?' : '내 계정에 처음 저장할까요?'
    if (!confirm('이 기기의 '+labels[part]+' 배치로 '+destination)) return
    await run(async()=>{
      const value = snapshotLayout(diary.house,part)
      const result = await call(userId,{action:'saveLayout',part,version,value})
      setSaved({...saved,[part]:result})
      report(labels[part]+' 배치를 내 계정에 저장했어요.')
    })
  }
  async function restore(part:Part) {
    if (!saved?.[part]) return
    await run(async()=>{
      const latest:Layouts = await call(userId,{action:'readLayouts'})
      if (latest[part]?.version !== saved[part]?.version) {
        report('계정 배치가 바뀌었어요. 다시 확인한 뒤 선택해 주세요.')
        return
      }
      if (!confirm('계정의 '+labels[part]+' 배치로 이 기기의 기존 배치를 교체할까요?')) return
      if (diary.restoreLayout(part,latest)) report(labels[part]+' 배치를 이 기기에 불러왔어요.')
      else report('기존 배치를 유지했어요. 위의 안내를 확인해 주세요.')
    })
  }
  return <details className="personal-backup" onToggle={e=>{if(e.currentTarget.open) void refresh()}}>
    <summary>내 집 · 마당 배치 관리</summary>
    <p>이 기기와 내 계정 사이에서 선택한 배치만 옮겨요. 공동 공간과 방문 공개에는 반영되지 않아요.</p>
    {saved && (['home','yard'] as const).map(part=><div key={part}>
      <strong>{labels[part]} · {saved[part] ? '계정 v'+saved[part].version : '계정에 저장된 배치 없음'}
        {part==='home' && saved.home ? ' · '+themes[saved.home.value.theme] : ''}</strong>
      <div className="backup-actions">
        <button type="button" disabled={busy || !saved[part]} onClick={()=>void restore(part)}>{labels[part]} 불러오기</button>
        <button type="button" disabled={busy} onClick={()=>void save(part)}>{labels[part]} 계정 저장</button>
      </div>
    </div>)}
    <div className="backup-actions"><button type="button" disabled={busy} onClick={()=>void refresh()}>계정 배치 다시 확인</button></div>
    <p role="status">{busy ? '처리 중…' : status}</p>
  </details>
}
