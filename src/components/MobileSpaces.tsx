import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  BookHeart,
  Compass,
  Palette,
  HouseHeart,
  Lock,
  Hand,
  Shell,
  Star,
  Footprints,
  ChevronRight,
  X,
  Expand,
  Flower2,
  Users,
  Menu,
  Gift,
} from 'lucide-react'
import type { TripController } from '../main'
import { YardEditor, type Decorate, type YardPropAction } from './YardEditor'
import type { YardPropOwner } from '../home/yard'
import type { YardPropItemId } from '../shop/yardCatalog'
import type { YardActionOutcome } from '../shop/pendingYard'
import { moods, traces } from '../spaces'
import {
  Mail,
  CakeSlice,
  Leaf,
  Gem,
  Coffee,
  Moon,
  Heart,
  BriefcaseBusiness,
  Droplets,
  BookOpen,
} from 'lucide-react'
import { keepsakes, publicRoom, partIds, picks, bottleName, type Bottle } from '../spaces'
import type { Home } from '../home/home'
import { ProfileCard, ParcelKey, JourneyList, QuestKey } from './Explorer'
import { PersonalBackup } from '../PersonalBackup.tsx'
import { Talk, CoupleKey } from './Couple'
import { deviceKey } from '../account'

import { BookTitle, BookDock, NameEditor, TodayCard } from './BookHome'
import HomeDoorControl from './HomeDoorControl'
import { SkyKey } from './SkyBook'
export function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      className="space-shade"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="sheet-wrap">
        <div className="sheet-friends" aria-hidden="true">
          <i />
          <i />
        </div>
        <div className="space-sheet" aria-label={title}>
          <div className="space-caption">
            <strong>{title}</strong>
            <button className="m-icon" aria-label="접기" onClick={close}>
              <X />
            </button>
          </div>
          {children}
        </div>
      </div>
    </dialog>
  )
}
function BottleCard({ parts }: { parts: Bottle }) {
  const [base, top] = parts
  const name = bottleName(parts)
  if (base === null || top === null || !name) return null
  const colors = ['#ef8979', '#49b7b3', '#efbd55']
  return (
    <div className="bottle-card">
      <svg width="84" height="88" viewBox="0 0 84 88" aria-hidden="true">
        <ellipse cx="42" cy="78" rx="30" ry="5" fill="#9e5b3730" />
        <g strokeLinejoin="round" strokeWidth="2">
          <path
            d="M32 20v8C8 38 9 72 26 76Q42 80 58 76C75 72 76 38 52 28V20Z"
            fill="#e2f9ef"
            stroke="#81b7ae"
          />
          <path d="M19 57Q30 50 41 56T65 53Q67 74 54 74H30Q19 74 19 57Z" fill={colors[base]} />
          <rect x="32" y="9" width="20" height="13" rx="4" fill="#d4955d" stroke="#a46b45" />
          <rect x="28" y="18" width="28" height="6" rx="3" fill="#fffdf4" stroke="#81b7ae" />
          <path d="M23 50Q24 42 30 39" stroke="white" strokeLinecap="round" strokeWidth="4" />
          {base === 0 ? (
            <path d="M41 65Q22 50 35 50Q41 41 46 49Q61 49 45 65Z" fill="#ffe9d0" stroke="#c97259" />
          ) : base === 1 ? (
            <path d="M32 61L38 49L51 52L55 64L41 70Z" fill="#abebdf" stroke="#218e91" />
          ) : (
            <path
              d="M42 46L46 54L56 55L49 62L51 71L42 66L33 71L35 62L28 55L38 54Z"
              fill="#fff5bb"
              stroke="#da9236"
            />
          )}
          {top === 0 ? (
            <g fill="#f19a9d" stroke="#c96575">
              <path d="M42 28Q16 9 25 36L42 30Q66 44 60 21Z" />
              <circle cx="42" cy="28" r="5" fill="#fffaf0" />
            </g>
          ) : top === 1 ? (
            <g transform="rotate(15 51 31)" stroke="#b8784e">
              <rect x="37" y="21" width="30" height="20" rx="3" fill="#ffedc6" />
              <path d="M37 22L52 33L67 22" fill="none" />
            </g>
          ) : (
            <g transform="translate(50 8)">
              <path d="M0 31L4 9H14L18 31Z" fill="white" stroke="#5c8599" />
              <path d="M3 16H15L16 22H2ZM0 9L9 1L18 9Z" fill="#dc695f" />
              <rect x="7" y="10" width="4" height="5" fill="#ffc64a" />
            </g>
          )}
        </g>
      </svg>
      <div>
        <small>둘이 만든 바다 유리병</small>
        <strong>{name}</strong>
        <p>
          {picks[0][base]} · {picks[1][top]}
        </p>
      </div>
    </div>
  )
}
function DiaryKey({ trip }: { trip: TripController }) {
  return (
    <button
      className="m-icon"
      aria-label="내 다이어리"
      onClick={() => {
        trip.diary.share(false)
        trip.openDiary()
      }}
    >
      <BookHeart />
    </button>
  )
}
function MenuKey({home=false}:{home?:boolean}) {
  return (
    <button className="m-icon" aria-label={home ? "메뉴" : "전체 메뉴"} popoverTarget="trip-menu">
      <Menu />
    </button>
  )
}
export function HomeBar({
  trip,
  home,
  outside,
  guest,
  visit,
  back,
  stroll,
  edit,
  expand,
  decorate,
  onYardProp,
  onBuyYardProp,
  onExpandIsland,
  onRefreshYard,
  yardStars,
  canBuyYard,
  yardAccountId,
  yardRoomId,
  yardOwner,
  exhibit,
  tools,
  toggle,
  disabled,
}: {
  trip: TripController
  home: Home
  outside: boolean
  guest: boolean
  visit: () => void
  back: () => void
  stroll: () => void
  edit: () => void
  expand?: () => void
  exhibit: () => void
  decorate: Decorate
  onYardProp?: YardPropAction
  onBuyYardProp?: (item: YardPropItemId, requestId: string) => Promise<YardActionOutcome>
  onExpandIsland?: (targetTier: 2 | 3, requestId: string) => Promise<YardActionOutcome>
  onRefreshYard?: () => Promise<boolean>
  yardStars?: number
  canBuyYard?: boolean
  yardAccountId?: string | null
  yardRoomId?: string | null
  yardOwner?: YardPropOwner
  tools: boolean
  toggle: () => void
  disabled: boolean
}) {
  const { diary: d } = trip,
    p = d.pair,
    s = p?.spaces
  const [sheet, show] = useState<'yard' | 'home' | 'inbox' | 'mood' | 'quests' | 'travel' | 'bottle' | null>(null)
  const [chat, setChat] = useState(false)
  const [writing, write] = useState(false)
  const [note, setNote] = useState('')
  const [gift, pickGift] = useState(0)
  const [sent, markSent] = useState(false)
  const [waved, wave] = useState(false)
  const [busy, wait] = useState(false)
  const linked = !!p && !p.invite && !p.departed
  const arrivals = s?.arrivals ?? []
  const unread = arrivals.filter((a) => !a.seen).length
  const moodIcons = [Coffee, Moon, Heart, BriefcaseBusiness]
  const partner = moods[s?.partnerMood ?? -1]
  const bottle = s?.bottle && bottleName(s.bottle)
  const travel = () => show('travel')
  async function action(space: import('../spaces').SpaceAction, ok?: () => void) {
    if (busy) return
    wait(true)
    try {
      if (await d.command({ action: 'space', space })) ok?.()
    } finally {
      wait(false)
    }
  }
  if (guest && p)
    return (
      <>
        <div className="space-top">
          <div className="space-name">
            <small>방문 중 · 구경하는 중</small>
            <span className="visit-title">
              <bdi>{p.profiles[1 - p.role].nickname}</bdi><span>의 집</span>
            </span>
          </div>
          <span className="space-lock">
            <Lock size={16} />
            읽기 전용
          </span>
        </div>
        <div className="space-dock">
          <HomeDoorControl
            zone={outside ? 'outdoor' : 'indoor'}
            room="living"
            scope="visit"
            busy={disabled}
            onDoor={stroll}
            onReturnHome={back}
          />
        </div>
      </>
    )
  return (
    <>
      <div className="space-top">
        {outside && (
          <button className="m-icon" aria-label="내 집으로" onClick={back}>
            <ArrowLeft />
          </button>
        )}
        {outside ? (
          <div className="space-name">
            <small>외출 · 집 앞</small>집 앞 마당
          </div>
        ) : (
          <button
            aria-label={'별빛 잡화점 열기 · 별 조각 ' + trip.game.stars}
            className="m-secondary star-key"
            onClick={() => trip.setModal('별빛 잡화점')}
          >
            <Star fill="#f4ce83" />
            {trip.game.stars.toLocaleString('ko-KR', { notation: 'compact' })}
          </button>
        )}
        {!outside && <CoupleKey d={d} compact open={() => setChat(true)} />}
        {!outside && <ParcelKey trip={trip} />}
        {!outside && trip.personal && (!!s?.mail?.length || arrivals.length > 0) && (
          <button
            className="m-icon inbox-key"
            aria-label="받은 편지"
            onClick={() => {
              show('inbox')
              if (unread) void action({ kind: 'seen', through: arrivals[0].id })
            }}
          >
            <Mail />
            {unread > 0 && <span className="mail-count">{unread}</span>}
          </button>
        )}
        {outside && (
          <>
            <DiaryKey trip={trip} />
            <button className="m-secondary travel-gate" aria-label="여행 떠나기" onClick={travel}>
              <Compass size={17} />
              여행 <ChevronRight size={16} />
            </button>
          </>
        )}
        <MenuKey home />
      </div>
      {!outside && <div className="book-wash" aria-hidden />}
      {!outside && <BookTitle trip={trip} profile={() => show('mood')} />}
      {!outside && !trip.personal && s && bottle && (
        <button
          className="m-secondary bottle-shelf-pill"
          aria-label={'공동 기념품 · ' + bottle}
          onClick={() => show('bottle')}
        >
          <Shell size={16} />
          <span>{bottle}</span>
          <ChevronRight size={15} />
        </button>
      )}
      {chat && linked && (
        <Sheet title="우리 대화" close={() => setChat(false)}>
          <Talk d={d} />
        </Sheet>
      )}
      <div className="space-dock">
        {outside && <CoupleKey d={d} compact open={() => setChat(true)} />}
        {outside ? (
          <>
            <button className="m-primary" onClick={() => show('yard')}>
              <Flower2 />
              마당 꾸미기
            </button>
            <button
              className="m-secondary"
              disabled={!!trip.visitReason || busy}
              title={s?.guestRoom ? '방문하기' : '상대방의 공개 동의가 필요해요'}
              onClick={() => {
                write(false)
                wave(false)
                void action({ kind: 'visit' }, visit)
              }}
            >
              {s?.guestRoom ? <Users /> : <Lock />}상대 공간 방문
            </button>
          </>
        ) : (
          <BookDock
            trip={trip}
            profile={() => show('mood')}
            quests={() => show('quests')}
            travel={travel}
            edit={() => show('home')}
            stroll={stroll}
            disabled={disabled}
            chat={() => setChat(true)}
          />
        )}
      </div>
      {sheet && (
        <Sheet
          title={
            sheet === 'travel' ? '여행지 고르기' : sheet === 'quests'
              ? '오늘'
              : sheet === 'mood'
                ? '내 프로필'
                : sheet === 'inbox'
                  ? '다녀간 흔적'
                  : sheet === 'yard'
                    ? '마당 꾸미기'
                    : sheet === 'bottle'
                      ? '우리 공동 기념품'
                      : '집 꾸미기'
          }
          close={() => show(null)}
        >
          {sheet === 'travel' ? <JourneyList trip={trip} /> : sheet === 'quests' ? (
            <>
              <TodayCard trip={trip} />
              <h3 className="book-routes">여행 지도</h3>
              <JourneyList trip={trip} />
              {linked && (
                <button className="m-secondary" onClick={trip.openRewards}>
                  <Gift />
                  여행 여권 · 등대섬
                  <ChevronRight />
                </button>
              )}
            </>
          ) : sheet === 'mood' ? (
            <>
              <ProfileCard trip={trip} />
              <PersonalBackup refresh={d.refreshPersonal} />
              <NameEditor key={p?.role ?? 'solo'} trip={trip} />
              <button className="m-secondary" onClick={() => trip.setModal('별빛 잡화점')}>
                <Star />
                별빛 잡화점 · 내 옷장
                <ChevronRight />
              </button>
              <SkyKey diary={d} spot="profile" />
              {linked && (
                <button className="m-secondary" onClick={trip.openRewards}>
                  <Gift />
                  커플 퀘스트 · 출석과 해금
                  <ChevronRight />
                </button>
              )}
              <button
                className="m-secondary"
                onClick={() => (p ? trip.openDiary(true) : trip.setModal('캐릭터 바꾸기'))}
              >
                캐릭터 · 프로필 설정
                <ChevronRight />
              </button>
              {linked && (
                <>
                  <p>{partner ? '짝꿍은 지금 ‘' + partner + '’' : '지금 내 마음을 골라 짝꿍에게 알려요.'}</p>
                  <div className="yard-choices">
                    {moods.map((label, i) => {
                      const Icon = moodIcons[i]
                      return (
                        <button
                          key={label}
                          className="m-secondary"
                          aria-pressed={s?.mood === i}
                          disabled={busy}
                          onClick={() => action({ kind: 'mood', value: i }, () => show(null))}
                        >
                          <Icon />
                          {label}
                        </button>
                      )
                    })}
                  </div>
                  <button
                    className="m-secondary"
                    disabled={busy}
                    onClick={() => action({ kind: 'mood', value: -1 }, () => show(null))}
                  >
                    상태 지우기
                  </button>
                </>
              )}
            </>
          ) : sheet === 'inbox' ? (
            <div className="letter-box">
              {arrivals.map((a) => {
                const Icon = { diary: BookOpen, water: Droplets, mail: Mail, greet: Hand, bottle: Shell }[
                  a.kind
                ]
                return (
                  <div key={a.id} className="trace-row">
                    <Icon size={19} />
                    <div>
                      {traces[a.kind]}
                      <time>{new Date(a.sent).toLocaleString('ko-KR')}</time>
                    </div>
                  </div>
                )
              })}
              {!!s?.mail?.length && <p>최근 받은 편지 {s.mail.length}통</p>}
              {s?.mail?.map((m, i) => {
                const Icon = [Leaf, CakeSlice, Gem][m.gift]
                return (
                  <article key={i}>
                    <strong>
                      <Icon size={20} />
                      {keepsakes[m.gift]}
                    </strong>
                    <time>{new Date(m.sent).toLocaleString('ko-KR')}</time>
                    <p>{m.text}</p>
                  </article>
                )
              })}
            </div>
          ) : sheet === 'yard' ? (
            <>
              <YardEditor
                home={home}
                decorate={decorate}
                onYardProp={onYardProp}
                onBuyProp={onBuyYardProp}
                onExpandIsland={onExpandIsland}
                onRefreshYard={onRefreshYard}
                stars={yardStars}
                canPurchase={canBuyYard}
                accountId={yardAccountId}
                roomId={yardRoomId}
                owner={yardOwner}
                disabled={disabled}
              />
              <button
                className="m-secondary"
                onClick={() => {
                  show(null)
                  toggle()
                }}
              >
                산책길 · 정원 · 선착장
              </button>
            </>
          ) : sheet === 'bottle' ? (
            <>
              {s && bottle ? (
                <BottleCard parts={s.bottle} />
              ) : (
                <p className="cozy-note">바닷가에서 둘이 함께 유리병을 완성하면 이곳에 전시돼요.</p>
              )}
              <button
                className="m-secondary"
                disabled={disabled}
                onClick={() => {
                  show(null)
                  exhibit()
                }}
              >
                <Gift />
                사진 액자 · 기념품 선반 관리
              </button>
            </>
          ) : (
            <>
              <button className="m-secondary" onClick={edit}>
                <Palette />
                실내 가구 배치 · 벽지 · 상점
              </button>
              {!home.expanded && expand ? (
                <button
                  className="m-secondary"
                  disabled={disabled}
                  onClick={() => {
                    show(null)
                    expand()
                  }}
                >
                  <Expand />
                  방 3개로 넓히기 (거실·침실·주방 · 무료)
                </button>
              ) : (
                <p className="cozy-note">방 확장 완료 · 상단 방 버튼으로 거실·침실·주방을 오가요.</p>
              )}
              <button
                className="m-secondary"
                disabled={disabled}
                onClick={() => {
                  show(null)
                  stroll()
                }}
              >
                <Leaf />
                마당으로 나가 꾸미기
              </button>
              <button
                className="m-secondary"
                disabled={disabled}
                onClick={() => {
                  show(null)
                  exhibit()
                }}
              >
                <Gift />
                사진 액자 · 기념품 선반
              </button>
              <button
                className="m-secondary"
                onClick={() => {
                  show(null)
                  toggle()
                }}
              >
                {tools ? '간단히 보기' : '캐릭터 · 요리 · 생활 동작'}
              </button>
              <button
                className="m-secondary"
                onClick={() => trip.openHouse(trip.personal)}
              >
                {trip.personal ? '커플 집으로' : '내 집으로'}
              </button>
              <button
                className="m-secondary"
                onClick={() => {
                  d.share(true)
                  trip.openDiary(true)
                }}
              >
                <Users />
                커플 공간
              </button>
              {trip.personal && (
                <>
                  <strong className="publish-badge" data-public={!!s?.published}>
                    공간 공개 · {s?.published ? '공개 중' : '비공개'}
                  </strong>
                  <p>연결한 상대에게 현재 가구와 벽지, 마당만 공개해요. 변경 후 다시 게시할 수 있어요.</p>
                  <button
                    className="m-secondary"
                    disabled={!linked || busy}
                    onClick={() => action({ kind: 'publish', view: publicRoom(home) })}
                  >
                    {s?.published ? '공개 배치 업데이트' : '내 집 공개하기'}
                  </button>
                  {s?.published && (
                    <button className="m-secondary" disabled={busy} onClick={() => action({ kind: 'hide' })}>
                      공개 취소
                    </button>
                  )}
                  {!!s?.greeting && (
                    <p>상대가 인사를 남겼어요 · {new Date(s.greeting).toLocaleString('ko-KR')}</p>
                  )}
                </>
              )}
              <strong>{home.display?.stored.includes('bottle') ? '보관 중인 기념품' : '공동 선반'}</strong>
              {s && bottle ? (
                <BottleCard parts={s.bottle} />
              ) : (
                <p className="cozy-note">
                  둘의 첫 기념품을 기다리고 있어요. 바닷가에서 유리병을 함께 만들어 봐요.
                </p>
              )}
            </>
          )}
          {d.error && <p role="alert">{d.error}</p>}
        </Sheet>
      )}
    </>
  )
}

