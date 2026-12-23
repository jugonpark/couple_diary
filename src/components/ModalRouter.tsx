import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import '../journal/photoCard.css'
import { Images, Download, Heart, Gift, Camera, Trash2, X } from 'lucide-react'
import { completed, destinations, goal, type Game } from '../game'
import type { DiaryState } from '../journal/useDiary'
import { animals, defaultProfiles, validProfile, species, type Profiles } from '../pair'
import { artwork } from '../characters/paper'
import { names } from '../day'
import { AlbumArt } from '../art'
import { Diary, CopyMemory, useSnapshots } from '../journal/Diary'
import { LifeBar, Talk, TrailGuide } from '../Life'
import { skies } from '../travel/weather'
import { seasons } from '../garden/gardenLife'
import type { TripController } from '../main'
import { TripMenu } from './HudLayout'

const GrowthBook = lazy(async () => ({
  default: (await import('../GrowthBook')).GrowthBook,
}))
const House = lazy(() => import('../home/House'))
const Shop = lazy(async () => ({
  default: (await import('../shop/Shop')).Shop,
}))
const SharedDay = lazy(async () => ({
  default: (await import('../SharedDay')).SharedDay,
}))
const Keepsake = lazy(async () => ({
  default: (await import('../Keepsake')).Keepsake,
}))
const FlowerStudio = lazy(async () => ({
  default: (await import('../garden/FlowerStudio')).FlowerStudio,
}))
const BenchPortrait = lazy(async () => ({
  default: (await import('../garden/FlowerStudio')).BenchPortrait,
}))
const CampDinnerModal = lazy(async () => ({
  default: (await import('../cooking/CampDinnerUI')).CampDinnerModal,
}))
function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(event) => {
        if (title === '상대 집') event.preventDefault()
        close()
      }}
      data-house={title==='내 집'||title==='커플 집'||title==='상대 집'?true:undefined}
      aria-label={title}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section>
        <div className="modal-heading flex items-center justify-between mb-5">
          <h2>{title}</h2>
          <button className="round" onClick={close} aria-label="닫기">
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  )
}
const PhotoCard = lazy(() => import('../journal/PhotoCard'))

function Album({ game: g, remove, diary }: { game: Game; remove: (id: number) => void; diary: DiaryState }) {
  const photos = useSnapshots(g)
  const [selected, select] = useState<number>()
  const shot = g.photos.find(p => p.id === selected)
  if (shot) return <PhotoCard key={shot.id} image={shot.image} day={shot.day} back={()=>{
    select(undefined)
    requestAnimationFrame(()=>document.getElementById('card-'+shot.id)?.focus())
  }}/>
  return (
    <>
      <div className="daily flex items-center gap-2">
        <Heart size={18} fill="#ff8592" color="#ff8592" />
        오늘의 목표
        <b>
          {Math.min(goal, completed(g).length + g.sessions)} / {goal}
        </b>
        <span>할 일과 집중을 합쳐 {goal}회 달성하면 사진이 남아요.</span>
      </div>
      {!g.photos.length ? (
        <div className="empty text-center">
          <AlbumArt />
          <h3>{g.queue.length ? '추억을 담고 있어요' : '첫 추억을 기다리고 있어요'}</h3>
          <p>
            일일 목표를 달성하거나 다음 여행지에 도착하면
            <br />두 사람의 사진이 여기에 모여요.
          </p>
        </div>
      ) : (
        <div className="gallery">
          {g.photos.map((p, index) => (
            <article key={p.id}>
              <img src={p.image} alt={destinations[p.stage] + '에서의 추억'} />
              <div className="flex items-center justify-between mt-3">
                <h3>{destinations[p.stage]}</h3>
                <div className="photo-tools">
                  <a
                    href={p.image}
                    download={p.day + '-' + destinations[p.stage] + '-' + p.id + '.webp'}
                    aria-label="사진 다운로드"
                  >
                    <Download size={19} />
                  </a>
                  <button
                    aria-label="사진 삭제"
                    onClick={() => {
                      if (
                        confirm(
                          p.day +
                            ' ' +
                            destinations[p.stage] +
                            ' 사진을 삭제할까요? 삭제한 사진은 복구할 수 없어요.',
                        )
                      )
                        remove(p.id)
                    }}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
              <small>
                {p.day} · {p.reason}
              </small>
              <p>
                할 일 {p.tasks.length}개 · 집중 {p.sessions}회{' '}
                {p.seconds > 0
                  ? '(' +
                    [
                      Math.floor(p.seconds / 60) ? Math.floor(p.seconds / 60) + '분' : '',
                      p.seconds % 60 ? (p.seconds % 60) + '초' : '',
                    ]
                      .join(' ')
                      .trim() +
                    ')'
                  : ''}
              </p>
              {p.tasks.length > 0 && <p className="break-words">{p.tasks.join(' · ')}</p>}
              <button id={'card-'+p.id} className="make-card" onClick={()=>select(p.id)}><Images size={18}/>추억 카드 만들기</button>
              <CopyMemory entry={photos[index]} diary={diary} />
            </article>
          ))}
        </div>
      )}
    </>
  )
}

