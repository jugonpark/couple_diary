# 프로그램 전체 흐름도 및 작동 시스템 분석

> **2026-12-18 로컬 DB 전환** 이 PC에서는 PostgreSQL 18을 사용한다. [전용 서버 시작과 백업·복원 방법](POSTGRES.md)을 먼저 확인한다. 아래 SQLite 설명은 기존 설치와 호환 시험에 해당한다.

> 대상 프로젝트: **우리의 작은 여행 (`our-little-trip`)** — 커플 산책·다이어리 3D 웹 게임  
> 기술 스택: React 19 · TypeScript · Vite 7 · Tailwind CSS 4 · Three.js 0.180 · Node.js HTTP/WebSocket(`ws`) · SQLite(`node:sqlite`)

---

## 1. 시스템 전체 아키텍처 개요

이 애플리케이션은 **단일 클라이언트(React UI + Three.js WebGL 3D 엔진)** 와 **선택적 커플 동기화 서버(Node HTTP + WebSocket + SQLite)** 로 구성됩니다.

- **솔로 모드**: 서버 연결 없이 브라우저 `localStorage`(`deviceKey` 기반 분리)만으로 집·정원·여행·다이어리·상점·옷장 등 모든 기능을 독립 실행합니다.
- **커플(페어) 모드**: 계정 로그인 및 초대 코드로 1:1 방(`rooms`)에 연결되면, HTTP API(`/api/pair`, `/api/space`, `/api/photo/*`)로 상태를 영속화하고 WebSocket(`/api/live`)으로 이동·교감·요리·다이어리 변경을 실시간 동기화합니다.

```mermaid
flowchart TB
  subgraph Client["클라이언트 (Browser · Vite SPA)"]
    UI["React UI 계층\nmain.tsx · BookHome · MobileSpaces\nHudLayout · ModalRouter"]
    State["상태 및 도메인 로직\ngame.ts · Diary.tsx · campDinnerSync.ts\nfeelings.ts · growth.ts · wardrobe.ts"]
    Local["로컬 저장소\nlocalStorage (deviceKey)"]

    subgraph Scenes["Three.js 3D 씬 엔진"]
      Travel["여행 월드\nworld.ts · island.ts · campScene.ts"]
      House["우리 집\nHouse.tsx · homeScene.ts"]
      Garden["정원\nGardenWalk.tsx · gardenScene.ts"]
      Museum["박물관 / 등대섬\nmuseumScene.ts · lighthouse.ts"]
    end

    Char["캐릭터 렌더링·애니메이션 파이프라인\npaper.ts · travelFeet.ts · handStride.ts\ntalkGaze.ts · dialogueArt.ts · characterLife.ts · idleTogether.ts"]
  end

  subgraph Server["서버 (Node.js · server/start.ts)"]
    HTTP["HTTP API\n/api/account · /api/pair\n/api/space · /api/photo/:id"]
    WS["WebSocket 브로커\n/api/live"]
    Core["비즈니스·권한 엔진\nserver/online.ts · server/pair.ts\nserver/accounts.ts · server/spaces.ts · server/personalSpace.ts"]
    DB[("SQLite DB\npair.sqlite (WAL)\n+ photoStorage")]
  end

  UI <--> State
  State <--> Local
  UI <--> Scenes
  State <--> Scenes
  Scenes --> Char
  State <--"HTTP POST/GET"--> HTTP
  State <--"실시간 이벤트 Push"--> WS
  HTTP --> Core
  WS --> Core
  Core <--> DB
```

---

## 2. 앱 부팅 및 메인 실행 흐름도

앱 진입 시 `src/main.tsx`의 `useTrip()` 훅이 전체 앱의 중심 컨트롤러 역할을 수행하며, 로컬 게임 상태(`game.ts`), 다이어리·커플 동기화 상태(`useDiary`), 협동 요리 상태(`useCampDinner`), 3D 캔버스 인스턴스(`startWorld`)를 하나로 조율합니다.

