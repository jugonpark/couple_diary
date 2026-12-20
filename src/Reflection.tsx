import { useState } from 'react'
import { MessageCircleHeart } from 'lucide-react'
import { hearts, stickers, replyLimit, type HeartMood } from './reflections'
import type { Pair, Entry, RequestData } from './pair'
import './reflection.css'
import { MoodFace } from './journal/Notebook'

export function MoodPicker({
  value,
  choose,
}: {
  value: HeartMood | null
  choose: (v: HeartMood | null) => void
}) {
  return (
    <fieldset className="mood-picker">
      <legend>오늘의 마음</legend>
      <div>
        {(Object.keys(hearts) as HeartMood[]).map((m) => (
          <button key={m} aria-pressed={value === m} onClick={() => choose(value === m ? null : m)}>
            <MoodFace mood={m} />
            {m}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

export function PartnerReply({
  entry,
  pair,
  command,
}: {
  entry: Entry
  pair: Pair
  command: (input: RequestData) => Promise<boolean>
}) {
  const [draft, set] = useState<string | null>(null)
  const [busy, wait] = useState(false)
  const mine = entry.author !== pair.role
  async function send(reply: string) {
    if (busy) return
    wait(true)
    if (await command({ action: 'reply', id: entry.id, reply: reply.trim() })) set(null)
    wait(false)
  }
  return (
    <div className="partner-note">
      {entry.reply && (
        <div>
          <strong>
            <MessageCircleHeart size={15} />
            {pair.profiles[1 - entry.author].nickname}의 답장
          </strong>
          <p>{entry.reply}</p>
        </div>
      )}
      {mine &&
        (draft === null ? (
          <button onClick={() => set(entry.reply ?? '')}>{entry.reply ? '답장 수정' : '답장 쓰기'}</button>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (draft.trim()) void send(draft)
            }}
          >
            <input
              aria-label="한 줄 답장"
              autoFocus
              maxLength={replyLimit}
              placeholder="마음을 한 줄로 전해요"
              value={draft}
              disabled={busy}
              onChange={(e) => set(e.target.value)}
            />
            <div>
              {stickers.map((icon) => (
                <button
                  disabled={busy || draft.length + icon.length > replyLimit}
                  key={icon}
                  type="button"
                  aria-label={icon + ' 추가'}
                  onClick={() => set(draft + icon)}
                >
                  {icon}
                </button>
              ))}
            </div>
            <div>
              {entry.reply && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (confirm('답장을 삭제할까요?')) void send('')
                  }}
                >
                  답장 삭제
                </button>
              )}
              <button type="button" disabled={busy} onClick={() => set(null)}>
                취소
              </button>
              <button type="submit" disabled={busy || !draft.trim()}>
                답장 보내기
              </button>
            </div>
          </form>
        ))}
    </div>
  )
}
