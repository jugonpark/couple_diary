import { useState, useEffect } from 'react'
import { Cloud, KeyRound, LogOut, Copy, Download, ShieldCheck, Smartphone, ChevronRight } from 'lucide-react'
import {Support} from './Support'
import { viewer, authCall, keepDevice, rememberGuest, loginRequired, inviteRequired } from './account'
import './online.css'

export function LeaveRoom() {
  const [busy, wait] = useState(false)
  const [message, warn] = useState('')
  if (!viewer?.room) return null
  return (
    <details
      className="leave-room"
      onToggle={(e) => {
        if (!e.currentTarget.open) e.currentTarget.querySelector('form')?.reset()
      }}
    >
      <summary>커플 연결 관리</summary>
      <p>
        연결을 해제하면 모든 기기에서 로그아웃되고 이 방에 다시 들어올 수 없어요. 남은 상대는 기존 글과 사진을
        계속 볼 수 있어요. 필요한 사진은 먼저 저장해 주세요.
      </p>
      <p>
        연결 해제는 기록 삭제가 아니에요. 공동 기록은 서버에 남고, 이미 전달되거나 기기에 저장된 사본은 회수할 수 없어요.
        내 달력은 이 기기에 유지돼요. 이 기기에서만 나가려면 로그아웃을 선택하세요.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (
            !viewer?.room ||
            busy ||
            !confirm('이 방에서 영구적으로 나갈까요? 기존 초대 코드도 사용할 수 없어요.')
          )
            return
          const form = e.currentTarget
          wait(true)
          try {
            await authCall('leave', {
              name: viewer.name,
              userId: viewer.id,
              room: viewer.room,
              password: String(new FormData(form).get('password')),
            })
            location.reload()
          } catch (e) {
            warn(e instanceof Error && /[가-힣]/.test(e.message) ? e.message : '연결 상태를 확인해 주세요.')
          } finally {
            form.reset()
            wait(false)
          }
        }}
      >
        <input
          required
          type="password"
          name="password"
          autoComplete="current-password"
          aria-label="현재 비밀번호"
          placeholder="현재 비밀번호"
        />
        <button disabled={busy}>연결 해제</button>
      </form>
      {message && <p role="alert">{message}</p>}
    </details>
  )
}