const draftKey = () => deviceKey('trip-beach-draft-v1')
function readDraft(): Bottle {
  try {
    const value = JSON.parse(localStorage.getItem(draftKey()) ?? 'null')
    if (Array.isArray(value) && value.length === 2) return value as Bottle
  } catch {}
  return [null, null]
}
export function TravelBar({ trip }: { trip: TripController }) {
  const [chat, setChat] = useState(false)
  const [open, show] = useState(false)
  const [draft, setDraft] = useState(readDraft)
  const [busy, wait] = useState(false)
  const { diary: d, place } = trip,
    p = d.pair,
    linked = !!p && !p.invite && !p.departed
  const role = p?.role ?? 0
  const bottle = linked ? (p.spaces?.bottle ?? [null, null]) : draft
  const name = bottleName(bottle)
  const home = () => {
    // Always return to personal indoor living room after travel without mutating stored steps.
    trip.openHouse(false)
  }
  async function pick(value: number) {
    wait(true)
    try {
      if (linked) await d.command({ action: 'souvenirPick', spotId: 'beach', pick: partIds[role][value] })
      else {
        const next: Bottle = [null, null]
        next[role] = value
        localStorage.setItem(draftKey(), JSON.stringify(next))
        setDraft(next)
      }
    } catch {
      d.setError('저장 공간을 확인해 주세요.')
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <div className="space-top">
        <button className="m-icon" aria-label="내 집으로" onClick={home}>
          <ArrowLeft />
        </button>
        {['공원', '한강', '바닷가'].map((n, i) => (
          <button
            key={n}
            className="m-secondary dest"
            aria-pressed={place === i}
            onClick={() => trip.travel(i)}
          >
            {n}
          </button>
        ))}
        <DiaryKey trip={trip} />
        <MenuKey />
      </div>
      {chat && linked && (
        <Sheet title="우리 대화" close={() => setChat(false)}>
          <Talk d={d} />
        </Sheet>
      )}
      <div className="space-dock">
        <CoupleKey d={d} compact open={() => setChat(true)} />
        <QuestKey trip={trip} />
        {place === 2 ? (
          <button className="m-primary" onClick={() => show(true)}>
            <Shell />
            {name ? '기념품 확인' : '기념품 내 몫 고르기'}
          </button>
        ) : (
          <button className="m-primary" onClick={() => trip.setModal('산책 수첩')}>
            <Compass />
            산책 수첩
          </button>
        )}
        <button className="m-secondary" onClick={home}>
          <HouseHeart />
          집으로
        </button>
        <button
          className="m-icon"
          aria-label="이동 방향과 주변 행동 선택"
          title="이동 방향과 주변 행동 선택"
          aria-controls="near-travel"
          popoverTarget="near-travel"
          disabled={!trip.nearby.length && trip.pilot === null}
        >
          <Footprints />
        </button>
      </div>
      {open && (
        <Sheet title="둘이 만든 바다 유리병" close={() => show(false)}>
          {name ? (
            <BottleCard parts={bottle} />
          ) : (
            <strong>{role === 0 ? '유리병에 담을 재료' : '유리병을 꾸밀 장식'}</strong>
          )}
          <p>
            {bottle
              .map((v, i) => (v === null ? (i === role ? '내 선택' : '상대 선택 대기') : picks[i][v]))
              .join('  +  ')}
          </p>
          {bottle[role] === null || !linked
            ? picks[role].map((label, i) => (
                <button
                  className="m-secondary"
                  key={label}
                  disabled={busy}
                  aria-pressed={bottle[role] === i}
                  onClick={() => pick(i)}
                >
                  <Gift />
                  {label}
                </button>
              ))
            : null}
          <p>
            {!linked
              ? '이 기기에 임시 저장해요. 커플 연결 후 내 역할에 맞춰 확정해 주세요.'
              : name
                ? '내 집 공동 선반에 놓였어요.'
                : bottle[role] !== null
                  ? '내 몫을 남겼어요. 상대가 나중에 완성할 수 있어요.'
                  : '한 번 고르면 바꿀 수 없어요. 상대가 먼저 선택해도 괜찮아요.'}
          </p>
          {d.error && <p role="alert">{d.error}</p>}
        </Sheet>
      )}
    </>
  )
}