```mermaid
flowchart TD
  Start["index.html 로드 → src/main.tsx 실행"] --> Boot["account.ts bootstrap()\n기기 키/세션 초기화"]
  Boot --> LoadLocal["game.ts restore()\nlocalStorage에서 루틴·재화·옷장·사진 복원"]
  LoadLocal --> LoadCast["loadCast()\n캐릭터 종(bear/raccoon/rabbit/cat) 및 닉네임 복원"]
  LoadCast --> DiaryHook["useDiary() 초기화\n커플 계정/방 연결 시 /api/pair + /api/live WebSocket 연결"]
  DiaryHook --> Layout{"화면 폭 판별\n<= 760px ?"}
  Layout -- "모바일 (390px 등)" --> MobileUI["BookHome / MobileSpaces\n그림책 5탭 홈 & 상하단 컴팩트 바"]
  Layout -- "데스크톱" --> DesktopUI["HudLayout\n상단/하단 플로팅 HUD & 전체 메뉴"]

  MobileUI --> SpaceSwitch["활성 공간 선택\n(기본: 둘만의 집 / #travel 시 여행지)"]
  DesktopUI --> SpaceSwitch

  SpaceSwitch --> S1["둘만의 집\nHouse.tsx + homeScene.ts"]
  SpaceSwitch --> S2["정원\nGardenWalk.tsx + gardenScene.ts"]
  SpaceSwitch --> S3["여행지 (공원·한강·바닷가)\nworld.ts (상시 마운트 캔버스)"]
  SpaceSwitch --> S4["박물관 / 별빛 등대섬\nMuseum.tsx / BeaconTrip.tsx"]
  SpaceSwitch --> S5["모달·시트 라우터\nModalRouter.tsx\n(다이어리·사진첩·상점·성장일지·산책수첩 등)"]
```

---

## 3. 공간 및 화면 내비게이션 구조

| 공간 / 화면 | 핵심 컴포넌트 및 3D 엔진 | 주요 기능 |
|---|---|---|
| **우리 집 (기본 시작)** | `House.tsx`, `homeScene.ts`, `houseWalk.ts`, `interior.ts`, `bedtime.ts`, `houseRadio.ts` | 거실·침실 이동, 가구 배치·상호작용(소파/침대/식사/라디오), 공동 액자(`display.ts`), 상대 집 방문(구경 전용) |
| **정원 (마당)** | `GardenWalk.tsx`, `gardenScene.ts`, `garden.ts`, `gardenLife.ts`, `gardenShop.ts`, `gardenVisit.ts`, `yard.ts` | 6개 화단 꽃 재배·수확, 정원 소품 배치, 사계절 변화, 정원 데이트 초대 |
| **여행지 3곳** (`공원` / `한강` / `바닷가`) | `world.ts`, `island.ts`, `shore.ts`, `trails.ts`, `campScene.ts`, `campDinner.ts` | 직접 걷기·손잡고 산책, 채집 표지/산책 수첩, 교감 동작 11종, 협동 요리, 바닷가 유리병 기념품, 낚시(`angling.ts`) |
| **박물관 / 수족관** | `components/Museum.tsx`, `museumScene.ts`, `museum.ts`, `wildlife.ts`, `insects.ts` | 낚시·곤충·자연 도감 전시 및 수족관 먹이 주기 |
| **별빛 등대섬 / 밤하늘** | `components/BeaconTrip.tsx`, `lighthouse.ts`, `components/SkyWatch.tsx`, `skyEvents.ts`, `starAtlas.ts`, `skyLamp.ts` | 천체 관측, 별자리 수집, 무드등, 별빛 편지 |
| **기록·성장·커플 관리** | `Diary.tsx`, `SharedDay.tsx`, `GrowthBook.tsx`, `Shop.tsx`, `FlowerStudio.tsx`, `ParcelDesk.tsx`, `Keepsake.tsx`, `AccountPanel.tsx` | 개인/공유 일기·약속·사진, 감정 답장, 오늘의 미션, 마음 성장일지, 별빛 잡화점/옷장, 꽃다발 제작, 소포함 |

