import { inviteCode, inviteMessage } from './invite'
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
import { LayoutBackup } from '../home/LayoutBackup'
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
  calendar,
  previews,
}: {
  diary: DiaryState
  start: () => void
  calendar: () => void
  previews: string[]
}) {
  const [chosen, choose] = useState<Species | null>(null)
  const [expanded,expand] = useState(false)
  const previous=d.progress?.previous
  const guest=d.progress?.guest
  const [invite, setInvite] = useState('')
  const [copied, copy] = useState('')
  const code = inviteCode(invite)
  async function copyInvite(text: string, result: string) {
    try {
      await navigator.clipboard.writeText(text)
      copy(result)
    } catch {
      copy('코드를 길게 눌러 직접 복사해 주세요.')
    }
  }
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
    if (busy || (action === 'join' && !code) || (action === 'create' && invite.trim())) return
    setBusy(true)
    await d.command({
      action,
      role: chosen === 'raccoon' ? 1 : 0,
      profile: chosen ? defaultProfile(chosen) : undefined,
      code,
    })
    setBusy(false)
  }
  return (
    <div className="pairing">
      <AccountPanel legacy={viewer ? null : d.token} status={d.status} />
      {viewer && d.bank && <details className="personal-backup">
        <summary>내 별 조각 {d.bank.stars}개{p?' · 우리 핑크별 '+(p.pinkStars??0)+'개':''}</summary>
        <p>별 조각은 내 계정에 남아요. 핑크별은 함께 쓰는 집과 정원에만 쓸 수 있고 연결을 해제해도 그 방에 남아요.</p>
        <p>할 일은 한국 시간으로 하루 3개까지, 집중은 서버에서 25분이 확인되면 적립돼요.</p>
        <p role="status">{d.bank.error || (d.bank.pending?'적립 내역 전송 중…':'')}</p>
        {d.bank.legacy!==null && <>
          <p><strong>기기 보관 {d.bank.legacy}개 · 사용 가능 계정 잔액 {d.bank.stars}개</strong></p>
          <p>계정에서 확인한 잔액과 구매·선물만 복원돼요. 기기 기록 대조는 비교만 하며 입금이나 구매 복원은 하지 않아요. 원본은 이 기기에 남아요.</p>
        </>}
        <div className="backup-actions">
          <button type="button" style={{transition:'none'}} onClick={()=>void d.bank?.refresh()}>잔액 다시 확인</button>
          {d.bank.legacy!==null && <button type="button" onClick={()=>void d.bank?.importLegacy()}>기기 기록 대조</button>}
        </div>
      </details>}
      {viewer && <LayoutBackup diary={d} userId={viewer.id} />}
      {viewer && d.progress && <details className="personal-backup" open={!!d.progress.remote || expanded}
        onToggle={e=>expand(e.currentTarget.open)}>
        <summary>내 캐릭터 · 성장 관리</summary>
        <p>여행 경험치와 개인 성장, 생물·곤충·꽃 도감을 자동으로 합쳐요. 공동 기록과 별 조각은 옮기지 않아요.</p>
        <p role="status">{d.progress.message}</p>
        <div className="backup-actions">
          {d.progress.remote ? <>
            <button type="button" onClick={()=>void d.progress?.sync('local')}>기기 캐릭터 사용 · {d.progress.local.map(p=>p.nickname).join(' / ')}</button>
            <button type="button" onClick={()=>void d.progress?.sync('remote')}>계정 캐릭터 사용 · {d.progress.remote.map(p=>p.nickname).join(' / ')}</button>
          </> : <button type="button" onClick={()=>void d.progress?.sync()}>진행도 다시 확인</button>}
        </div>
        {guest && <div>
          {guest.importing && <p>기기 기록 {guest.xp} XP와 개인 성장·도감을 합쳐요. 일기·사진·가구·재화는 옮기지 않아요.
            {guest.cast && <> 계정은 {d.progress.local.map(p=>p.nickname).join(' / ')}, 기기는 {guest.cast.map(p=>p.nickname).join(' / ')}예요.</>}
          </p>}
          <div className="backup-actions" style={{flexDirection:'column'}}>
            {!guest.importing ? <button type="button" onClick={()=>guest.preview(true)}>이 기기 진행도 가져오기</button> : <>
              <button type="button" style={{background:'#f8e6db',color:'#59392f'}} disabled={guest.saving} onClick={()=>guest.preview(false)}>가져오기 취소</button>
              {guest.cast && <button type="button" disabled={guest.saving} onClick={()=>void guest.importGuest(true)}>기기 캐릭터로 바꾸고 가져오기</button>}
              <button type="button" disabled={guest.saving} onClick={()=>void guest.importGuest(false)}>
                {guest.cast?'계정 캐릭터 유지하고 가져오기':'진행도 합치기'}</button>
            </>}
          </div>
          <p role="status">{guest.saving?'가져오는 중…':guest.importMessage}</p>
        </div>}
        {!p && !d.progress.remote && previous && <div className="backup-actions">
          <button type="button" onClick={()=>{
            if(confirm('개인 캐릭터 '+(previous.role+1)+'번을 '+previous.profile.nickname+'(으)로 바꿀까요?'))
              void d.progress?.sync('previous')
          }}>이전 내 캐릭터 사용 · {previous.profile.nickname}</button>
        </div>}
      </details>}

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
              <p role="status">
                {chosen
                  ? `${animals[chosen]} “안녕! 같이 산책할까?”`
                  : '선택하지 않으면 곰과 라쿤으로 자동 배정돼요.'}
              </p>
              <button className="action" disabled={busy || !!invite.trim()} onClick={() => connect('create')}>
                둘만의 방 만들기
              </button>
              <form
                className="join"
                onSubmit={(e) => {
                  e.preventDefault()
                  void connect('join')
                }}
              >
                <b>초대받았다면</b>
                <div className="flex gap-2">
                  <input
                    aria-label="초대 코드"
                    aria-describedby="invite-hint"
                    aria-invalid={!!invite.trim() && !code}
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={32}
                    placeholder="코드 붙여넣기"
                    value={invite}
                    onPaste={(e) => {
                      const pasted = inviteCode(e.clipboardData.getData('text'))
                      if (pasted) {
                        e.preventDefault()
                        setInvite(pasted)
                      }
                    }}
                    onChange={(e) => setInvite(inviteCode(e.target.value) || e.target.value)}
                  />
                  <button className="action" type="submit" disabled={busy || !code}>
                    참여
                  </button>
                </div>
                <small id="invite-hint" role="status">
                  {busy
                    ? '연결 중…'
                    : code
                      ? '코드가 준비됐어요. 참여를 눌러 주세요.'
                      : invite.trim()
                        ? '숫자와 A~F로 된 18자 코드를 확인해 주세요.'
                        : '코드 18자 또는 초대 문장을 붙여 넣으세요.'}
                </small>
              </form>
              <p>한 명만 방을 만들고, 다른 한 명은 같은 앱에서 코드로 참여해요.</p>
            </>
          ) : p ? (
            <>
              {p.invite && (
                <div className="invite">
                  <small>한 번만 쓸 수 있는 초대 코드</small>
                  <button
                    aria-label="초대 코드 복사"
                    onClick={() => copyInvite(p.invite, '초대 코드를 복사했어요.')}
                  >
                    <code>{p.invite}</code>
                    {copied === '초대 코드를 복사했어요.' ? <Check size={17} /> : <Copy size={17} />}
                  </button>
                  <button
                    className="invite-message"
                    onClick={() =>
                      copyInvite(inviteMessage(p.invite), '초대 문장을 복사했어요. 상대에게만 보내 주세요.')
                    }
                  >
                    초대 문장 복사
                  </button>
                  <small role="status">{copied || '코드는 연결할 상대에게만 보내 주세요.'}</small>
                </div>
              )}
              {!p.invite && !p.departed && (
                <button className="action" onClick={calendar}>
                  우리 달력에 기록하기
                </button>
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
      <PersonalBackup refresh={d.refreshPersonal} />
    </div>
  )
}
