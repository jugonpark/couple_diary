import { useRef, useEffect, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ChartColumn,
  MessagesSquare,
  Compass,
  LayoutDashboard,
  Users,
  HeartHandshake,
  Database,
  ScrollText,
  RefreshCw,
  LogOut,
  ShieldCheck,
  ArrowRight,
  BookOpen,
  Image,
  Server,
  Archive,
  ChevronRight,
  Clock3,
  MountainSnow,
  SlidersHorizontal,
} from 'lucide-react'
import 'pretendard/dist/web/variable/pretendardvariable.css'
import './style.css'
import type { snapshot, Page, Target } from '../status'
import { ContentEditor } from './ContentEditor'
import type { editor } from '../../server/contentStore'
import type { Role } from '../access'

import type { AuditDetail } from '../../server/operationLog'
type Event = AuditDetail & { at: number; actor: string; event: string; status: number; target: string }
import { Health, Metrics, Support } from './Operations'
export type View = Awaited<ReturnType<typeof snapshot>> & {
  page: Page
  target: Target
  index: number
  role: Role
  until: number
  pageSize: number
  audit: Event[]
  catalog?: ReturnType<typeof editor>
}
const menu = {
  summary: ['운영 현황', LayoutDashboard],
  people: ['회원', Users],
  couples: ['커플 연결', HeartHandshake],
  storage: ['사진과 백업', Database],
  content: ['콘텐츠 관리', SlidersHorizontal],
  metrics: ['활동과 비용', ChartColumn],
  support: ['고객 문의', MessagesSquare],
  events: ['오류와 작업 이력', ScrollText],
} as const
const labels: Record<string, string> = {
  incident: '장애 발생',
  recovery: '복구',
  monitor: '자동 점검',
  reply: '문의 답변',
  publish: '콘텐츠 적용',
  restore: '콘텐츠 복원',
  local: '기존 앱',
  dev: '개발 앱',
  issue: '코드 발급',
  login: '로그인',
  logout: '로그아웃',
  app: '앱 응답',
  db: 'DB 조회',
  photos: '사진 용량',
  backups: '백업 조회',
  apiError: 'API 오류',
  ...Object.fromEntries(Object.entries(menu).map(([k, [v]]) => [k, v])),
}
const time = (date: number | undefined) =>
  date ? new Date(date).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'medium' }) : '기록 없음'
