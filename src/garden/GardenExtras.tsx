import { useLayoutEffect, useRef, useState } from 'react'
import {
  Flower2,
  TreeDeciduous,
  Sparkles,
  Heart,
  Palette,
  X,
  ChevronDown,
  Leaf,
  Sun,
  Snowflake,
  Pencil,
} from 'lucide-react'
import { flowerById, hybrids } from './flowerCatalog'
import { flowerImage } from './flowerArt'
import {
  bloomingParents,
  level,
  rounds,
  stages,
  seasons,
  seasonAt,
  type Season,
  type GardenLife,
  type LifeChange,
} from './gardenLife'
import type { Beds } from './garden'
import type { Role, Profiles } from '../pair'

type Props = {
  life: GardenLife
  beds: Beds
  day: string
  now: number
  role: Role
  profiles: Profiles
  shared: boolean
  switchRole: () => void
  error: string
  clear: () => void
  save: (change: LifeChange) => Promise<boolean>
  busy: boolean
  editing: boolean
  toggle: () => void
  preview: Season | null
  setPreview: (value: Season | null) => void
}
const icons = { 봄: Flower2, 여름: Sun, 가을: Leaf, 겨울: Snowflake }
export function GardenExtras(p: Props) {
  const [panel, show] = useState<'cross' | 'tree' | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const { life, now, beds, editing, preview, day } = p
  const season = preview ?? seasonAt(now)
  const Icon = icons[season]
  const canCross = hybrids.some(
    (h) => !life.unlocked.includes(h.id) && !bloomingParents(h, beds, now).includes(-1),
  )
  useLayoutEffect(() => {
    const d = dialog.current
    if (!d) return
    d.showModal()
    return () => d.close()
  }, [panel])
  function close() {
    p.clear()
    show(null)
  }
  return (
    <>
      <div className="garden-menu glass">
        <label>
          <Icon size={17} />
          {season}
          {preview ? ' 미리보기' : ''}
          <ChevronDown size={12} />
          <select
            aria-label="정원 계절"
            value={preview ?? ''}
            onChange={(e) => {
              p.setPreview((e.target.value as Season) || null)
              e.target.blur()
            }}
          >
            <option value="">자동 · {seasonAt(now)}</option>
            {seasons.map((s) => (
              <option key={s} value={s}>
                {s} 미리보기
              </option>
            ))}
          </select>
        </label>
        <button
          onClick={() => {
            p.clear()
            show('cross')
          }}
          data-ready={canCross}
        >
          <Sparkles size={17} />꽃 발견
        </button>
        <button
          onClick={() => {
            p.clear()
            show('tree')
          }}
          data-ready={life.tree?.last[p.role] !== day}
        >
          <TreeDeciduous size={18} />
          기념일 나무
        </button>
        <button
          aria-pressed={editing}
          onClick={() => {
            p.clear()
            p.toggle()
          }}
        >
          <Palette size={17} />
          꾸미기
        </button>
      </div>
      {panel && (
        <dialog
          className="garden-book"
          ref={dialog}
          aria-label={panel === 'cross' ? '희귀 꽃 발견' : '기념일 나무'}
          onCancel={close}
        >
          <section>
            <header>
              <h2>{panel === 'cross' ? '희귀 꽃 발견' : '기념일 나무'}</h2>
              <button aria-label="닫기" onClick={close}>
                <X size={21} />
              </button>
            </header>
            {panel === 'tree' ? (
              <TreeCard {...p} />
            ) : (
              <>
                <p>
                  두 꽃을 함께 피우면 수확 전에 새 꽃을 발견할 수 있어요. 원래 꽃은 그대로 남아요. 발견한 꽃은 계속 심거나
                  꽃다발로 선물할 수 있어요.
                </p>
                <div className="rare-count">
                  <Sparkles size={16} /> 발견한 꽃 {life.unlocked.length} / {hybrids.length}
                </div>
                {hybrids.map((f) => {
                  const known = life.unlocked.includes(f.id)
                  const parents = bloomingParents(f, beds, now)
                  return (
                    <article className="hybrid" key={f.id}>
                      <img src={flowerImage(f)} alt="" />
                      <div>
                        <b>{f.name}</b>
                        <p>{f.meaning}</p>
                        <small>
                          {f.parents.map((id, i) => (
                            <span key={id} data-grown={parents[i] >= 0}>
                              {i === 1 ? ' + ' : ''}
                              {flowerById(id)?.name}
                              {parents[i] >= 0 ? ' ✓' : ''}
                            </span>
                          ))}
                        </small>
                      </div>
                      <button
                        disabled={p.busy || known || parents.includes(-1)}
                        aria-label={f.name + ' 발견'}
                        className="life-action"
                        onClick={() => void p.save({ type: 'cross', id: f.id })}
                      >
                        {known ? '발견 완료' : parents.includes(-1) ? '꽃 대기 중' : '발견하기'}
                      </button>
                    </article>
                  )
                })}
              </>
            )}
            {p.error && <p role="alert">{p.error}</p>}
          </section>
        </dialog>
      )}
    </>
  )
}
function TreeCard({ life, day, role, profiles, shared, switchRole, save, busy }: Props) {
  const { tree } = life
  const [edit, setEdit] = useState(false)
  const n = level(tree)
  if (!tree || edit)
    return (
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          const form = new FormData(e.currentTarget)
          if (
            await save({
              type: 'tree',
              date: String(form.get('date')),
              name: String(form.get('name')),
              edit: !!tree,
            })
          )
            setEdit(false)
        }}
      >
        <div className="tree-hero">
          <TreeDeciduous size={50} />
          <b>우리 둘의 특별한 날</b>
          <p>정원 오른쪽에 나무를 심고 해마다 기념일에 열리는 하트 열매를 만나 보세요.</p>
        </div>
        <label>
          나무 이름
          <input name="name" required maxLength={14} defaultValue={tree?.name ?? '우리의 나무'} />
        </label>
        <label>
          기념일
          <input type="date" required name="date" defaultValue={tree?.date ?? day} />
        </label>
        <button className="life-action" disabled={busy}>
          {tree ? '변경 저장' : '기념일 나무 심기'}
        </button>
        {tree && (
          <button type="button" onClick={() => setEdit(false)}>
            취소
          </button>
        )}
      </form>
    )
  const teamed = rounds(tree)
  const next = stages[n]
  const diff = (Date.parse(day) - Date.parse(tree.date)) / 86400000
  const today = tree.date.slice(5) === day.slice(5) && diff >= 0
  const done = tree.last[role] === day
  return (
    <>
      <div className="tree-hero">
        <TreeDeciduous size={43} />
        <b>
          {tree.name}{' '}
          <button aria-label="나무 정보 수정" onClick={() => setEdit(true)}>
            <Pencil size={16} />
          </button>
        </b>
        <p>
          {tree.date} ·{' '}
          {today ? '오늘은 우리 기념일이에요!' : diff < 0 ? 'D' + diff : '함께한 지 ' + (diff + 1) + '일'}
        </p>
      </div>
      <div className="tree-steps">
        {stages.map((s, i) => (
          <span key={s.label} data-reached={i < n}>
            <Heart fill={i < n ? 'currentColor' : 'none'} size={18} />
            {s.label}
          </span>
        ))}
      </div>
      <b>함께 돌본 횟수 · {teamed}번</b>
      <p>
        {next
          ? next.label + '까지 ' + (next.count - teamed) + '번 더 함께 돌봐 주세요.'
          : '하트 열매가 열렸어요! 앞으로도 함께 돌볼 수 있어요.'}{' '}
        하루에 한 번씩 마음을 주세요. 둘 다 한 번씩 돌보면 나무가 한 뼘 자라요. 날짜가 달라도 괜찮아요.
      </p>
      {profiles.map((f, i) => (
        <div className="tree-care" key={i}>
          <b>
            {f.nickname}
            {role === i ? ' · 나' : ''}
          </b>
          <span>
            {tree.counts[i]}번 · {tree.last[i] === day ? '오늘 완료' : '돌봄 대기 중'}
          </span>
        </div>
      ))}
      <button className="life-action" disabled={busy || done} onClick={() => void save({ type: 'care' })}>
        {done ? '오늘 돌봄 완료' : profiles[role].nickname + '의 마음 주기'}
      </button>
      {!shared && (
        <button className="life-switch" onClick={switchRole}>
          {profiles[1 - role].nickname} 캐릭터로 전환
        </button>
      )}
    </>
  )
}