export function AccountPanel({ legacy, status }: { legacy: string | null; status: string }) {
  const [mode, show] = useState<'login' | 'register' | 'recover' | null>(
    loginRequired && !viewer && !legacy ? 'login' : null,
  )
  const [name, setName] = useState('')
  const [password, setPass] = useState('')
  const [code, setCode] = useState('')
  const [betaKey, setBetaKey] = useState('')
  const [recovery, save] = useState('')
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
  const [copied, copy] = useState(false)
  const [savedFile, setSavedFile] = useState(false)
  useEffect(
    () => () => {
      if (recovery) location.reload()
    },
    [recovery],
  )
  const resume = () => {
    try {
      sessionStorage.setItem('trip-return', 'pair')
    } catch {}
    location.reload()
  }
  async function submit() {
    if (busy) return
    wait(true)
    warn('')
    try {
      const action = viewer ? 'logout' : mode!
      const result = await authCall(
        action,
        viewer ? {} : { name, password, code, ...(action === 'register' ? { betaKey, ...(legacy ? { legacy } : {}) } : {}) },
      )
      setPass('')
      setCode('')
      setBetaKey('')
      if (action === 'login' && result.user) rememberGuest(result.user.id)
      if (action === 'register' && result.user) {
        try {
          keepDevice(result.user.id)
        } catch {
          warn('계정은 생성됐지만 기기 저장소를 확인해 주세요.')
        }
      }
      if (result.recovery) save(result.recovery)
      else resume()
    } catch (e) {
      warn(
        e instanceof Error && /[가-힣]/.test(e.message)
          ? e.message
          : '서버와 연결할 수 없어요. 잠시 뒤 다시 시도해 주세요.',
      )
    } finally {
      wait(false)
    }
  }
  return (
    <div className="account-panel">
      {recovery ? (
        <div className="recovery-card">
          <strong>
            <ShieldCheck size={18} />
            복구 키를 보관해 주세요
          </strong>
          <p>비밀번호를 잊었을 때 필요해요. 이 키는 한 번만 표시되니 개인 비밀번호 관리 앱에 보관하세요.</p>
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(recovery)
                copy(true)
              } catch {
                warn('키를 길게 눌러 복사해 주세요.')
              }
            }}
          >
            <code>{recovery}</code>
            <Copy size={15} />
          </button>
          <button
            type="button"
            onClick={() => {
              try {
                const content = `둘이서 떠나요 복구 키\n계정: ${name || viewer?.name || ''}\n복구 키: ${recovery}\n\n* 이 키는 비밀번호를 잊었을 때 사용합니다. 타인과 공유하지 마세요.\n`
                const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
                const url = URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url
                a.download = `our-little-trip-recovery-${name || 'key'}.txt`
                a.click()
                URL.revokeObjectURL(url)
                setSavedFile(true)
              } catch {
                warn('파일 저장이 지원되지 않아요. 복사 버튼을 이용해 주세요.')
              }
            }}
          >
            <Download size={15} />
            {savedFile ? '복구 키 파일 저장 완료' : '복구 키 .txt 파일로 저장'}
          </button>
          <button className="action" onClick={resume}>
            {copied || savedFile ? '보관 확인 · ' : ''}보관하고 계속하기
          </button>
        </div>
      ) : viewer ? (
        <><div className="online-head">
          <Cloud size={22} />
          <div>
            <strong>{viewer.name}</strong>
            <small aria-live="polite">{status}</small>
          </div>
          <button
            disabled={busy}
            onClick={() => {
              if (confirm('이 기기에서 로그아웃할까요?')) void submit()
            }}
          >
            <LogOut size={15} />
            로그아웃
          </button>
        </div><Support userId={viewer.id}/></>
      ) : (
        <>
          <div className="online-head">
            <Smartphone size={20} />
            <div>
              <strong>{legacy ? '이 방을 계정에 연결하기' : '휴대폰에서도 함께하기'}</strong>
              <small>
                {legacy
                  ? '가입하면 기존 방과 캐릭터를 이어받아요.'
                  : '같은 계정으로 다른 기기에서도 이어가요.'}
              </small>
            </div>
          </div>
          <div className="online-tabs">
            {(['login', 'register'] as const).map((k) => (
              <button
                key={k}
                disabled={busy}
                aria-pressed={mode === k}
                onClick={() => {
                  show(k)
                  setBetaKey('')
                  setPass('')
                  warn('')
                }}
              >
                {k === 'login' ? '로그인' : '회원가입'}
              </button>
            ))}
          </div>
          {mode && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void submit()
              }}
            >
              <label>
                아이디
                <input
                  required
                  minLength={4}
                  maxLength={24}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="영문·숫자·밑줄 4~24자"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              {mode === 'register' && inviteRequired && (
                <label>
                  베타 초대키
                  <input type="password" autoComplete="off" required minLength={16} maxLength={128}
                    placeholder="운영자가 발급한 가입용 키" value={betaKey} onChange={e=>setBetaKey(e.target.value)} />
                </label>
              )}
              {mode === 'recover' && (
                <label>
                  복구 키
                  <input required autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />
                </label>
              )}
              <label>
                {mode === 'recover' ? '새 비밀번호' : '비밀번호'}
                <input
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  placeholder="8자 이상 (흔한 비밀번호 제외)"
                  value={password}
                  onChange={(e) => setPass(e.target.value)}
                />
              </label>
              {mode === 'register' && (
                <p>이 기기의 개인 일기는 기기에 남고, 우리 달력과 함께 찍은 사진만 두 사람에게 보여요.</p>
              )}
              {mode === 'login' && legacy && (
                <p>기존 방은 이 기기에 남아요. 이 방을 새 계정으로 옮기려면 회원가입을 선택하세요.</p>
              )}
              <button className="action" disabled={busy}>
                {busy
                  ? '확인 중…'
                  : mode === 'register'
                    ? '계정 만들기'
                    : mode === 'recover'
                      ? '비밀번호 재설정'
                      : '로그인하고 이어가기'}
                <ChevronRight size={16} />
              </button>
              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() => {
                    setPass('')
                    show('recover')
                    warn('')
                  }}
                >
                  <KeyRound size={14} />
                  복구 키로 비밀번호 찾기
                </button>
              )}
            </form>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