function CastPicker({
  profiles,
  previews,
  save,
}: {
  profiles: Profiles
  previews: string[]
  save: (profiles: Profiles) => void
}) {
  const [ids, choose] = useState(() => profiles.map((p) => p.species))
  const [names, rename] = useState(() => profiles.map(p=>p.nickname))
  const next=defaultProfiles(ids[0],ids[1])
  next.forEach((p,i)=>{p.nickname=names[i].trim()})
  return (
    <div className="journal cast-picker">
      {ids.map((id, i) => (
        <fieldset key={i}>
          <legend>{i === 0 ? '왼쪽 친구' : '오른쪽 친구'}</legend>
          <div className="choose roster">
            {species.map((s, n) => (
              <button
                key={s}
                aria-pressed={s === id}
                onClick={() => {
                  rename(names.map((n,k)=> k===i && n===animals[id]?animals[s]:n))
                  choose(ids.map((v, k) => (k === i ? s : v)))
                }}
              >
                <img src={previews[n] || artwork[s]} alt="" />
                {animals[s]}
              </button>
            ))}
          </div>
          <label>닉네임
            <input maxLength={12} value={names[i]} onChange={e=>rename(names.map((n,k)=>k===i?e.target.value:n))}/>
          </label>
        </fieldset>
      ))}
      <button className="action" disabled={!next.every(validProfile)} onClick={() => save(next)}>
        이 모습으로 여행하기
      </button>
    </div>
  )
}
export function ModalRouter({ trip }: { trip: TripController }) {
  const {
    game,
    place,
    modal,
    setModal,
    campView,
    setCampView,
    islandMap,
    showIslandMap,
    diary,
    base,
    baseTo,
    travel,
    openHouse,
    campDinner,
    stageCulinary,
    together,
    personalCast,
    saveCast,
    pilot,
    nearby,
    portrait,
    chooseFlower,
    flowerNote,
    writeFlowerNote,
    flower,
    enterGarden,
    sender,
    activeCampRole,
    switchCampRole,
    profiles,
    growth,
    revisit,
    pairTab,
    previews,
    openDiary,
    openDay,
    savePortrait,
    give,
    quiet,
    setQuiet,
    record,
    showRecord,
    now,
    mode,
    setMode,
    seasonChoice,
    chooseSeason,
    weatherChoice,
    chooseWeather,
    season,
    weather,
    period,
    world,
    message,
    send,
    saveCampDishToDiary,
    outfits,
    buyFurniture,
    purchase,
    running,
    gift,
    savedGift,
    feelings,
    date,
    done,
    next,
  } = trip
  if (!modal) return null
  function content() {
    if (modal === '함께한 하루')
      return (
        <SharedDay
          rewardPage={trip.rewardPage}
          diary={diary}
          connect={() => openDiary(true)}
          read={(q) => {
            if (q.memory) {
              showRecord({ day: q.day.replaceAll('-', '.'), id: q.memory })
              diary.share(true)
              openDiary()
            }
          }}
          garden={() => {
            setModal(null)
            enterGarden(true)
          }}
          walk={(greeting) => {
            diary.walk(true)
            setModal(null)
            message(greeting ? '둘 다 산책에 들어오면 교감하기에서 별빛 인사를 제안해요.' : '둘 다 산책 중일 때 ‘둘이 한 컷’을 눌러 보세요.')
          }}
        />
      )
    if (modal === '우리 대화') return <Talk d={diary} />
    if (modal === '산책 수첩')
      return (
        <TrailGuide
          d={diary}
          stage={place}
          position={() => world.current?.trailPosition()}
          go={(point) => {
            const ok = world.current?.approach(point) ?? false
            if (ok) {
              baseTo(false)
              setModal(null)
              message('도착하면 산책 수첩에서 발견한 곳을 눌러 보세요.')
            }
            return ok
          }}
        />
      )
    if (modal === '둘만의 집')
      return (
        <Suspense fallback={<p>집에 불을 켜고 있어요…</p>}>
          <TripMenu trip={trip} />
          <LifeBar
            controller={trip}
            map={islandMap}
            show={showIslandMap}
            d={diary}
            trip={travel}
            open={(key) => {
              if (key === 'day') openDay()
              if (key === 'diary') {
                diary.share(!trip.personal)
                openDiary()
              }
              if (key === 'pair') openDiary(true)
              if (key === 'talk') setModal('우리 대화')
              if (key === 'garden') {
                setModal(null)
                enterGarden(!trip.personal)
              }
            }}
          />
          {diary.token && !diary.pair && base && !trip.personal ? (
            <p>{diary.error || '우리 집을 불러오고 있어요…'}</p>
          ) : (
            <House
              key={trip.visitingPartner ? 'guest' : trip.personal ? 'personal' : 'shared'}
              trip={trip}
              visit={(stop) => {
                if (stop === 0) {
                  setModal(null)
                  enterGarden(!trip.personal)
                }
                if (stop === 1) {
                  diary.share(!trip.personal)
                  openDiary()
                }
                if (stop === 2) showIslandMap(true)
              }}
              shop={{
                stars: diary.atHome==='shared' ? diary.pair?.pinkStars??0 : game.stars,
                owned: game.furniture,
                buy: buyFurniture,
              }}
              d={diary}
              profiles={trip.personal ? personalCast : profiles}
              outfits={outfits}
              period={period}
              quiet={quiet}
              running={running}
              now={now}
            />
          )}
        </Suspense>
      )
    if (modal === '기념일 선물')
      return gift ? (
        <Keepsake
          sender={profiles[together ? 1 - together.role : gift.years % 2]}
          gift={gift}
          shared={!!together}
          saved={savedGift}
          read={revisit}
          open={async () => {
            const ok = await diary.keepGift(gift.entry, !!together)
            if (ok && !together && !running) world.current?.play('gift')
            return ok
          }}
        />
      ) : (
        <p>기념일이 지나갔어요. 다음 기념일에 만나요.</p>
      )
    if (modal === '마음 성장일지')
      return (
        <Suspense fallback={<p role="status">추억을 모으고 있어요…</p>}>
          <GrowthBook
            feelings={feelings}
            gift={!!gift}
            showGift={() => setModal('기념일 선물')}
            quiet={quiet}
            toggle={() => {
              try {
                localStorage.setItem('trip-quiet', quiet ? '0' : '1')
              } catch {}
              setQuiet(!quiet)
            }}
            profiles={profiles}
            growth={growth}
            previews={previews}
            read={revisit}
            pair={together}
            running={running}
            play={async (name) => {
              const ok = await date(name)
              if (ok) {
                baseTo(false)
                setModal(null)
              }
              return ok
            }}
          />
        </Suspense>
      )
    if (modal === '바닷가 저녁')
      return (
        <CampDinnerModal
          view={campView}
          setView={setCampView}
          controller={campDinner}
          profiles={profiles}
          activeRole={activeCampRole}
          isPaired={Boolean(diary.pair)}
          onSwitchRole={switchCampRole}
          onNotify={message}
          onDishFinished={(name, cooker) => world.current?.celebrateCampDinner(name, cooker)}
          onSaveToDiary={saveCampDishToDiary}
        />
      )
    if (modal === '꽃바구니')
      return (
        <FlowerStudio
          note={flowerNote}
          write={writeFlowerNote}
          diary={diary}
          room={together}
          role={sender}
          profiles={profiles}
          flower={flower}
          choose={chooseFlower}
          openGarden={() => enterGarden(!!together)}
          closeEnough={nearby.includes('hold') || nearby.includes('portrait')}
          craft={async () =>
            together ? diary.command({ action: 'craft', stage: place }) : diary.flowers('craft')
          }
          give={give}
        />
      )
    if (modal === '벤치 사진')
      return portrait ? (
        <BenchPortrait shot={portrait} save={savePortrait} error={diary.error} />
      ) : (
        <div className="route-note">
          <Camera />
          <p>
            여행지에서 벤치에 다가가 둘이 나란히 앉아 보세요. ‘벤치 사진’을 누르면 다이어리에 남길 수 있어요.
          </p>
          <button
            onClick={() => {
              baseTo(false)
              setModal(null)
              if (!together) world.current?.select(pilot ?? 0)
            }}
          >
            산책하러 가기
          </button>
        </div>
      )
    if (modal === '소포함' && !diary.pair)
      return (
        <div className="route-note">
          <Gift />
          <p>커플로 연결하면 주고받은 소포를 여기에서 확인할 수 있어요.</p>
          <button onClick={() => openDiary(true)}>커플 연결하기</button>
        </div>
      )
    if (modal === '별빛 잡화점' || modal === '소포함')
      return (
        <Shop
          inbox={modal === '소포함'}
          command={diary.command}
          profiles={profiles}
          previews={previews}
          game={game}
          pair={diary.pair}
          purchase={purchase}
          error={diary.error}
        />
      )
    if (modal === '캐릭터 바꾸기')
      return (
        <CastPicker
          profiles={personalCast}
          previews={previews}
          save={(next) => {
            if (saveCast(next)) setModal(null)
          }}
        />
      )
    if (modal === '다이어리')
      return (
        <Diary
          openDay={openDay}
          openAlbum={()=>setModal('사진첩')}
          openHome={() => openHouse(diary.shared)}
          initialRecord={record}
          profiles={profiles}
          diary={diary}
          openGarden={() => enterGarden(diary.shared)}
          game={game}
          close={() => {
            showRecord(null)
            setModal(null)
          }}
          initialTab={pairTab}
          previews={previews}
        />
      )
    if (modal === '사진첩')
      return <Album game={game} diary={diary} remove={(id) => send({ type: 'deletePhoto', id })} />
    return (
      <div className="guide">
        <h3>계절 · {season}</h3>
        <div className="time-pick">
          {(['자동', ...seasons] as const).map((k) => (
            <button
              key={k}
              aria-label={'계절 ' + k}
              aria-pressed={k === seasonChoice}
              onClick={() => chooseSeason(k)}
            >
              {k}
            </button>
          ))}
        </div>
        <h3>날씨 · {weather}</h3>
        <div className="time-pick">
          {(['자동', ...skies] as const).map((k) => (
            <button
              key={k}
              aria-label={'날씨 ' + k}
              aria-pressed={k === weatherChoice}
              onClick={() => chooseWeather(k)}
            >
              {k}
            </button>
          ))}
        </div>
        <p>
          자동 계절은 서울 달력을 따라가요. 게임 속 날씨는 세 시간마다 달라질 수 있어요. 직접 고른 풍경은 내
          화면에만 적용돼요.
        </p>
        <h3>여행지의 시간 · {names[period]}</h3>
        <div className="time-pick">
          {(Object.keys(names) as (keyof typeof names)[]).map((k) => (
            <button key={k} aria-pressed={mode === k} onClick={() => setMode(k)}>
              {names[k]}
            </button>
          ))}
        </div>
        <p>
          자동 모드에서는 기기의 현지 시각을 따라 오전 6시에 낮, 오후 5시에 노을, 오후 8시에 밤으로 바뀌어요.
          미리보기는 새로고침하면 자동으로 돌아와요.
        </p>
        <h3>직접 이동</h3>
        <p>
          친구 얼굴이나 숫자 1·2로 조종할 친구를 선택하세요. 방향키나 WASD로 걷고 Shift를 함께 누르면 달려요.
          바닥을 누르거나 친구를 끌어도 돼요. 자동 또는 Esc로 다시 자유롭게 놀게 할 수 있어요. 집중 중에는
          잠시 책을 읽고, 함께 산책할 때는 내 친구만 움직여요.
        </p>
        <p>
          벤치에 앉거나 풀숲에서 계절 식물을 모아 보세요. 15초 뒤 다시 채집할 수 있어요. 친구 옆에서는 손잡기와
          포옹하기를 골라 보세요. E는 표시된 행동, H는 포옹이에요. 함께 산책할 때는 상대가 수락하면 그
          자리에서 교감해요.
        </p>
        <h3>꽃다발과 벤치 사진</h3>
        <p>
          둘만의 정원에서 화단 번호를 누르거나 직접 걸어간 뒤 E로 씨앗을 심어요. 여섯 화단에서 다른 꽃을 함께
          키울 수 있어요. 짝꿍이 물을 주고 15초 뒤 꽃을 수확하면 달력에 기록돼요.
        </p>
        <p>
          직접 이동에서 꽃 3송이를 모아 꽃바구니를 열고 꽃다발을 만들어요. 친구 옆이나 벤치에서 쪽지와 함께
          선물할 수 있어요. 둘이 나란히 앉으면 벤치 사진을 찍고 한마디를 남겨 보세요. 개인 여행은 내 달력에,
          함께 산책할 때는 우리 달력에 저장해요.
        </p>
        <p>
          친구를 누르면 쓰다듬기, 간식 주기, 인사하기를 할 수 있어요. 하루에 동작별로 한 번, 새 일기를 쓴
          날에도 한 번 친밀도가 올라요. 함께 산책할 때는 내 캐릭터를 눌러 보세요.
        </p>
        <p>
          함께 산책하는 동안 교감하기에서 동작을 제안해 보세요. 상대가 20초 안에 수락하면 시작해요. 둘 중
          누구든 움직이거나 그만하기를 눌러 멈출 수 있어요.
        </p>
        <h3>다음 여행지 · {next}</h3>
        <p>
          추억을 100% 모을 때마다 공원, 한강, 바닷가를 차례로 여행해요. 남은 게이지와 별 조각은 계속 쌓여요.
        </p>
        <p>
          할 일 하나 완료　★ +10　♥ +15%
          <br />
          집중 한 번 완료　★ +30　♥ +25%
        </p>
        <h3>오늘의 추억</h3>
        <p>
          오늘 할 일 {done}개와 집중 {game.sessions}회를 마쳤어요. 합쳐서 {goal}회 달성하면 사진을 찍어요. 새
          여행지에 도착할 때도 사진을 남겨요.
        </p>
        <p>
          자정에는 미완료 할 일만 이월돼요. 내 달력은 이 기기에, 우리 달력은 서버에 저장돼요. 마우스 휠이나
          아래 돋보기 양옆의 버튼으로 확대하고 축소할 수 있어요.
        </p>
      </div>
    )
  }
  return (
    <Modal
      key={modal}
      title={
        modal === '둘만의 집' ? (trip.visitingPartner ? '상대 집' : trip.personal ? '내 집' : '커플 집') :
        modal === '바닷가 저녁'
          ? campView.kind === 'spot'
            ? stageCulinary.modalTitleSpot
            : campView.kind === 'basket'
              ? stageCulinary.modalTitleBasket
              : stageCulinary.modalTitleTable
          : modal
      }
      close={() => {
        if (trip.visitingPartner) return openHouse(false)
        if (modal === '둘만의 집') baseTo(false)
        diary.enterHome(null)
        showRecord(null)
        setModal(null)
      }}
    >
      <Suspense fallback={<p role="status">불러오고 있어요…</p>}>{content()}</Suspense>
      {modal === '둘만의 집' && trip.personal && (
        <div className="visit-return" role="status" aria-live="polite" aria-atomic="true">
          {trip.visitEnded && !trip.visitingPartner && '상대가 집 공개를 잠시 닫아 내 집으로 돌아왔어요.'}
        </div>
      )}
    </Modal>
  )
}
