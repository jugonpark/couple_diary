import { useState, useEffect } from 'react'
import type { Editing, View, api as request } from './main'
import './operations.css'

export function Health({ target, api }: { target: View['target']; api: typeof request }) {
  const [warnings, set] = useState<string[]>([])
  useEffect(() => {
    let active = true
    async function check() {
      try {
        const result = await api('health', { target })
        if (active) set(result.warnings)
      } catch {
        if (active) set(['관리 서버 연결 또는 로그인 확인'])
      }
    }
    void check()
    const timer = setInterval(check, 60000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [target, api])
  return warnings.length ? (
    <p className="danger" role="alert">
      자동 점검 · {warnings.join(' / ')}
    </p>
  ) : null
}

export function Metrics({ v }: { v: View }) {
  const [fixed, setFixed] = useState('')
  const [rate, setRate] = useState('')
  if (!v.db?.metrics) return <p role="alert">통계 조회 실패 · DB 연결을 확인하세요.</p>
  const { week, activity, retention: r, demand } = v.db.metrics
  const usage = v.activity
  const service = v.db.metrics.service
  const ratio = (n: number, total: number) =>
    total ? ((100 * n) / total).toFixed(1) + '% (' + n + '/' + total + ')' : '집계 대기'
  const max = Math.max(1, ...activity.map((row) => row.answers))
  const bytes = v.photos ? v.db.stats.bytes + v.photos.used : null
  const cost =
    bytes !== null && fixed && rate && [fixed, rate].every((x) => Number(x) >= 0 && Number(x) <= 1e10)
      ? Math.round(+fixed + (+rate * bytes) / 2 ** 30)
      : null
  const money = (n: number) => Math.round(n).toLocaleString('ko-KR') + '원'
  return (
    <div className="ops-grid">
      <section>
        <h2>최근 7일 활동</h2>
        <p>
          가입 {week.joined}명 · 로그인 계정 {week.logins}개 · 선물 {week.gifts}건
        </p>
        <p>한국 날짜 기준 · 답변 수 / 둘 다 답한 커플</p>
        {activity.map((a) => (
          <div className="trend" key={a.day}>
            <span>{a.day.slice(5)}</span>
            <meter min={0} max={max} value={a.answers} aria-label={a.day + ' 답변 수'} />
            <b>
              {a.answers}건 / {a.pairs}쌍
            </b>
          </div>
        ))}
      </section>
      <section>
        <h2>커플 질문 유지율 · 7일 후</h2>
        <strong className="figure">
          {r.eligible ? Math.round((1000 * r.retained) / r.eligible) / 10 + '%' : '집계 대기'}
        </strong>
        <p>
          대상 {r.eligible}쌍 중 {r.retained}쌍이 다시 함께 답했어요.
        </p>
        <p>
          처음 두 사람이 함께 답한 날부터 정확히 7일 뒤에도 두 사람이 답한 방의 비율입니다. 7일째가 끝난 방만
          포함합니다.
        </p>
      </section>
      <section>
        <h2>활성 계정과 재방문</h2>
        {usage ? (
          <>
            <strong className="figure">오늘 활동 {usage.daily}명</strong>
            <p>
              최근 7일 {usage.weekly}명 · 30일 {usage.monthly}명
            </p>
            <p>
              한국 날짜 기준 · {usage.start}부터 보관 중인 로그인 및 인증된 앱 요청에서 중복 계정을
              제외합니다. 자동 동기화도 포함됩니다.
            </p>
            {usage.retention.map((r) => (
              <p key={r.days}>
                가입 {r.days}일 후 · {ratio(r.retained, r.eligible)}
              </p>
            ))}
            <p>가입 후 해당 날짜가 끝난 계정 중 정확히 그날 다시 활동한 비율입니다.</p>
          </>
        ) : (
          <p>{v.activityError ? '활동 집계 조회 실패' : '앱에서 활동 집계를 시작하면 표시됩니다.'}</p>
        )}
      </section>
      <section>
        <h2>기능 참여 · 최근 7일</h2>
        {usage ? (
          <>
            {Object.entries({
              diary: '일기 저장',
              photo: '사진 기록 저장',
              fish: '낚시',
              cook: '요리 완성',
              garden: '정원',
              question: '질문 답변',
            }).map(([key, label]) => (
              <p key={key}>
                {label} · {ratio(usage.features[key] ?? 0, usage.weekly)}
              </p>
            ))}
            <p>최근 7일 활동 계정 중 해당 작업을 성공한 계정의 비율입니다.</p>
            <p>
              앱 API 오류율 · {ratio(usage.errors, usage.requests)}
              <br />
              자동 점검 포함 전체 HTTP API 응답 중 4xx·5xx
            </p>
          </>
        ) : (
          <p>{v.activityError ? '집계 조회 실패' : '집계 대기'}</p>
        )}
      </section>
      <section>
        <h2>커플 연결과 문의</h2>
        <p>현재 연결 계정 · {ratio(service.connected, v.db.stats.members)}</p>
        <p>전체 계정 중 두 사람이 모두 남아 있는 방에 속한 계정의 비율입니다.</p>
        <p>
          답변 대기 {service.pending}건 · 답변 완료 {service.answered}건
        </p>
        <p>
          완료된 문의 평균 응답 시간 ·{' '}
          {service.meanMinutes === null ? '집계 대기' : service.meanMinutes.toFixed(1) + '분'}
        </p>
      </section>
      <section>
        <h2>상품 수요 · 보유 상위 10개</h2>
        <p>누적 보유 수에는 받은 선물도 포함됩니다.</p>
        {demand.length ? (
          <>
            <div className="rank">
              <b>상품</b>
              <b>보유</b>
              <b>선물 발송</b>
            </div>
            {demand.map((d) => (
              <div key={d.key} className="rank">
                <span>{d.name}</span>
                <b>{d.owned}</b>
                <b>{d.gifts}</b>
              </div>
            ))}
          </>
        ) : (
          <p className="empty">보유 및 선물 기록이 없습니다.</p>
        )}
      </section>
      <section>
        <h2>월 서버 비용 계산기</h2>
        <p>
          DB와 업로드 파일 {bytes === null ? '조회 실패' : (bytes / 2 ** 30).toFixed(3) + ' GiB'} · 백업과
          트래픽 제외
        </p>
        <label>
          월 고정비 (원)
          <input type="number" min="0" value={fixed} onChange={(e) => setFixed(e.target.value)} />
        </label>
        <label>
          월 저장 비용 (원/GiB)
          <input type="number" min="0" value={rate} onChange={(e) => setRate(e.target.value)} />
        </label>
        <p role="status">
          {cost === null
            ? '두 단가를 0~100억 원으로 입력하세요.'
            : '월 예상 ' +
              money(cost) +
              (v.db.stats.couples ? ' · 연결 커플당 ' + money(cost / v.db.stats.couples) : '')}
        </p>
      </section>
    </div>
  )
}

export function Support({
  v,
  api,
  editing,
  go,
}: {
  v: View
  api: typeof request
  editing: Editing
  go: (page: 'support', index: number) => void
}) {
  const [busy, set] = useState(false),
    [error, warn] = useState('')
  if (!v.db) return <p role="alert">문의 조회 실패 · DB 연결을 확인하세요.</p>
  const rows = v.db.rows
  return (
    <section className="tickets">
      <h2>고객 문의</h2>
      <p>답변 대기 건부터 표시합니다. 등록한 답변은 문의한 계정에서 확인할 수 있으며 수정할 수 없습니다.</p>
      {error && (
        <p className="danger" role="alert">
          {error}
        </p>
      )}
      {!rows.length && <p className="empty">문의가 없습니다.</p>}
      {rows.map((t) => (
        <article key={t.id}>
          <b>
            {t.closed ? '답변 완료' : '답변 대기'} · {new Date(t.created).toLocaleString('ko-KR')}
          </b>
          <small>문의 {t.id.slice(0, 8)}</small>
          <p>{t.message}</p>
          {t.closed ? (
            <p>답변 · {t.reply}</p>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                const message = String(new FormData(e.currentTarget).get('message')).trim()
                if (
                  !message ||
                  !confirm((v.target === 'dev' ? '개발 앱' : '기존 앱') + '에 답변을 등록할까요?')
                )
                  return
                editing.saving(true)
                set(true)
                warn('')
                try {
                  const result = await api('reply', { target: v.target, id: t.id, message })
                  editing.draft(v.target + t.id, '')
                  editing.saved(result)
                } catch {
                  warn('등록 결과를 새로고침으로 확인하세요. 이미 처리된 문의는 변경할 수 없습니다.')
                } finally {
                  editing.saving(false)
                  set(false)
                }
              }}
            >
              <textarea
                required
                name="message"
                value={editing.drafts[v.target + t.id] ?? ''}
                onChange={(e) => editing.draft(v.target + t.id, e.target.value)}
                maxLength={300}
                aria-label="문의 답변"
                placeholder="답변을 입력하세요 (최대 300자)"
              />
              <button disabled={busy}>답변 등록</button>
            </form>
          )}
        </article>
      ))}
      {v.index > 0 && <button onClick={() => go('support', v.index - 1)}>이전</button>}
      {(v.index + 1) * v.pageSize < rows[0]?.total && (
        <button onClick={() => go('support', v.index + 1)}>다음</button>
      )}
    </section>
  )
}