---

## 4. 3D 여행 월드 프레임 파이프라인 (`src/travel/world.ts`)

`startWorld()`는 `requestAnimationFrame` 루프 안에서 매 프레임 아래 순서로 시뮬레이션과 렌더링을 수행합니다.

```mermaid
flowchart LR
  Input["1. 입력·이동 처리\nmovement.ts · handWalk.ts\n키보드/터치/클릭 목표 갱신"]
  --> State["2. 상태·교감 계산\nmoments.ts · affection.ts\nidleTogether.ts · nearby.ts"]
  --> Env["3. 환경·시간·조명\nday.ts · weather.ts · lighting.ts\nislandWash(D3) · islandMotion(D5)\ngroundEffects(D6) · islandLight(D7)"]
  --> Rig["4. 캐릭터 연출\npaper.ts\ntravelFeet(D8) · handStride\ntalkGaze(D9) · dialogueArt\ncharacterLife"]
  --> Gear["5. 소품·그림자·투영\naccessories.ts · poseFit.ts\n접지 그림자 · 말풍선/버튼 좌표"]
  --> Cam["6. 카메라·렌더링\nexploreCamera.ts\nThree.js OrthographicCamera\nWebGLRenderer.render()"]
```

### 환경 연출 단계별 모듈 구성 (D3 ~ D9)
- **D3 · 지면/물가 (`islandWash.ts`, `shore.ts`)**: 섬 좌표 기준 수채화·펠트 질감 지면/수면 텍스처 생성 및 씬 종료 시 해제.
- **D4 · 여행지 표지·소품 (`island.ts`, `trails.ts`)**: 공원(야생화·호랑나비·등불), 한강(하트 강돌·종이배·망원경·돗자리), 바닷가(소라·바다 유리·등대·텐트) 인스턴스 메시 배치.
- **D5 · 바람과 생물 (`islandMotion.ts`)**: 나무 흔들림, 텐트 천 변형, 한강 오리 경로·물결, 나비 착지, 등대 회전(24초 주기).
- **D6 · 발자국과 빗방울 (`groundEffects.ts`)**: 모래·눈밭 좌우 교대 발자국(5초 페이드, 우천 시 1.6초 소멸), 해안선 맞춤 강수 및 물결 링.
- **D7 · 시간대별 빛 (`islandLight.ts`, `lighting.ts`)**: 낮 수관 그늘, 노을/달빛 수면 반사, 맑은 밤 별빛 및 반딧불이.
- **D8 · 발 접지 (`travelFeet.ts`, `handStride.ts`)**: `stroll` 원화의 양발을 월드 좌표에 고정하고 반대발을 들어 올림(한강 돗자리 윗면 `y = 0.043`, 지면 `y = 0`), 접지 그림자·발자국을 실제 발 위치와 일치시킴.
- **D9 · 시선·감정 표현 (`talkGaze.ts`, `dialogueArt.ts`, `characterLife.ts`, `idleTogether.ts`)**: 대화 중 상대 방향 자연 시선(저진폭 변화), 비동기 짧은 눈 깜빡임, 듣는 쪽 턴당 1회 가벼운 끄덕임, 대사 리듬 입 모양·어깨/고개 표현, 휴식 시 자율 교감.

---

## 5. 캐릭터 렌더링 및 애니메이션 내부 작동 (`src/characters/paper.ts`)

캐릭터는 2D 그림책 일러스트(`bear`, `raccoon`, `rabbit`, `cat`)를 Three.js 3D 공간의 직교 빌보드 메시 위에 올려, **정점 변형(Vertex Deformation)** 과 **커스텀 프래그먼트 셰이더(Fragment Shader)** 를 결합해 생동감 있게 구동합니다.

