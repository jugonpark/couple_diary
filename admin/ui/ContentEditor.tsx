import type { Editing } from './main'
import { useState, useEffect } from 'react'
import { ArrowLeft, ArrowRight, History, Eye, Search } from 'lucide-react'
import type { editor, Revision } from '../../server/contentStore'
import type { Settings } from '../../src/content'
import type { Target } from '../status'
import './content.css'

export function ContentEditor({
  target,
  data,
  editing,
}: {
  target: Target
  data: ReturnType<typeof editor>
  editing: Editing
}) {
  const { fields, history } = data
  const live = history[0]
  const [draft, setDraft] = useState<Settings>(live.values)
  const [group, select] = useState(fields[0].group)
  const [query, search] = useState('')
  const [chosen, pick] = useState('')
  const [mode, show] = useState<'edit' | 'preview' | 'history'>('edit')
  const [restore, setRestore] = useState<number>()
  const [busy, wait] = useState(false)
  const [error, report] = useState('')
  const [confirm, sign] = useState('')
  const groups = [...new Set(fields.map((f) => f.group))]
  const matches = fields.filter(
    (f) =>
      f.group === group &&
      [f.key, f.title, f.label, String(live.values[f.key] ?? f.value)].some((text) =>
        text.toLowerCase().includes(query.trim().toLowerCase()),
      ),
  )
  const names = [...new Set(matches.map((f) => f.title))]
  const title = names.includes(chosen) ? chosen : names[0]
  const active = fields.filter((f) => f.group === group && title === f.title)
  const preview = history.find((v) => v.version === restore)?.values ?? draft
  const dirty = fields.some((f) => (draft[f.key] ?? f.value) !== (live.values[f.key] ?? f.value))
  useEffect(() => editing.dirty(dirty), [dirty, editing.dirty])
  const changes = fields.filter((f) => (preview[f.key] ?? f.value) !== (live.values[f.key] ?? f.value))
  const phrase = target === 'dev' ? '개발 앱 적용' : '기존 앱 적용'
  function review(prior?: Revision) {
    setRestore(prior?.version)
    report('')
    sign('')
    show('preview')
  }
  async function save() {
    if (
      restore !== undefined &&
      dirty &&
      !window.confirm('복원하면 작성 중인 변경이 사라집니다. 복원할까요?')
    )
      return
    wait(true)
    editing.saving(true)
    report('')
    try {
      const res = await fetch('/api/publish', {
        method: 'POST',
        signal: AbortSignal.timeout(25000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target,
          version: live.version,
          confirm,
          restore,
          values: restore === undefined ? draft : undefined,
        }),
      })
      if (!res.ok) {
        report(
          res.status === 413
            ? '변경 내용이 너무 큽니다. 적용할 항목을 줄여 주세요.'
            : ((await res.json()).message ?? '세션과 권한을 확인한 뒤 다시 로그인해 주세요.'),
        )
        return
      }
      editing.saved(await res.json())
    } catch {
      report('응답을 받지 못했습니다. 새로고침 후 적용 이력을 확인하세요.')
    } finally {
      wait(false)
      editing.saving(false)
    }
  }
  function reset() {
    setDraft(live.values)
    setRestore(undefined)
    report('')
    show('edit')
  }
  return (
    <section className="cms">
      <div className="cms-head">
        <h2>
          {target === 'dev' ? '개발 앱' : '기존 앱'} · 버전 {live.version}
        </h2>
        {mode === 'edit' ? (
          <button onClick={() => show('history')}>
            <History size={17} />
            변경 이력
          </button>
        ) : (
          <button
            disabled={busy}
            onClick={() => {
              setRestore(undefined)
              show('edit')
            }}
          >
            <ArrowLeft size={16} />
            편집으로
          </button>
        )}
      </div>
      {mode === 'edit' && (
        <>
          <p>
            적용된 설정은 앱을 새로 열 때 반영합니다. 저장 전 이동하면 변경을 버릴지 확인합니다. 세션 만료 시
            초안은 삭제됩니다.
          </p>
          <div className="categories">
            {groups.map((g) => (
              <button
                key={g}
                aria-pressed={group === g}
                onClick={() => {
                  select(g)
                  search('')
                  pick('')
                }}
              >
                {g}
              </button>
            ))}
          </div>
          <div className="editor">
            <div className="choices">
              <label>
                <Search size={16} /> 항목 찾기
                <input
                  type="search"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                  placeholder="이름 또는 ID 검색"
                />
              </label>
              <div className="pick">
                {names.map((n) => (
                  <button key={n} aria-pressed={title === n} onClick={() => pick(n)}>
                    {n}
                  </button>
                ))}
                {!names.length && <p>일치하는 항목이 없습니다.</p>}
              </div>
            </div>
            {active.length > 0 && (
              <div className="form">
                <h3>{title}</h3>
                {group === '이벤트' && (
                  <p>
                    서울 날짜 기준으로 시작일과 종료일을 포함합니다. 두 날짜를 모두 지우면 기본 보상으로
                    돌아갑니다. 이미 수령한 보상은 다시 지급하지 않습니다.
                  </p>
                )}
                {active.map((f) => (
                  <label key={f.key}>
                    {f.label}
                    <input
                      type={f.date ? 'date' : f.min ? 'number' : 'text'}
                      min={f.min}
                      max={f.min ? f.max : undefined}
                      maxLength={f.max}
                      value={draft[f.key] ?? f.value}
                      onChange={(e) =>
                        setDraft({ ...draft, [f.key]: f.min ? Number(e.target.value) : e.target.value })
                      }
                    />
                    <small>
                      기본값 {f.value || '미설정'} {f.min ? ' · ' + f.min + '~' + f.max : ''}
                    </small>
                  </label>
                ))}
                <button
                  onClick={() => {
                    const next = { ...draft }
                    for (const f of active) delete next[f.key]
                    setDraft(next)
                  }}
                >
                  이 항목 기본값 사용
                </button>
              </div>
            )}
          </div>
          <div className="cms-actions">
            <button disabled={!changes.length} onClick={reset}>
              변경 취소
            </button>
            <button className="apply" disabled={!changes.length} onClick={() => review()}>
              <Eye size={18} />
              미리보기 · {changes.length}건
            </button>
          </div>
        </>
      )}
      {mode === 'history' && (
        <>
          <p>
            최근 20개 버전입니다. 복원은 현재 설정을 새 버전으로 교체합니다. 지급한 보상과 구매 내역은
            유지됩니다.
          </p>
          {history.map((v) => (
            <div className="revision" key={v.version}>
              <div>
                <b>
                  버전 {v.version} {v.restored !== undefined ? ' · 버전 ' + v.restored + ' 복원' : ''}
                </b>
                <p>
                  {v.at ? new Date(v.at).toLocaleString('ko-KR') : ''} {v.actor}
                </p>
              </div>
              {v === live ? (
                <em>현재 적용</em>
              ) : (
                <button onClick={() => review(v)}>버전 {v.version} 복원 미리보기</button>
              )}
            </div>
          ))}
        </>
      )}
      {mode === 'preview' && (
        <>
          <h3>
            {restore !== undefined ? '버전 ' + restore + ' 복원' : '변경 미리보기'} · {changes.length}건
          </h3>
          {changes.map((f) => (
            <div className="change" key={f.key}>
              <small>
                {f.group} / {f.title} / {f.label}
              </small>
              <div>
                <span>{(live.values[f.key] ?? f.value) || '미설정'}</span>
                <ArrowRight size={16} />
                <b>{(preview[f.key] ?? f.value) || '미설정'}</b>
              </div>
            </div>
          ))}
          <label>
            확인을 위해 ‘{phrase}’ 입력
            <input autoComplete="off" value={confirm} onChange={(e) => sign(e.target.value)} />
          </label>
          {error && (
            <p className="danger" role="alert">
              {error}
            </p>
          )}
          <div className="cms-actions">
            <button className="apply" disabled={busy || !changes.length || confirm !== phrase} onClick={save}>
              {busy ? '저장 중…' : '확인 후 적용'}
            </button>
          </div>
        </>
      )}
    </section>
  )
}
