import { useState } from 'react'
import { authCall } from './account'

export function Support({ userId }: { userId: string }) {
  const [rows, set] = useState<{ message: string; created: number; reply: string | null }[]>()
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
  const [text, edit] = useState('')
  async function load(message?: string) {
    wait(true)
    warn('')
    try {
      const data = await authCall('support', message ? { userId, message } : { userId })
      set(data.tickets)
      if (message) edit('')
    } catch (e) {
      warn(e instanceof Error ? e.message : '문의를 불러올 수 없어요.')
    } finally {
      wait(false)
    }
  }
  return (
    <details
      className="tickets-user"
      onToggle={(e) => {
        if (e.currentTarget.open) void load()
      }}
    >
      <summary>고객 문의 및 답변</summary>
      <p>운영자와 내 계정에서 최근 문의를 확인해요. 비밀번호, 복구 키, 개인 정보는 적지 마세요.</p>
      {error && <p role="alert">{error}</p>}
      <button type="button" disabled={busy} onClick={() => void load()}>
        {busy ? '처리 중…' : '답변 새로고침'}
      </button>
      {rows && (!rows.length || rows[0].reply) && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void load(text.trim())
          }}
        >
          <textarea
            aria-label="문의 내용"
            placeholder="문의 내용 (최대 300자)"
            maxLength={300}
            value={text}
            onChange={(e) => edit(e.target.value)}
          />
          <button disabled={busy || !text.trim()}>문의 보내기</button>
        </form>
      )}
      <div aria-live="polite">
        {rows?.map((t) => (
          <div key={t.created}>
            <p>{t.message}</p>
            <strong>{t.reply ? '답변 · ' + t.reply : '답변 대기 중'}</strong>
          </div>
        ))}
      </div>
    </details>
  )
}