```mermaid
flowchart TD
  Assets["원화 자산 로드\nposeLibrary() : 기본 컷아웃 + stroll/affection/embrace/cozy/dining/talk0/kiss0/dialogue"]
  --> Select["프레임 선택\nstroll(걷기) > joint(합본 교감) > gesture > dining/sofa > 개별 포즈 > 기본 컷아웃"]

  Select --> GeoBranch{"메시 지오메트리 선택"}
  GeoBranch -- "걷기 (stroll)" --> FeetRig["strideRig(handStride.ts)\n+ travelFeet.place(D8 발 고정)"]
  GeoBranch -- "합본 대화 (talk0/kiss0)" --> JointPlane["jointPlane (6x20)\n좌/우 캐릭터 독립 머리 이동·끄덕임\n발바닥 정점 고정"]
  GeoBranch -- "개별 대화/이동/표정" --> SoloPlane["plane (1x20)\nheadLead + talkHead + nod + dialogueShift\n발바닥 정점 고정"]
  GeoBranch -- "정지 기본" --> OrigPlane["original PlaneGeometry"]

  Select --> Shader["커스텀 Fragment Shader\nartBounds 기준 정규화 좌표(local)"]
  Shader --> Eye1["eyes / blink / look\n(1번 또는 좌측 캐릭터 눈 깜빡임·시선 이동)"]
  Shader --> Eye2["eyes2 / blink2 / look2\n(합본 대화 우측 캐릭터 독립 눈 깜빡임·시선)"]

  FeetRig --> Transform["cutout 스케일(호흡/바운스) · 기울기(lean)\n+ sockets(hat/face/neck/back/hands) 갱신"]
  JointPlane --> Transform
  SoloPlane --> Transform
  OrigPlane --> Transform
  Transform --> Acc["accessories.ts\n모자·안경·소품이 poseFit.ts 랜드마크를 추적"]
```

- **동작 줄이기(`prefers-reduced-motion: reduce`)**: `world.ts`, `paper.ts`, `talkGaze.ts`, `islandMotion.ts`, `groundEffects.ts`, `islandLight.ts`, `characterLife.ts` 전역에서 감지하여 반복 흔들림·깜빡임·끄덕임·발자국/빗방울·환경 모션을 자동으로 억제하거나 정적 상태로 전환합니다.

---

## 6. 핵심 게임플레이 데이터 흐름

1. **일일 루틴 & 여행 진행 (`src/game.ts`)**
   - 할 일 체크(`+10 별`, 게이지 `+15`) / 25분 집중 타이머 완료(`+30 별`, 게이지 `+25`) → 게이지가 차면 다음 여행지 해금 및 스냅샷 큐(`queue`) 생성 → `world.ts`가 `snapshot()`으로 WebP 추억 사진 촬영 → 사진첩 저장.
2. **다이어리·감정·성장 (`Diary.tsx`, `reflections.ts`, `feelings.ts`, `growth.ts`, `remember.ts`)**
   - 사용자가 `일기` / `약속` / `사진` 작성(`shared` 또는 `private` 범위 분리).
   - 최근 기록과 오늘 기분(`feelings.ts`)을 분석해 캐릭터의 말투·추천 행동(`remember.ts`)과 친밀도/성장 단계(`growth.ts`)에 반영.
3. **협동 요리 (`campDinner.ts`, `campScene.ts`, `campDinnerSync.ts`, `CampDinnerUI.tsx`)**
   - 여행지별 장바구니 채집 → 3D 캠프 오브젝트(바구니/화덕/식탁) 상호작용 → 조합 레시피 매칭 → 완성 요리 식탁 배치·시식 리뷰·앨범 저장 및 일기 기록.
4. **경제·소유권·선물 (`wardrobe.ts`, `gardenShop.ts`, `interior.ts`, `parcels.ts`, `flowers.ts`)**
   - 별 조각(`stars`)으로 의상·정원 소품·가구 구매(중복 구매/음수 잔액 방지) → 커플 모드에서는 서버가 소유권·잔액을 개인별로 격리 검증하며, 소포(`parcels`)·꽃다발 선물은 멱등성·수락 절차를 거침.

