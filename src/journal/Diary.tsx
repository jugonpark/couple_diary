import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  LockKeyhole,
  BookHeart,
  CornerDownLeft,
  House,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Flower2,
  MoonStar,
  Shell,
  Mail,
  PenLine,
  Sprout,
  Heart,
  Users,
  Camera,
  Trash2,
  Pencil,
} from 'lucide-react'
import { dateKey, destinations, type Game } from '../game'
import { animals, species, type Entry, type Profiles } from '../pair'
import { Reply } from '../Companion'
import { DayLink } from '../SharedDay'
import { isDailyRecord } from '../daily'
import { MoodPicker, PartnerReply } from '../Reflection'
import { isHeart, type HeartMood } from '../reflections'
import { Meadow, MoodFace, draftFor, draftKey } from './Notebook'
import type { DiaryState } from './useDiary'
import { Pairing } from './Pairing'

export function useSnapshots(game: Game) {
  return useMemo(
    () =>
      game.photos.map((s): Entry => ({
        id: 'snap' + s.id,
        kind: '사진',
        day: s.day,
        text: destinations[s.stage] + ' · ' + s.reason,
        author: 0,
        time: '',
        image: s.image,
      })),
    [game.photos],
  )
}

export function CopyMemory({ entry, diary }: { entry: Entry; diary: DiaryState }) {
  const [state, set] = useState<'idle' | 'sending' | 'done' | 'error'>('idle')
  const [copy, setCopy] = useState<'idle' | 'sending' | 'done'>('idle')
  const canShare = diary.pair && !diary.pair.invite && !diary.pair.departed
  const local = diary.privateDiary.enabled && entry.visibility !== 'private'
  if (!canShare && !local) return null
  return (
    <div className="copy-memory">
      {local && <button disabled={copy !== 'idle'} onClick={async () => {
        if (!confirm('이 항목만 내 계정에 비공개로 복사할까요? 기기 원본은 그대로 남고 이후 수정·삭제는 각각 적용돼요.')) return
        setCopy('sending')
        setCopy(await diary.privateDiary.copy(entry) ? 'done' : 'idle')
      }}>{copy === 'idle' ? '내 계정에 복사' : copy === 'sending' ? '복사 중…' : '내 계정에 복사했어요'}</button>}
      {canShare && <button
        disabled={state === 'sending' || state === 'done'}
        onClick={async () => {
          const detail =
            entry.kind === '사진'
              ? '이 사진과 사진 설명'
              : entry.mood
                ? '선택한 감정과 일기 내용'
                : '이 기록의 내용'
          if (
            !confirm(
              detail +
                '을 우리 달력에 복사할까요? 상대가 볼 수 있고 원본을 수정하거나 삭제해도 공유본은 남아요.',
            )
          )
            return
          set('sending')
          set((await diary.copyToRoom(entry)) ? 'done' : 'error')
        }}
      >
        <Heart size={15} />
        {state === 'sending' ? '공유 중…' : state === 'done' ? '우리 달력에 공유했어요' : '우리 달력에 공유'}
      </button>}
      {state === 'error' && <small role="alert">{diary.error}</small>}
    </div>
  )
}
function dayAt(year: number, month: number, date: number) {
  return dateKey(new Date(year, month, date, 12).getTime())
}
export function Diary({
  openDay,
  openAlbum,
  openHome,
  initialRecord,
  profiles,
  diary: d,
  openGarden,
  game,
  close,
  initialTab,
  previews,
}: {
  diary: DiaryState
  openDay: () => void
  openAlbum: () => void
  openGarden: () => void
  openHome: () => void
  initialRecord: { day: string; id: string } | null
  profiles: Profiles
  game: Game
  close: () => void
  initialTab: boolean
  previews: string[]
}) {
  const [tab, setTab] = useState(initialTab)
  const [day, select] = useState(initialRecord?.day ?? game.day)
  const source = useRef<HTMLElement>(null)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    source.current?.scrollIntoView({ block: 'nearest' })
  }, [initialRecord])
  const notebook = useRef<HTMLDivElement>(null)
  const editor = useRef<HTMLTextAreaElement>(null)
  const monthRef = useRef<HTMLDivElement>(null)
  const [direction, turn] = useState(0)
  const [result, notice] = useState('')
  const [stored, mark] = useState(true)
  const key = draftKey(day, d.shared)
  const [loaded, load] = useState('')
  const [year, month, date] = day.split('.').map(Number)
  const [kind, setKind] = useState<Entry['kind']>('일기')
  const [mood, chooseMood] = useState<HeartMood | null>(null)
  const feeling = kind === '일기' ? mood : null
  const [text, write] = useState('')
  const [time, schedule] = useState('')
  const [edit, setEdit] = useState<Entry | null>(null)
  const [saving, pending] = useState(false)
  const p = d.pair
  const shared = d.shared
  const loadingCalendar = !!d.token && !p
  const linked = !!p && !p.invite && !p.departed
  const publishable = !shared || linked || !!(p?.departed && edit)
  const accountSave = d.privateDiary.enabled && (!edit || edit.visibility === 'private')
  const scope = !shared
    ? accountSave ? '나만 보기 · 내 계정에 저장' : '나만 볼 수 있어요'
    : linked
      ? '우리 둘만 볼 수 있어요'
      : p?.departed
        ? '연결이 끊어져 새 기록은 남길 수 없어요'
        : '연결이 끝나면 함께 쓸 수 있어요'
  const entries = shared ? (p?.entries ?? []) : d.personal
  const latest = (shared || accountSave) && edit ? entries.find(e => e.id === edit.id) : undefined
  const conflict = latest && latest.version !== edit?.version
  const deleted = !shared && edit?.visibility === 'private' && d.privateDiary.confirmed &&
    !d.privateDiary.entries.some(e => e.id === edit.id)
  const photos = useSnapshots(game)
  const all = shared ? entries : [...entries, ...photos]
  const records = all.filter((e) => e.day === day).sort((a, b) => a.time.localeCompare(b.time))
  const first = new Date(year, month - 1, 1).getDay()
  const days = new Date(year, month, 0).getDate()
  const weekday = '일월화수목금토'[new Date(year, month - 1, date).getDay()]
  function restore() {
    const draft = draftFor(key)
    write(draft.text)
    schedule(draft.time)
    chooseMood(draft.mood)
    setKind(draft.kind)
    setEdit(null)
    notice('')
    load(key)
  }
  useLayoutEffect(restore, [key])
  useEffect(() => {
    if (loaded !== key || edit) return
    try {
      if (text || time || mood) sessionStorage.setItem(key, JSON.stringify({ text, time, mood, kind }))
      else sessionStorage.removeItem(key)
      mark(true)
    } catch {
      mark(false)
    }
  }, [key, loaded, edit, text, time, mood, kind])
  useEffect(() => {
    const viewport = window.visualViewport
    const dialog = notebook.current?.closest('dialog')
    if (!viewport || !dialog) return
    function fit() {
      dialog!.style.setProperty('--visible-height', viewport!.height + 'px')
      dialog!.style.setProperty('--visible-top', viewport!.offsetTop + 'px')
      if (document.activeElement === editor.current) editor.current?.scrollIntoView({ block: 'nearest' })
    }
    fit()
    viewport.addEventListener('resize', fit)
    viewport.addEventListener('scroll', fit)
    return () => {
      viewport.removeEventListener('resize', fit)
      viewport.removeEventListener('scroll', fit)
    }
  }, [])
  function go(target: string, fromCalendar = false) {
    change(() => {
      const active = document.activeElement
      const dayButton = active?.closest('.date-row') ? active.getAttribute('aria-label') : null
      turn(day < target ? 1 : -1)
      select(target)
      if (dayButton)
        requestAnimationFrame(() =>
          notebook.current
            ?.querySelector<HTMLButtonElement>('.date-row [aria-label="' + dayButton + '"]')
            ?.focus({ preventScroll: true }),
        )
      if (fromCalendar && matchMedia('(max-width: 799px)').matches)
        notebook.current?.closest('dialog')?.scrollTo({ top: 0 })
    })
  }
  function reset() {
    if (edit) {
      restore()
      return
    }
    setKind('일기')
    chooseMood(null)
    write('')
    schedule('')
    setEdit(null)
    d.setError('')
  }
  function change(run: () => void) {
    if (saving) return
    if (
      ((edit && (text !== edit.text || time !== edit.time || feeling !== (edit.mood ?? null))) ||
        (!stored && (text || time || mood))) &&
      !confirm('작성 중인 내용을 지우고 이동할까요?')
    )
      return
    if (edit) restore()
    d.setError('')
    notice('')
    run()
  }
  async function submit(asNew = false) {
    if ((!text.trim() && !feeling) || saving || !publishable || conflict || asNew !== deleted) return
    editor.current?.blur()
    pending(true)
    const ok = await d.save({
      id: asNew ? '' : edit?.id || '',
      visibility: asNew ? 'private' : edit?.visibility,
      version: asNew ? undefined : edit?.version,
      author: edit?.author ?? p?.role ?? 0,
      mood: feeling,
      day,
      text: text.trim(),
      time: kind === '약속' ? time : '',
      kind: asNew && kind === '사진' ? '일기' : kind,
      image: asNew ? undefined : edit?.image,
    }, false, asNew ? false : shared)
    pending(false)
    if (ok) {
      if (!edit || asNew) list.current?.scrollTo({ top: 0 })
      requestAnimationFrame(() => {
        const notes = list.current?.querySelectorAll('article')
        const saved = Array.from(notes ?? []).find((n) =>
          edit && !asNew
            ? n.dataset.entry === edit.id
            : n.textContent?.includes(text.trim()) && n.querySelector('b')?.textContent?.includes(kind),
        )
        saved?.scrollIntoView({ block: 'nearest' })
      })
      reset()
      notice(edit && !asNew ? '수정했어요' : shared ? '우리 달력에 남겼어요' : '내 달력에 남겼어요')
    }
  }
  return (
    <div ref={notebook} className={tab ? 'journal' : 'journal notebook'}>
      <nav>
        <button
          aria-pressed={!shared && !tab}
          onClick={() =>
            change(() => {
              d.share(false)
              setTab(false)
            })
          }
        >
          <BookHeart size={16} />내 달력
        </button>
        <button
          aria-pressed={shared && !tab}
          disabled={loadingCalendar}
          aria-busy={loadingCalendar}
          onClick={() =>
            change(() => {
              if (!p || p.invite) {
                setTab(true)
                return
              }
              d.share(true)
              setTab(false)
            })
          }
        >
          <Heart size={15} />
          우리 달력
          {loadingCalendar && <span aria-hidden="true">…</span>}
        </button>
        <button aria-pressed={tab} onClick={() => change(() => setTab(true))}>
          <Users size={16} />
          {p?.invite ? '초대 대기' : p ? '커플 공간' : '둘이 쓰기'}
        </button>
      </nav>
      {!shared && d.privateDiary.status && <p role="status">{d.privateDiary.status}</p>}
      {!shared && d.privateDiary.error && <p className="error" role="alert">{d.privateDiary.error}</p>}
      {d.error && (
        <p className="error" role="alert">
          {d.error}
        </p>
      )}
      {tab ? (
        <Pairing
          previews={previews}
          diary={d}
          calendar={()=>{d.share(true);setTab(false)}}
          start={() => {
            d.walk(true)
            d.share(true)
            close()
          }}
        />
      ) : (
        <div className="spread">
          <div className="rings" aria-hidden>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <i key={i} />
            ))}
          </div>
          <div className="month" ref={monthRef}>
            <Meadow profiles={shared && p ? p.profiles : profiles} />
            <div className="flex justify-between items-center">
              <button aria-label="이전 달" onClick={() => go(dayAt(year, month - 2, 1))}>
                <ChevronLeft />
              </button>
              <h3>
                {year}년 {month}월
              </h3>
              <button aria-label="다음 달" onClick={() => go(dayAt(year, month, 1))}>
                <ChevronRight />
              </button>
            </div>
            <div className="dates">
              {'일월화수목금토'.split('').map((name) => (
                <b key={name}>{name}</b>
              ))}
              {Array.from({ length: first }, (_, i) => (
                <i key={'blank' + i} />
              ))}
              {Array.from({ length: days }, (_, i) => {
                const when = dayAt(year, month - 1, i + 1)
                const onDay = all.filter(e=>e.day===when)
                const marks = new Set(onDay.map(e=>e.kind))
                const caption = onDay.map(e=>e.text).join(' ')
                const Sticker = /별자리|천문|월식|일식|혜성|슈퍼문|등대섬/.test(caption) ? MoonStar
                  : /꽃|정원/.test(caption) ? Flower2 : /바닷가|조개/.test(caption) ? Shell
                  : /편지/.test(caption) ? Mail : marks.has('사진') ? Camera : marks.has('약속') ? CalendarDays : BookHeart
                return (
                  <button
                    key={when}
                    aria-label={when}
                    aria-description={marks.size ? [...marks].join(', ') : undefined}
                    aria-pressed={day === when}
                    className={when === game.day ? 'today' : ''}
                    onClick={() => go(when, true)}
                  >
                    {i + 1}
                    {onDay.length>0 && <Sticker aria-hidden className="date-sticker" size={16}/>}
                    <span>
                      {[...marks].map((k) => (
                        <i key={k} data-kind={k} />
                      ))}
                    </span>
                  </button>
                )
              })}
            </div>
            <div className="legend">
              <i data-kind="일기" />
              일기
              <i data-kind="약속" />
              약속
              <i data-kind="사진" />
              사진
              <button onClick={() => go(game.day, true)}>오늘</button>
            </div>
            <div className="book-links">
              <button className="walk-link" onClick={()=>change(openAlbum)}><Camera size={17}/>사진첩</button>
              {shared && p && <DayLink pair={p} open={() => change(openDay)} />}
              {(!shared || p) && (
                <button
                  className="walk-link garden-link"
                  onClick={() =>
                    change(() => {
                      d.setError('')
                      openGarden()
                    })
                  }
                >
                  <Sprout size={17} />
                  둘만의 정원
                </button>
              )}
              {(!shared || p) && (
                <button className="walk-link" onClick={() => change(openHome)}>
                  <House size={16} />
                  {shared ? '커플 집' : '내 집'}
                </button>
              )}
              {shared && p && (
                <button
                  className="walk-link"
                  onClick={() =>
                    change(() => {
                      d.walk(true)
                      close()
                    })
                  }
                >
                  <Heart size={16} fill="#f48889" /> {animals[p.profiles[p.role].species]}
                  {['rabbit', 'cat'].includes(p.profiles[p.role].species) ? '로' : '으로'} 함께 산책하기
                </button>
              )}
            </div>
          </div>
          <div className="page" key={key} data-turn={direction}>
            <div className="date-row">
              <button aria-label="이전 날" onClick={() => go(dayAt(year, month - 1, date - 1))}>
                <ChevronLeft size={21} />
              </button>
              <h3 aria-live="polite">
                {month}월 {date}일 <small>{weekday}요일</small>
              </h3>
              <button aria-label="다음 날" onClick={() => go(dayAt(year, month - 1, date + 1))}>
                <ChevronRight size={21} />
              </button>
              <button
                className="month-jump"
                aria-label="달력으로 이동"
                onClick={() => {
                  monthRef.current?.scrollIntoView({ block: 'start' })
                  monthRef.current?.querySelector('button')?.focus({ preventScroll: true })
                }}
              >
                <CalendarDays size={17} /> 달력
              </button>
            </div>
            <fieldset disabled={saving || !publishable} className="composer">
              <p className="scope-note diary-scope" id="diary-writing-scope" data-shared={shared}>
                {shared && linked ? <Users size={15} aria-hidden /> : <LockKeyhole size={15} aria-hidden />}
                {scope}
              </p>
              <div className="kinds">
                {edit ? (
                  <>
                    <b>{kind} 수정</b>
                    <button onClick={reset}>취소</button>
                  </>
                ) : (
                  <>
                    <button aria-pressed={kind === '일기'} onClick={() => setKind('일기')}>
                      <PenLine size={15} />
                      일기
                    </button>
                    <button aria-pressed={kind === '약속'} onClick={() => setKind('약속')}>
                      <CalendarDays size={15} />
                      약속
                    </button>
                  </>
                )}
                {kind === '약속' && (
                  <input
                    type="time"
                    aria-label="약속 시각"
                    value={time}
                    onChange={(e) => schedule(e.target.value)}
                  />
                )}
              </div>
              {kind === '일기' && <MoodPicker value={mood} choose={chooseMood} />}
              {deleted && <section role="alert" className="save-conflict">
                <b>다른 기기에서 삭제된 기록이에요</b>
                <p>{kind === '사진' ? '사진은 복구하지 않고 작성한 설명만 새 일기로 남겨요.' : '작성 중인 내용은 남아 있어요. 원본은 복구되지 않아요.'}</p>
                <button type="button" disabled={saving || (!text.trim() && !feeling)} onClick={() => void submit(true)}>
                  {kind === '약속' ? '새 비공개 약속으로 저장' : '새 비공개 일기로 저장'}
                </button>
              </section>}
              {conflict && <section role="alert" className="save-conflict">
                <b>다른 기기에서 수정한 글이에요</b>
                <p>{latest.time} {latest.mood} {latest.text}</p>
                <p>아래 작성 중인 내용은 그대로 남아 있어요.</p>
                <button type="button" onClick={()=>{setEdit(latest); d.setError('')}}>내 초안을 유지하고 다시 편집</button>
              </section>}
              <textarea
                ref={editor}
                onKeyDown={(e) => {
                  if (
                    !e.nativeEvent.isComposing &&
                    (e.ctrlKey || e.metaKey) &&
                    e.key === 'Enter' &&
                    publishable
                  )
                    void submit()
                }}
                aria-label="기록 내용"
                aria-describedby="diary-writing-scope"
                maxLength={1800}
                rows={5}
                placeholder={
                  kind === '일기'
                    ? shared
                      ? '함께 기억하고 싶은 순간이 있나요?'
                      : '오늘 기억하고 싶은 순간, 한 줄이어도 좋아요.'
                    : '언제, 어디서 만날까요?'
                }
                value={text}
                onChange={(e) => write(e.target.value)}
              />
              {!edit && !text && kind==='일기' && (
                <div className="writing-start">
                  <button type="button" onClick={()=>{
                    write(shared?'오늘 너에게 고마웠던 건 ':'오늘 가장 기억에 남은 건 ')
                    editor.current?.focus()
                  }}>{shared?'고마운 마음으로 시작하기':'오늘의 한 줄 시작하기'}</button>
                </div>
              )}
              <div className="paper-footer">
                <button
                  className="action"
                  title="Ctrl / ⌘ + Enter"
                  disabled={saving || conflict || deleted || (!text.trim() && !feeling) || !publishable}
                  onClick={() => void submit()}
                >
                  {saving ? '저장 중…' : edit ? '수정 완료' : shared ? '함께 기록하기' : '내 달력에 저장'}
                  <CornerDownLeft size={15} />
                </button>
              </div>
              <div className="ink-info">
                <span role="status">
                  {text || time || mood
                    ? edit
                      ? '수정 중'
                      : stored
                        ? '이 탭에 임시 저장됨'
                        : '임시 저장 불가'
                    : result || (shared ? '우리 달력 · 둘이 함께' : accountSave ? '내 달력 · 계정 동기화' : '내 달력 · 이 기기에 저장')}
                </span>
                <span>{text.length.toLocaleString()} / 1,800</span>
              </div>
            </fieldset>
            <h4 className="memory-title">
              <Heart size={15} fill="currentColor" />
              이날의 기록 <span>{records.length}</span>
            </h4>
            <div className="entries" ref={list}>
              {!records.length && <p className="cozy-note">아직 빈 페이지예요. 마음 하나만 남겨도 좋아요.</p>}
              {records.map((e) => (
                <article
                  key={e.id}
                  ref={e.id === initialRecord?.id ? source : undefined}
                  data-memory={e.id === initialRecord?.id}
                  data-entry={e.id}
                >
                  <div className="flex items-center gap-2">
                    <i data-kind={e.kind} />
                    <b>
                      {isDailyRecord(e.id) ? '함께한 하루' : e.kind} {e.time}
                    </b>
                    <small>
                      {isDailyRecord(e.id)
                        ? '둘의 답변'
                        : shared && p
                          ? p.profiles[e.author].nickname + ' · ' + (p.role === e.author ? '나' : '상대')
                          : e.visibility === 'private' ? '내 계정' : '이 기기'}
                    </small>
                    {!isDailyRecord(e.id) &&
                      !e.id.startsWith('snap') &&
                      (!shared || e.author === p?.role) && (
                        <>
                          <button
                            aria-label="기록 수정"
                            onClick={() =>
                              change(() => {
                                requestAnimationFrame(() => {
                                  editor.current?.focus()
                                  editor.current?.scrollIntoView({ block: 'center' })
                                })
                                setEdit(e)
                                chooseMood(isHeart(e.mood) ? e.mood : null)
                                write(e.text)
                                schedule(e.time)
                                setKind(e.kind)
                              })
                            }
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            aria-label="기록 삭제"
                            onClick={async () => {
                              if (
                                confirm(e.visibility === 'private' ? '내 계정의 모든 기기에서 이 기록을 삭제할까요?' : '이 기록을 삭제할까요?') &&
                                (await d.save(e, true)) &&
                                edit?.id === e.id
                              )
                                reset()
                            }}
                          >
                            <Trash2 size={15} />
                          </button>
                        </>
                      )}
                  </div>
                  {e.image && (
                    <>
                      <img loading="lazy" src={e.image} alt="여행 사진" />
                      {(shared || e.visibility === 'private') && (
                        <a className="save-shared" href={e.image} download={e.day + (shared ? '-우리사진.webp' : '-내사진.webp')}>
                          사진 저장
                        </a>
                      )}
                    </>
                  )}
                  {isHeart(e.mood) && (
                    <div className="mood-stamp">
                      <MoodFace mood={e.mood} /> {e.mood}
                    </div>
                  )}
                  {e.text && <p>{e.text}</p>}
                  {!shared && <CopyMemory entry={e} diary={d} />}
                  {!isDailyRecord(e.id) && (
                    <Reply entry={e} profiles={profiles} previews={previews} focus={game.end !== null} />
                  )}
                  {!isDailyRecord(e.id) && shared && p && e.kind === '일기' && (
                    <PartnerReply entry={e} pair={p} command={d.command} />
                  )}
                </article>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