function size(n: number) {
  const unit = n >= 1073741824 ? 3 : n >= 1048576 ? 2 : n >= 1024 ? 1 : 0
  return Number((n / 1024 ** unit).toFixed(2)) + ' ' + ['B', 'KiB', 'MiB', 'GiB'][unit]
}
export async function api(path: string, body: unknown) {
  const response = await fetch('/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25000),
  })
  if (!response.ok) throw response.status
  return response.json()
}
function Brand() {
  return (
    <div className="brand">
      <Compass size={32} />
      <div>
        둘이서 떠나요<small>운영 관리</small>
      </div>
    </div>
  )
}
function History({ items, errors = false }: { items: Event[]; errors?: boolean }) {
  return (
    <section>
      <h2>{errors ? '앱 요청 오류' : '관리자 작업 기록'}</h2>
      <p>
        {errors ? '선택한 앱의 HTTP 4xx·5xx 응답' : '두 환경의 발급·접속·조회 이력과 점검 실패'} · 최근 100건
      </p>
      {!items.length ? (
        <p className="empty">기록이 없습니다.</p>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>시각</th>
                <th>작업</th>
                <th>대상</th>
                <th>처리 주체</th>
                <th>결과</th>
              </tr>
            </thead>
            <tbody>
              {items.map((e, i) => (
                <tr key={i}>
                  <td>{time(e.at)}</td>
                  <td>
                    {labels[e.event] ?? e.event}
                    {e.reason && <small className="audit-detail">{e.reason}</small>}
                    {e.operation && (
                      <details className="audit-detail">
                        <summary>작업 {e.operation.slice(0, 8)}</summary>
                        {e.operation}
                        {e.ticket && <div>문의 {e.ticket.slice(0, 8)}</div>}
                        {e.version !== undefined && (
                          <div>
                            버전 {e.version} {e.restored !== undefined && ' · 복원 원본 ' + e.restored}
                          </div>
                        )}
                        {e.keys?.map((key) => (
                          <div key={key}>{e.prices?.find((price) => price.startsWith(key + ' ')) ?? key}</div>
                        ))}
                      </details>
                    )}
                  </td>
                  <td>{labels[e.target] ?? e.target}</td>
                  <td>{e.actor}</td>
                  <td className={e.status >= 400 ? 'danger' : ''}>{e.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
export type Editing = {
  dirty: (value: boolean) => void
  saving: (value: boolean) => void
  saved: (result: { target: Target; version?: number; auditPending: boolean }) => void
  drafts: Record<string, string>
  draft: (key: string, value: string) => void
}
function Report({ v, go, editing }: { v: View; editing: Editing; go: (page: Page, index?: number) => void }) {
  const { db, app, photos, backups, page, index, pageSize } = v
  const s = db?.stats
  const used = photos && s?.inline !== undefined ? photos.used + s.inline : null
  const latest = backups?.[0]
  const total = !s ? 0 : page === 'people' ? s.members : s.couples + s.waiting
  const issue = app === null || !db || !photos || !backups || latest?.ok === false
  if (page === 'metrics') return <Metrics key={v.target} v={v} />
  if (page === 'support')
    return <Support editing={editing} key={v.target + '-' + v.at} v={v} go={go} api={api} />
  if (page === 'content' && v.catalog)
    return <ContentEditor key={v.target + '-' + v.at} target={v.target} data={v.catalog} editing={editing} />
  if (page === 'events')
    return (
      <>
        <History items={v.errors} errors />
        <History items={v.audit} />
      </>
    )
  if (page === 'people' || page === 'couples')
    return (
      <section>
        <h2>
          {menu[page][0]} 현황 {db && <em>{total}건</em>}
        </h2>
        <p>
          {page === 'people'
            ? '회원 ID는 가명으로 표시합니다. 마지막 로그인은 현재 접속 여부와 다릅니다.'
            : '두 번째 참여자가 있는 방을 연결된 커플로 집계합니다. 방 ID는 가명으로 표시합니다.'}
        </p>
        {!db ? (
          <p className="danger">DB를 조회할 수 없습니다.</p>
        ) : !db.rows.length ? (
          <p className="empty">표시할 기록이 없습니다.</p>
        ) : (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>가명 ID</th>
                  <th>연결 상태</th>
                  {page === 'people' ? (
                    <>
                      <th>가입</th>
                      <th>마지막 로그인</th>
                    </>
                  ) : (
                    <th>기록 버전</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {db.rows.map((row) => (
                  <tr key={row.code}>
                    <td>{row.code}</td>
                    <td>{row.state}</td>
                    {page === 'people' ? (
                      <>
                        <td>{time(row.created)}</td>
                        <td>{time(row.login)}</td>
                      </>
                    ) : (
                      <td>{row.revision}</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <footer>
          <button disabled={!index} onClick={() => go(page, index - 1)}>
            이전
          </button>
          {index + 1} / {Math.max(1, Math.ceil(total / pageSize))}
          <button disabled={(index + 1) * pageSize >= total} onClick={() => go(page, index + 1)}>
            다음
          </button>
        </footer>
      </section>
    )
  return (
    <>
      {page === 'summary' && (
        <>
          <div className="metrics">
            {(
              [
                ['전체 회원', s?.members, Users],
                ['연결된 커플', s?.couples, HeartHandshake],
                ['저장된 기록', s?.entries, BookOpen],
                ['사진 기록', s?.photos, Image],
              ] as const
            ).map(([name, value, Icon]) => (
              <section key={name}>
                <div>
                  <Icon size={19} />
                  {name}
                </div>
                <strong>{value?.toLocaleString() ?? '—'}</strong>
              </section>
            ))}
          </div>
          <section>
            <h2>
              <Server />
              서비스 상태 <em className={issue ? 'danger' : ''}>{issue ? '점검 필요' : '응답 정상'}</em>
            </h2>
            <dl>
              <dt>앱 계정 API</dt>
              <dd>{app === null ? '응답 실패' : app + ' ms'}</dd>
              <dt>PostgreSQL 연결 및 조회</dt>
              <dd>{db ? db.ms + ' ms' : '조회 실패'}</dd>
              <dt>데이터베이스 크기</dt>
              <dd>{s ? size(s.bytes) : '확인 불가'}</dd>
              <dt>초대 대기 중인 방</dt>
              <dd>{s ? s.waiting + '개' : '확인 불가'}</dd>
            </dl>
          </section>
        </>
      )}
      <div className="split">
        <section>
          <h2>
            <Image />
            사진 저장소
          </h2>
          {photos && used !== null ? (
            <>
              <strong>
                {size(used)} <small>/ {size(photos.budget)}</small>
              </strong>
              <progress
                aria-label="사진 사용량"
                max={photos.budget || 1}
                value={Math.min(used, photos.budget || 1)}
              />
              <p className={used >= photos.budget * 0.85 ? 'danger' : ''}>
                {photos.budget ? ((used / photos.budget) * 100).toFixed(1) + '% 사용' : '사진 저장 중지'} ·
                디스크 여유 {size(photos.free)}
              </p>
              <p>관리 서버에 설정된 한도 기준 · 파일 {photos.files}개</p>
            </>
          ) : (
            <p className="danger">저장 용량을 확인할 수 없습니다.</p>
          )}
        </section>
        <section>
          <h2>
            <Archive />
            최근 백업
          </h2>
          <b>
            {!backups
              ? '조회 실패'
              : !latest
                ? '백업 없음'
                : latest.ok
                  ? time(latest.at)
                  : '덤프 파일 점검 필요'}
          </b>
          <p>PostgreSQL 덤프 파일의 존재와 크기를 확인합니다. 복원 검증은 별도입니다.</p>
          {page === 'summary' && (
            <button className="link" onClick={() => go('storage')}>
              백업 내역 보기 <ChevronRight size={16} />
            </button>
          )}
        </section>
      </div>
      {page === 'storage' && (
        <section>
          <h2>최근 백업 폴더</h2>
          {!backups || !backups.length ? (
            <p>{backups ? '백업 폴더가 없습니다.' : '조회 실패'}</p>
          ) : (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>수정 시각</th>
                    <th>덤프 크기</th>
                    <th>파일 상태</th>
                  </tr>
                </thead>
                <tbody>
                  {backups.map((b, i) => (
                    <tr key={i}>
                      <td>{time(b.at)}</td>
                      <td>{size(b.bytes)}</td>
                      <td>{b.ok ? '파일 있음' : '누락 또는 비어 있음'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </>
  )
}
function App() {
  const [view, set] = useState<View | null>(null)
  const [loading, wait] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [notice, notify] = useState('')
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const busy = loading || saving
  const seq = useRef(0)
  const unsaved = dirty || Object.keys(drafts).length > 0
  useEffect(() => {
    if (!unsaved && !saving) return
    function guard(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [unsaved, saving])
  function clearSession() {
    seq.current++
    set(null)
    setDirty(false)
    setDrafts({})
    setSaving(false)
    notify('')
    wait(false)
  }
  const [error, warn] = useState('')
  const [code, type] = useState('')
  async function run(
    action: 'view' | 'login' | 'logout',
    page: Page = 'summary',
    target: Target = 'dev',
    index = 0,
    committed = false,
  ) {
    if (!committed) {
      if (saving) return
      if ((dirty || (action === 'logout' && unsaved)) && !confirm('작성 중인 내용을 버리고 이동할까요?'))
        return
      notify('')
    }
    const request = ++seq.current
    wait(true)
    warn('')
    try {
      if (action === 'logout') {
        await api('logout', {})
        clearSession()
        return
      }
      if (action === 'login') {
        await api('login', { code: code.trim() })
        type('')
      }
      const next = await api('view', { page, target, index })
      if (request !== seq.current) return
      setDirty(false)
      set(next)
    } catch (status) {
      if (request !== seq.current) return
      if (status === 401) {
        clearSession()
        if (action === 'login') warn('유효하지 않거나 만료된 코드입니다.')
      } else
        warn(
          status === 429
            ? '시도가 많습니다. 1분 뒤 다시 시도하세요.'
            : committed
              ? '저장은 완료됐지만 화면을 갱신하지 못했습니다. 새로고침하세요.'
              : '요청에 실패했습니다. 연결과 권한을 확인하세요.',
        )
    } finally {
      if (request === seq.current) wait(false)
    }
  }
  useEffect(() => {
    void run('view')
  }, [])
  useEffect(() => {
    if (!view) return
    const expire = () => {
      clearSession()
      warn('세션이 만료됐습니다. 다시 로그인하세요.')
    }
    const timer = setTimeout(expire, Math.max(0, view.until - Date.now()))
    return () => clearTimeout(timer)
  }, [view])
  const alert = error && (
    <p role="alert" className="danger">
      {error}
    </p>
  )
  if (!view)
    return (
      <main className="login">
        <section>
          <Brand />
          <MountainSnow className="mountain" size={72} strokeWidth={1.3} />
          <h1>관리자 로그인</h1>
          <p>이 PC의 프로젝트 터미널에서 아래 명령을 실행하세요.</p>
          <code>npm.cmd run admin:login</code>
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault()
              void run('login')
            }}
          >
            <label>
              일회용 코드
              <input
                type="password"
                autoComplete="off"
                required
                value={code}
                onChange={(e) => type(e.target.value)}
                placeholder="발급 후 5분 이내에 입력"
              />
            </label>
            {alert}
            <button className="primary" disabled={busy}>
              {busy ? '확인 중…' : '로그인'}
              <ArrowRight size={18} />
            </button>
          </form>
        </section>
      </main>
    )
  const generation = seq.current
  const editing: Editing = {
    dirty: setDirty,
    saving: setSaving,
    drafts,
    draft(key, value) {
      setDrafts((old) => {
        const next = { ...old }
        if (value) next[key] = value
        else delete next[key]
        return next
      })
    },
    saved(result) {
      if (generation !== seq.current) return
      const env = result.target === 'dev' ? '개발 앱' : '기존 앱'
      notify(
        env +
          (result.version === undefined ? ' 답변 등록 완료' : ' 콘텐츠 적용 완료 · 버전 ' + result.version) +
          (result.auditPending ? ' · 작업 이력 기록 대기 중 (자동 재시도)' : ''),
      )
      void run('view', view.page, view.target, view.index, true)
    },
  }
  const go = (page: Page, index = 0) => void run('view', page, view.target, index)
  return (
    <div className="shell">
      <aside>
        <Brand />
        <nav>
          {(Object.keys(menu) as Page[]).map((k) => {
            if (view.role !== 'admin' && k !== 'summary' && k !== 'storage') return null
            const [title, Icon] = menu[k]
            return (
              <button
                key={k}
                aria-current={k === view.page ? 'page' : undefined}
                disabled={busy}
                onClick={() => go(k)}
              >
                <Icon size={19} />
                {title}
              </button>
            )
          })}
        </nav>
        <div className="access">
          <ShieldCheck size={18} />
          {view.role === 'admin' ? '관리자' : '조회 전용'} · 로컬
        </div>
        <button className="exit" disabled={busy} onClick={() => run('logout')}>
          <LogOut size={18} />
          로그아웃
        </button>
      </aside>
      <main className="content" aria-busy={busy}>
        <header>
          <div>
            <h1>{menu[view.page][0]}</h1>
            <p>
              <Clock3 size={15} /> {time(view.at)} 기준
            </p>
          </div>
          <div className="tools">
            <select
              aria-label="조회 환경"
              disabled={busy}
              value={view.target}
              onChange={(e) => run('view', view.page, e.target.value as Target)}
            >
              <option value="dev">개발 앱 · 5175</option>
              <option value="local">기존 앱 · 5174</option>
            </select>
            <button onClick={() => go(view.page, view.index)} disabled={busy}>
              <RefreshCw size={17} />
              {busy ? '조회 중' : '새로고침'}
            </button>
          </div>
        </header>
        {alert}
        <Health key={view.target} target={view.target} api={api} />
        {notice && <p role="status">{notice}</p>}
        <div inert={busy} className="report-body">
          <Report v={view} go={go} editing={editing} />
        </div>
      </main>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