---

## 7. 서버·실시간 동기화 및 데이터 영속화 흐름

`server/start.ts`는 빌드된 정적 파일(`dist/`) 서빙과 동시에 `/api/*` HTTP 요청 및 `/api/live` WebSocket 업그레이드를 처리합니다.

```mermaid
sequenceDiagram
  participant A as 사용자 A (Browser)
  participant S as Node 서버 (online.ts / pair.ts)
  participant DB as SQLite (pair.sqlite)
  participant B as 사용자 B (Browser)

  A->>S: POST /api/account (로그인/세션 쿠키 발급)
  S->>DB: accounts 조회/검증
  S-->>A: Set-Cookie (HttpOnly 세션) + 계정 상태

  A->>S: WS Upgrade /api/live (Origin + 세션 검증)
  B->>S: WS Upgrade /api/live

  A->>S: POST /api/pair (이동·교감 제안·일기 작성·요리 등)
  S->>DB: 트랜잭션 검증 및 저장 (revision 증가)
  S-->>A: 최신 Pair 상태 스냅샷 응답
  S-->>B: WS Push (방 변경 알림)
  B->>S: POST /api/pair (동기화 fetch)
  S-->>B: 최신 Pair 상태 반영 (3D 씬 & UI 업데이트)
```

### 서버 API 및 보안 경계 (`server/start.ts`, `server/online.ts`, `server/personalSpace.ts`, `server/accounts.ts`)
- **HTTP 엔드포인트**:
  - `GET /healthz`: 헬스 체크
  - `POST /api/account`: 회원가입·로그인·비밀번호 정책 검증·세션 관리
  - `POST /api/pair`: 커플 방 생성/초대/참가/탈퇴 및 모든 공유 게임 커맨드 실행
  - `POST /api/space`: 개인 공간(`user_spaces`) 조회·편집·방문 권한(`canVisitSpace`) 확인
  - `GET /api/photo/:id`: 업로드 사진 바이너리 서빙(방/소유권 인가 검증)
  - `WS /api/live`: 방 단위 실시간 알림 채널
- **보안 가드**: 엄격한 `Content-Security-Policy`, `PUBLIC_ORIGIN` Origin 검증, `dist` 외부 데이터 디렉터리 강제, 본인 공간 외 편집 차단(403), 비공개 일기(`visibility = 'private'`) 소유자 격리.
- **SQLite 주요 테이블 (`server/pair.ts`)**: `accounts`, `rooms`, `last_positions`, `entries`, `gardens`, `garden_beds`, `garden_life`, `baskets`, `bond_rewards`, `daily_answers`, `parcels`, `wardrobes`, `profiles`, `camp_stage_baskets`, `camp_dishes`, `homes`, `garden_goods`, `furniture_goods`, `user_spaces`, `shared_souvenirs`, `star_letters`, `star_discoveries`, `sky_collection`, `sky_lamps`.

---

## 8. 빌드 및 검증 체계 (`package.json`)

- **타입 검사 및 번들 빌드**: `npm run build` (`tsc --noEmit && vite build`)
- **자동 단위 테스트**: `npm test` (`node --experimental-strip-types --test tests/*.test.mjs`) — 게임 상태, 3D 보행/발 접지(D8), 시선/표정(D9), 환경 연출(D5~D7), 서버 SQLite/권한/동기화 등 165개 이상의 테스트 케이스.
- **브라우저 E2E 및 시각 회귀 테스트**: Playwright(`playwright-core`) + Vite Preview 기반으로 390×844 모바일 및 데스크톱 화면을 직접 구동하고 `.artifacts/mobile/`에 스크린샷을 남겨 검증(`tests/travelFeet.mjs`, `tests/talkGaze.mjs`, `tests/islandLook.mjs`, `tests/islandLight.mjs`, `tests/mobileSpaces.mjs`, `tests/pictureBook.mjs`, `tests/pair.mjs` 등).
