import { useState, useMemo } from 'react'
import { ChevronLeft, ChevronRight, Copy, Pencil, Check } from 'lucide-react'
import { artwork } from '../characters/paper'
import {
  animals,
  defaultProfile,
  type Species,
  species,
  temperaments,
  validProfile,
  type Profile,
} from '../pair'
import { greetings } from '../day'
import { viewer, loginRequired } from '../account'
import { PersonalBackup } from '../PersonalBackup.tsx'
import { AccountPanel, LeaveRoom } from '../AccountPanel'
import type { DiaryState } from './useDiary'

function ProfileEditor({
  initial,
  pictures,
  save,
  cancel,
}: {
  initial: Profile
  pictures: string[]
  save: (p: Profile) => Promise<boolean>
  cancel: () => void
}) {
  const [draft, setDraft] = useState(initial)
  const [left, faceLeft] = useState(false)
  const [pending, setPending] = useState(false)
  const index = species.indexOf(draft.species)
  return (
    <div className="profile-editor">
      <h3>내 캐릭터 꾸미기</h3>
      <div className="turntable">
        <button aria-label="왼쪽 보기" aria-pressed={left} onClick={() => faceLeft(true)}>
          <ChevronLeft />
        </button>
        <div className="paper-portrait">
          <img
            src={pictures[index]}
            data-facing={left ? 'left' : 'right'}
            alt={animals[draft.species] + ' 미리보기'}
          />
        </div>
        <button aria-label="오른쪽 보기" aria-pressed={!left} onClick={() => faceLeft(false)}>
          <ChevronRight />
        </button>
      </div>
      <div className="traits">
        {species.map((s) => (
          <button
            key={s}
            aria-pressed={s === draft.species}
            onClick={() => {
              faceLeft(false)
              setDraft({
                ...draft,
                species: s,
                nickname: draft.nickname === animals[draft.species] ? animals[s] : draft.nickname,
              })
            }}
          >
            {animals[s]}
          </button>
        ))}
      </div>
      <label>
        닉네임
        <input
          maxLength={12}
          placeholder="이름을 입력해 주세요"
          value={draft.nickname}
          onChange={(e) => setDraft({ ...draft, nickname: e.target.value })}
        />
      </label>
      <div className="traits" aria-label="성격" role="group">
        {temperaments.map((t) => (
          <button
            key={t}
            aria-pressed={draft.personality === t}
            onClick={() => setDraft({ ...draft, personality: t })}
          >
            {t}
          </button>
        ))}
      </div>
      <p className="greeting">“{greetings[draft.personality]}”</p>
      <div className="profile-buttons">
        <button disabled={pending} onClick={cancel}>
          취소
        </button>
        <button
          className="action"
          disabled={pending || !validProfile(draft)}
          onClick={async () => {
            setPending(true)
            if (!(await save({ ...draft, nickname: draft.nickname.trim() }))) setPending(false)
          }}
        >
          프로필 저장
        </button>
      </div>
    </div>
  )
}
export function Pairing({
  diary: d,
  start,
  previews,
}: {
  diary: DiaryState
  start: () => void
  previews: string[]
}) {
  const [chosen, choose] = useState<Species | null>(null)
  const [invite, setInvite] = useState('')
  const [copied, copy] = useState(false)
  const [busy, setBusy] = useState(false)
  const pictures = useMemo(() => species.map((s, i) => previews[i] || artwork[s]), [previews])
  const p = d.pair
  const [editing, edit] = useState(false)
  if (editing && p)
    return (
      <div className="pairing">
        <ProfileEditor
          pictures={pictures}
          initial={p.profiles[p.role]}
          cancel={() => {
            edit(false)
            d.setError('')
          }}
          save={async (profile) => {
            const ok = await d.command({ action: 'profile', profile })
            if (ok) edit(false)
            return ok
          }}
        />
      </div>
    )
  async function connect(action: 'join' | 'create') {
    if (busy) return
    setBusy(true)
    await d.command({
      action,
      role: chosen === 'raccoon' ? 1 : 0,
      profile: chosen ? defaultProfile(chosen) : undefined,
      code: invite.trim().toUpperCase(),
    })
    setBusy(false)
  }
  return (
    <div className="pairing">
      <AccountPanel legacy={viewer ? null : d.token} status={d.status} />
      <PersonalBackup refresh={d.refreshPersonal} />
      {(!loginRequired || viewer || d.token) && (
        <>
          <h3>{p ? '우리의 캐릭터' : '내 캐릭터를 골라 주세요'}</h3>
          <p>
            {p
              ? p.departed
                ? '상대가 연결을 해제했어요. 기존 기록은 우리 달력에서 볼 수 있어요.'
                : p.online
                  ? '지금 둘 다 접속 중이에요.'
                  : '상대방의 접속을 기다리고 있어요.'
              : '둘 다 같은 동물을 골라도 돼요. 나중에 바꿀 수도 있어요.'}
          </p>
          <div className={p ? 'choose' : 'choose roster'}>
            {(p ? p.profiles.map((member) => member.species) : species).map((s, i) => {
              const profile = p?.profiles[i]
              const mine = p ? i === p.role : chosen === s
              return (
                <button
                  key={i}
                  disabled={!!d.token && (!p || !mine)}
                  aria-pressed={mine}
                  onClick={() => (p ? edit(true) : choose(s))}
                >
                  <img src={pictures[species.indexOf(profile?.species ?? s)]} alt="" />
                  {profile?.nickname ?? animals[s]} {p && <small>{mine ? '나' : '상대'}</small>}
                  {profile && (
                    <em>
                      {profile.personality} {animals[profile.species]}
                    </em>
                  )}
                </button>
              )
            })}
          </div>
          {!d.token ? (
            <>
              <p>
                {chosen
                  ? animals[chosen] + ' 캐릭터로 시작해요.'
                  : '선택하지 않으면 곰과 라쿤으로 자동 배정돼요.'}
              </p>
              <button className="action" disabled={busy} onClick={() => connect('create')}>
                둘만의 방 만들기
              </button>
              <div className="join">
                <b>초대 코드를 받았다면</b>
                <div className="flex gap-2">
                  <input
                    aria-label="초대 코드"
                    maxLength={24}
                    placeholder="초대 코드 입력"
                    value={invite}
                    onChange={(e) => setInvite(e.target.value)}
                  />
                  <button
                    className="action"
                    disabled={busy || !invite.trim()}
                    onClick={() => connect('join')}
                  >
                    참여
                  </button>
                </div>
              </div>
              <p>두 사람이 같은 주소에서 각자 로그인하고, 한 명이 만든 초대 코드로 참여하세요.</p>
            </>
          ) : p ? (
            <>
              {p.invite && (
                <div className="invite">
                  <small>한 번만 쓸 수 있는 초대 코드</small>
                  <button
                    aria-label="초대 코드 복사"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(p.invite)
                        copy(true)
                      } catch {
                        d.setError('코드를 직접 선택해 복사해 주세요.')
                      }
                    }}
                  >
                    <code>{p.invite}</code>
                    {copied ? <Check size={17} /> : <Copy size={17} />}
                  </button>
                </div>
              )}
              <div className="profile-buttons">
                <button onClick={() => edit(true)}>
                  <Pencil size={16} />내 프로필 수정
                </button>
                <button className="action" onClick={start}>
                  함께 산책하기
                </button>
              </div>
              <p>
                각자 바닥을 눌러 이동해요. 하트를 보내면 서로에게 다가가요. 함께 찍은 사진은 우리 달력에
                남아요.
              </p>
            </>
          ) : (
            <p>방에 연결하고 있어요.</p>
          )}
          <p className="notice">
            {viewer
              ? '내 달력은 이 기기에만 저장돼요. 우리 달력은 두 사람의 기기에 동기화돼요.'
              : '계정 없이 만든 방은 이 브라우저에 연결돼요. 기기를 바꾸기 전에 회원가입해 주세요.'}
          </p>
          {viewer && p && <LeaveRoom />}
        </>
      )}
    </div>
  )
}
