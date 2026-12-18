import { useMemo, useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { applyBackup, maxBytes, parseBackup, preview, snapshot, type Backup } from './personalBackup.ts'
import type { Game } from './game'
import './personalBackup.css'

function summary(data: Backup) {
  const days = [...data.entries, ...data.photos].map((e) => e.day).sort()
  const bytes = new Blob([JSON.stringify(data)]).size
  return {
    bytes,
    label: days.length
      ? days.length + '건 · ' + (bytes / 1024).toFixed(1) + ' KB · ' + days[0] + ' ~ ' + days.at(-1)
      : '저장된 개인 기록이 없어요.',
  }
}
export function PersonalBackup({ refresh }: { refresh: (photos: Game['photos']) => void }) {
  const [base, setBase] = useState<Backup>()
  const [incoming, setIncoming] = useState<Backup>()
  const [copy, setCopy] = useState(false)
  const [status, say] = useState('')
  const [busy, wait] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const info = useMemo(() => base && summary(base), [base])
  const diff = useMemo(() => base && incoming && preview(base, incoming), [base, incoming])
  const incomingInfo = useMemo(() => incoming && summary(incoming), [incoming])
  function reset() {
    setIncoming(undefined)
    setCopy(false)
    say('')
    try {
      setBase(snapshot(localStorage))
    } catch {
      setBase(undefined)
      say('기기의 저장 공간과 기존 기록을 확인해 주세요.')
    }
  }
  function download() {
    try {
      const current = snapshot(localStorage)
      if (JSON.stringify(current) !== JSON.stringify(base)) {
        reset()
        say('기록이 바뀌었어요. 개수를 확인하고 다시 저장해 주세요.')
        return
      }
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob([JSON.stringify(current)], { type: 'application/json' }))
      link.download = 'my-diary-' + new Date().toISOString().slice(0, 10) + '.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
      say('백업 파일을 다운로드했어요. 기기의 다운로드 폴더를 확인해 주세요.')
    } catch {
      say('기록을 읽지 못했어요. 저장 공간을 확인해 주세요.')
    }
  }
  async function select(file: File) {
    wait(true)
    setIncoming(undefined)
    setCopy(false)
    say('파일을 확인하고 있어요.')
    try {
      if (file.size > maxBytes) {
        say('8 MB 이하의 개인 백업 파일을 선택해 주세요.')
        return
      }
      const data = parseBackup(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()))
      for (const { image } of [...data.entries, ...data.photos])
        if (image) {
          const img = new Image()
          img.src = image
          await img.decode()
        }
      setBase(snapshot(localStorage))
      setIncoming(data)
      say('')
    } catch {
      say('파일 형식이나 사진을 확인해 주세요. 기존 기록은 그대로예요.')
    } finally {
      wait(false)
    }
  }
  function restore() {
    if (!base || !incoming) return
    try {
      const { game, count } = applyBackup(localStorage, incoming, base, copy)
      refresh(game.photos)
      reset()
      say(count + '건을 추가했어요. 기존 기록은 그대로예요.')
    } catch (error) {
      reset()
      say(
        error instanceof Error && error.message.startsWith('저장한')
          ? error.message
          : '복원하지 못했어요. 저장 공간을 확보하고 다시 시도해 주세요.',
      )
    }
  }
  return (
    <details
      className="personal-backup"
      onToggle={(e) => {
        if (e.currentTarget.open) reset()
      }}
    >
      <summary>기록 관리 · 개인 백업</summary>
      <p>
        이 기기의 내 달력과 개인 사진첩만 담아요. 사진에 붙은 할 일도 포함돼요. 공동 기록과 임시 초안은
        제외돼요.
      </p>
      <p>암호화되지 않은 파일이에요. 나만 볼 수 있는 곳에 보관하세요.</p>
      {info && <strong>{info.label}</strong>}
      {info && info.bytes > maxBytes && <p>8 MB를 넘어서 한 파일로 저장할 수 없어요.</p>}
      <div className="backup-actions">
        <button
          type="button"
          onClick={download}
          disabled={
            busy || !info || info.bytes > maxBytes || !base || (!base.entries.length && !base.photos.length)
          }
        >
          <Download size={16} />
          파일 저장
        </button>
        <button type="button" disabled={busy || !base} onClick={() => input.current?.click()}>
          <Upload size={16} />
          가져오기
        </button>
      </div>
      <input
        hidden
        ref={input}
        type="file"
        accept=".json,application/json"
        aria-label="개인 백업 파일"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) void select(file)
        }}
      />
      {diff && incoming && (
        <section>
          <strong>가져올 파일 · {incomingInfo?.label}</strong>
          <p>
            추가 {diff.added}건 · 중복 {diff.duplicates}건 · 충돌 {diff.conflicts}건
          </p>
          <p>중복은 건너뛰고 기존 기록은 유지해요. 다른 탭의 앱은 먼저 닫아 주세요.</p>
          {!!diff.conflicts && (
            <label>
              <input type="checkbox" checked={copy} onChange={(e) => setCopy(e.target.checked)} />
              내용이 다른 기록은 사본으로 추가
            </label>
          )}
          <div className="backup-actions">
            <button type="button" onClick={reset}>
              취소
            </button>
            <button type="button" disabled={!diff.added && !(copy && diff.conflicts)} onClick={restore}>
              복원 확인
            </button>
          </div>
        </section>
      )}
      <div role="status">{status}</div>
    </details>
  )
}
