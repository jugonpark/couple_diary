import { useEffect, useRef, useState } from 'react'
import type { RequestData } from './pair'
import { viewer } from './account'

export class SaveRejected extends Error {}
export class SessionChanged extends Error {}

function supported(data: RequestData) {
  return (
    ['createPrivate','updatePrivate','deletePrivate'].includes(data.action) ||
    data.action === 'write' ||
    data.action === 'copyEntry' ||
    (data.action === 'space' && data.space?.kind === 'mail')
  )
}

function scope() {
  return viewer?.room ? 'pending-save:' + viewer.id + ':' + viewer.room : null
}

function readPending(key: string | null, personal: boolean) {
  try {
    const data = key && JSON.parse(sessionStorage.getItem(key) || 'null')
    if (data && supported(data) && data.action.endsWith('Private') === personal &&
        typeof data.requestId === 'string') return data as RequestData
  } catch {}
  return null
}

function persist(key: string | null, data: RequestData | null) {
  if (!key) return false
  try {
    if (data) sessionStorage.setItem(key, JSON.stringify(data))
    else sessionStorage.removeItem(key)
    return true
  } catch {
    return false
  }
}

type Choice = { request: RequestData; persisted: boolean; decide: (retry: boolean) => void }

export function useReliableSave(personal = false) {
  const currentKey = () => personal ? (viewer ? 'pending-private:' + viewer.id : null) : scope()
  const busy = useRef(false)
  const [restored, restore] = useState(() => readPending(currentKey(), personal))
  const [choice, show] = useState<Choice | null>(null)
  const [checking, check] = useState(false)

  async function send<T>(input: RequestData, submit: (request: RequestData) => Promise<T>) {
    if (!supported(input)) return submit(input)
    if (busy.current || (restored && restored !== input)) throw Error('앞선 저장 결과를 먼저 확인해 주세요.')
    const key = currentKey()
    const request = { ...input, requestId: input.requestId ?? crypto.randomUUID() }
    busy.current = true
    const persisted = persist(key, request)
    restore(null)
    try {
      for (let attempt = 0; ; attempt++) {
        try {
          const result = await submit(request)
          persist(key, null)
          return result
        } catch (error) {
          // Keep the scoped request until the original account and room return.
          if (error instanceof SessionChanged) throw error
          if (error instanceof SaveRejected) {
            persist(key, null)
            throw error
          }
          if (attempt === 0) {
            check(true)
            await new Promise((resolve) => window.setTimeout(resolve, 500))
          } else {
            check(false)
            const retry = await new Promise<boolean>((decide) => show({ request, persisted, decide }))
            show(null)
            if (!retry) {
              persist(key, null)
              throw Error('전송 확인을 중단했어요. 다시 보내기 전에 저장 여부를 확인해 주세요.')
            }
            check(true)
          }
          if (key !== currentKey()) throw Error('연결된 계정이나 방이 바뀌었어요.')
        }
      }
    } finally {
      busy.current = false
      check(false)
    }
  }

  function recovery(command: (input: RequestData) => Promise<boolean>) {
    const pending =
      choice ??
      (restored && {
        request: restored,
        persisted: true,
        decide: (retry: boolean) => {
          if (retry) void command(restored)
          else {
            persist(currentKey(), null)
            restore(null)
          }
        },
      })
    if (pending) return <ConfirmSave {...pending} />
    if (checking)
      return (
        <p role="status" className="save-check">
          전송 결과를 확인하고 있어요…
        </p>
      )
    return null
  }
  return { send, recovery }
}

function ConfirmSave({ request, persisted, decide }: Choice) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="save-recovery"
      aria-labelledby="save-title"
      onCancel={(e) => e.preventDefault()}
    >
      <h2 id="save-title">
        {request.action === 'space' ? '편지' : request.entry?.kind} 전송 결과를 확인하지 못했어요
      </h2>
      <p>같은 요청으로 다시 확인해요. 아직 전송되지 않았다면 지금 보냅니다.</p>
      <p>
        {persisted
          ? '이 탭에서 새로고침해도 이어서 확인할 수 있어요.'
          : '이 화면을 닫으면 보낸 내용을 복구하지 못할 수 있어요.'}
      </p>
      <button className="action" onClick={() => decide(true)}>
        다시 확인하기
      </button>
      <button
        onClick={() => {
          if (window.confirm('이미 저장됐을 수 있어요. 재시도용 사본을 지우고 확인을 중단할까요?'))
            decide(false)
        }}
      >
        확인 중단
      </button>
    </dialog>
  )
}
