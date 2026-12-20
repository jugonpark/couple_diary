# 「둘이서 떠나요」 시스템 아키텍처 분석 및 심층 코드 리뷰

> **대상 프로젝트**: `our-little-trip` (「둘이서 떠나요」)  
> **분석 기준일**: 2026-12-15  
> **프로젝트 성격**: 장거리 커플을 위한 2.5D 아이소메트릭 생활·여행·다이어리 풀스택 웹 애플리케이션  
> **코드베이스 규모**: 클라이언트 `src/` 104개 파일(33,656줄) · 서버 `server/` 6개 파일 · 테스트 `tests/` 70개 파일

---

## 1. 시스템 전체 아키텍처 관통 설명

「둘이서 떠나요」는 **단일 Node.js 프로세스 + 내장 SQLite + 브라우저 로컬 저장소**를 기반으로 동작하는 하이브리드 로컬-퍼스트(Local-First) 및 실시간 동기화 3D 웹 애플리케이션입니다. 외부 데이터베이스나 별도 백엔드 프레임워크 없이, 개발 환경에서는 Vite 미들웨어 플러그인(`pairPlugin()`)으로, 운영 환경에서는 경량 Node HTTP/WebSocket 서버(`server/start.ts`)로 **동일한 서비스 코어(`createPairService`)**를 구동합니다.

### 1.1 전체 시스템 데이터 흐름도

```mermaid
flowchart TD
    subgraph Client["클라이언트 (Browser · React 19 + Three.js 0.180)"]
        direction TB
        Boot["src/account.ts\nbootstrap() · 계정/디바이스 스코프 초기화"]
        App["src/main.tsx\nuseTrip() 통합 상태 컨트롤러"]
        HUD["HudLayout / ModalRouter\nHouse · Diary · GardenWalk · CampDinnerUI"]
        
        subgraph Render3D["3D / 2.5D 렌더링 계층"]
            World["src/travel/world.ts\nWebGLRenderer #1 (여행지 · 정원 · 캠핑)"]
            Home3D["src/home/homeScene.ts\nWebGLRenderer #2 (둘만의 집 실내/마당)"]
            Paper["src/characters/paper.ts + actors.ts\n2.5D 종이인형 + DOM 투영 히트박스"]
        end

        subgraph LocalStore["브라우저 로컬 영속 계층 (개인 모드)"]
            LS["localStorage\n(게임 진행도 · 개인 일기 · 개인 집/정원 · 요리)"]
            SS["sessionStorage\n(다이어리 작성 초안)"]
            BC["BroadcastChannel\n(동일 기기 탭 간 요리 동기화)"]
        end

        Boot --> App
        App --> HUD
        App <--> World
        HUD <--> Home3D
        World --> Paper
        Home3D --> Paper
        App <--> LS
        HUD <--> SS
        App <--> BC
    end

    subgraph Edge["운영 엣지 계층 (Docker Compose)"]
        Caddy["Caddy 2 (HTTPS / zstd·gzip / X-Real-IP)"]
    end

    subgraph Server["서버 (Node.js 24 · --experimental-strip-types)"]
        direction TB
        HTTP["server/start.ts (prod)\n또는 vite.config.ts pairPlugin() (dev)"]
        Online["server/online.ts\nOrigin/CSRF 검증 · 권한(403) · WS 브로드캐스트"]
        Accounts["server/accounts.ts\nscrypt 인증 · HttpOnly 세션 · 복구/탈퇴"]
        PairCore["server/pair.ts\ncreatePairService() · 35+ 커플 액션 처리"]
        PhotoFS["server/database/photoStorage.ts\n로컬 /uploads WebP 파일 스토리지"]
        LiveMem["In-Memory Live Map\n(실시간 위치 · 온라인 하트비트 · 교감 제안)"]
        SQLite[("SQLite (node:sqlite · WAL)\n.diary/pair.sqlite 또는 /data/pair.sqlite")]

        HTTP --> Online
        Online --> Accounts
        Online --> PairCore
        PairCore <--> PhotoFS
        Online <--> PhotoFS
        Accounts <--> SQLite
        PairCore <--> SQLite
        PairCore <--> LiveMem
    end

    HUD -- "POST /api/account · /api/space" --> Caddy
    App -- "POST /api/pair (상태 변경 · 폴링)" --> Caddy
    HUD -- "GET /api/photo/:id (권한 검증 WebP)" --> Caddy
    App -. "WSS /api/live (단방향 Push: position / change)" .-> Caddy
    Caddy <--> HTTP
```

### 1.2 실시간 동기화 및 협동 액션 시퀀스

클라이언트의 모든 상태 변경은 **HTTP POST (`/api/pair`, `/api/space`)**를 통해 서버에서 검증·영속화되며, WebSocket(`/api/live`)은 **서버 → 클라이언트 단방향 알림 채널**로만 사용됩니다(`server/online.ts`에서 클라이언트 발신 WS 메시지는 즉시 `1008` 코드로 종료).

```mermaid
sequenceDiagram
    participant A as 클라이언트 A (React + Three.js)
    participant S as server/online.ts + pair.ts
    participant DB as SQLite (pair.sqlite · WAL)
    participant B as 클라이언트 B (React + Three.js)

    A->>S: POST /api/pair { action: "move", point, stage }
    S->>S: Live 메모리 위치 갱신 + 충돌 보정 (limit)
    S->>DB: INSERT OR REPLACE INTO last_positions
    S-->>A: 200 OK (최신 Pair 스냅샷, revision 일치 시 entries 생략)
    S--)B: WS Push { type: "position", version, stage, positions }
    B->>B: positionVersion 비교 후 3D 캐릭터 목표 좌표 즉시 갱신

    A->>S: POST /api/pair { action: "write" / "house" / "campCookFinish" }
    S->>DB: BEGIN IMMEDIATE ... COMMIT (revision++)
    S-->>A: 200 OK (최신 Pair + entries)
    S--)B: WS Push { type: "change" }
    B->>S: POST /api/pair { action: "sync", revision }
    S-->>B: 200 OK (변경된 entries 포함 전체 상태 동기화)
```

### 1.3 핵심 아키텍처 설계 패턴

1. **도메인 로직의 클라이언트-서버 공유 (Isomorphic Pure Functions)**: `src/home/home.ts`, `src/cooking/campDinner.ts`, `src/garden/flowers.ts`, `src/garden/gardenLife.ts`, `src/shop/interior.ts`, `src/shop/wardrobe.ts`, `src/pair.ts` 등 핵심 규칙이 순수 함수로 작성되어 개인 모드(브라우저)와 커플 모드(서버 권위 검증)가 동일 모듈을 공유합니다.
2. **개인 공간 + 커플 공동 공간 이중 영속성**: `user_spaces`(`owner_id` PK) + `entries(owner_id, visibility)`로 개인 집/마당과 비공개 개인 일기를 서버 레벨에서 격리하고, 공동 공간(`rooms`, `shared_souvenirs`, `camp_dishes`)과 분리했습니다.
3. **2.5D 종이인형 하이브리드 렌더링**: Three.js `OrthographicCamera` 아이소메트릭 무대 위에 투명 PNG/WebP 종이인형(`src/characters/paper.ts`)을 세우고 매 프레임 화면 좌표로 투영해 DOM `<button>` 히트박스와 말풍선을 동기화합니다.

---

## 2. 기술 스택 & 라이브러리 분석

| 영역 | 기술 / 라이브러리 | 버전 | 채택 이유 | 장점 | 단점 / 트레이드오프 |
|---|---|---|---|---|---|
| **UI 프레임워크** | React / React DOM | `19.1.1` | 선언적 HUD·모달 관리, Native `<dialog>` 궁합 | 생태계 안정성, `lazy`/`Suspense` 지원 | 3D 캔버스와 빈번한 상태 브릿지 시 리렌더링 제어 필요 |
| **언어 / 타입** | TypeScript | `~5.9.2` | 클라이언트·서버 간 타입 계약 단일 소스 유지 | `strict: true`로 런타임 오류 사전 차단 | `server/pair.ts` 등 대형 파일에서 평탄화된 DTO(`RequestData`) 비대화 |
| **번들러** | Vite + `@vitejs/plugin-react` | `7.1.7` / `5.0.3` | 초고속 HMR, `pairPlugin()` Dev/Preview 통합 | `manualChunks`로 Three.js/React 청크 분리 | 커스텀 미들웨어와 운영 서버(`server/start.ts`) 보안 헤더 이원화 |
| **3D 엔진** | Three.js | `0.180.0` | 아이소메트릭 디오라마, 커스텀 조명, 2.5D 스프라이트 | 오프스크린 폴라로이드 스냅샷 구현 용이 | 지오메트리/텍스처/컨텍스트 메모리 수동 해제 필요 |
| **스타일링** | Tailwind CSS v4 + 커스텀 CSS | `4.1.13` | 유틸리티 + 감성 파스텔/유리질감 커스텀 연출 | 제로 설정, CSS 변수 테마 전환 | **28개 CSS 파일(10,094줄)**과 Tailwind 혼재로 스타일 파편화 |
| **아이콘 / 폰트** | `lucide-react`, `pretendard`, `@fontsource/jua` | `0.544.0`, `1.3.9`, `5.2.5` | 외부 CDN 의존 제거(CSP/오프라인 내성) | `font-src 'self'` 준수, 일관된 톤 | 폰트 에셋이 정적 배포 용량에 포함됨 |
| **서버 런타임** | Node.js 24 (`--experimental-strip-types`) | Node `24` | 외부 프레임워크 제로, 별도 트랜스파일 불필요 | 최소 공격 표면, 경량 Docker 이미지 | 라우팅/미들웨어 구조화를 직접 관리해야 함 |
| **데이터베이스** | `node:sqlite` (`DatabaseSync`) | Node 24 내장 | 커플 단위 워크로드에 최적, 단일 파일 백업 용이 | WAL 모드 + `backup()` 온라인 스냅샷 지원 | 단일 인스턴스 전용(수평 확장 시 Postgres 전환 필요) |
| **실시간 통신** | `ws` | `^8.23.2` | 저오버헤드 실시간 위치/변경 푸시 | HTTP 서버와 포트 공유, `maxPayload: 1024` DoS 방어 | 서버→클라이언트 단방향 푸시만 구현 |
| **테스트** | `node:test` + `playwright-core` | Node 내장 / `1.55.0` | 도메인/보안 단위 테스트 + 실제 WebGL E2E | 70개 테스트 스크립트로 회귀 방지 수준 높음 | 전체 브라우저 테스트 순차 실행 시 소요 시간 증가 |

---

## 3. 현재 구현된 전체 기능 인벤토리

| 도메인 | 핵심 기능 상세 | 개인 모드 (Local) | 커플 모드 (SQLite + WS) | 주요 소스 파일 |
|---|---|---|---|---|
| **1. 둘만의 집 & 마당** | 1→3룸 확장, 가구 구매/배치/회전, 벽지 3종, 주방 요리, 라디오/거울/수족관, 실시간 대화 | `localStorage` 저장 | `homes`, `user_spaces` 공유/개인 분리 | `src/home/home.ts`, `src/home/homeScene.ts`, `src/home/House.tsx`, `src/shop/interior.ts` |
| **2. 둘만의 정원** | 6개 화단 재배, 4계절, 희귀 꽃 4종 교배, 기념일 나무, 12종 상점 소품, 찻상/우체통/분수 | 개인 정원 보관 | `garden_beds`, `garden_life`, 45초 데이트 초대 | `src/garden/garden.ts`, `src/garden/gardenLife.ts`, `src/garden/gardenScene.ts`, `src/garden/GardenWalk.tsx` |
| **3. 여행지 & 산책** | 3개 여행지(공원·한강·바닷가), 산책 수첩/기념품, 날씨/시간대, 직접 이동/광장 교감, 루틴/포모도로 | 1·2 전환, 자동 폴라로이드 | `last_positions`, `shared_souvenirs`, 손잡고 걷기 | `src/travel/world.ts`, `src/travel/island.ts`, `src/travel/trails.ts`, `src/travel/nearby.ts`, `src/game.ts` |
| **4. 다이어리 & 기록** | 내 달력/우리 달력 분리, 감정 스티커 9종, 한 줄 답장, 사진첩, 오늘의 질문, 마음 성장일지 | `localStorage` 개인 달력 | `entries(owner_id, visibility)`, `daily_answers`, `/api/photo/:id` | `src/Diary.tsx`, `src/SharedDay.tsx`, `src/GrowthBook.tsx`, `src/Reflection.tsx` |
| **5. 협동 요리** | 스테이지별 독립 바구니·채집 4곳, 3단계 리듬 조리, 3D 식탁 6슬롯 + 지난 앨범, 시식평/다이어리 연동 | `localStorage` + `BroadcastChannel` | `camp_stage_baskets`, `camp_dishes` | `src/cooking/campDinner.ts`, `src/cooking/campDinnerSync.ts`, `src/travel/campScene.ts`, `src/cooking/CampDinnerUI.tsx` |
| **6. 캐릭터 · 옷장 · 선물함** | 4종 종이인형, 61장 WebP 모션, 별빛 잡화점 20종(5부위 비트마스크), 소포함 선물 | 로컬 옷장 통합 보관 | `profiles`, `wardrobes`, `parcels`(미개봉 은닉) | `src/characters/paper.ts`, `src/shop/wardrobe.ts`, `src/shop/Shop.tsx`, `src/ParcelDesk.tsx` |
| **7. 계정 · 보안 · 공간 권한** | ID/PW(8자+취약비번 차단)+복구키, 방문 공개 동의(`403`), 개인 일기 원천 차단, `/uploads` 사진 저장 | 게스트/레거시 모드 | `accounts`, `sessions`, `user_spaces`, `TRUST_PROXY` | `server/accounts.ts`, `server/online.ts`, `server/pair.ts`, `server/database/photoStorage.ts` |

---

## 4. 심층 코드 리뷰

### A. 잘 설계된 점 (Strengths)
1. **탄탄한 보안 기본기 (`server/accounts.ts`, `server/online.ts`, `server/start.ts`)**: `scrypt(N=131072)` + 동시 해싱 제한(DoS 방어), `HttpOnly; SameSite=Strict` 쿠키, Origin 검증, 좌석 영구 봉인(`'left:'||id`), 미개봉 선물/질문 서버 마스킹, 그리고 이번 작업으로 추가된 `403` 서버 권한 강제·WAL·`/uploads` 분리까지 완성도가 높습니다.
2. **리비전 기반 최적화 & 무중단 마이그레이션 (`server/pair.ts`)**: `revision` 비교로 불필요한 `entries` 재전송을 생략하고, `PRAGMA table_info` 기반 컬럼 마이그레이션으로 기존 DB 호환을 유지합니다.
3. **2.5D 종이인형 자동 접지 & GPU 메모리 해제 (`src/characters/paper.ts`, `src/travel/world.ts`)**: 알파 채널 스캔으로 발바닥 좌표를 자동 산출하며 `dispose()`에서 리소스를 빠짐없이 정리합니다.
4. **깔끔한 저장소 추상화 (`src/cooking/campDinnerSync.ts`)** 및 **높은 테스트 커버리지 (70개 테스트)**.

### B. 구조적 기술 부채 & 병목 포인트
1. **[P0 성능] `src/main.tsx`의 250ms 전역 리렌더링 & 의존성 누락 `useEffect`**: `setInterval(..., 250)`이 타이머 비활성 시에도 `setNow(stamp)`를 호출해 `App()` 전체를 초당 4회 리렌더링하며, `src/main.tsx:174`, `602-604`의 `useEffect`에 의존성 배열이 누락되어 있습니다.
2. **[P0 네트워크] `src/Diary.tsx`의 WebSocket 불필요한 재연결 & 과도한 폴링**: WS `useEffect` 의존성에 `[token, walking, visiting, atHome]`이 묶여 공간 이동마다 WS가 재연결되고, WS 연결 중에도 1.2초마다 전체 `sync` POST를 반복합니다.
3. **[P1 유지보수성] God File 집중**: `src/travel/world.ts`(1,583줄), `server/pair.ts`(1,300+줄, 단일 `execute()` 900줄), `src/cooking/campDinner.ts`(1,368줄), `src/Diary.tsx`(1,266줄)에 책임이 집중되어 있습니다.
4. **[P1 모바일 3D] 이중 `WebGLRenderer` 컨텍스트 & 렌더 루프 내 DOM 쿼리**: `world.ts`와 `homeScene.ts`가 동시에 WebGL 컨텍스트를 점유하고 `world.ts`가 60fps마다 `document.querySelector`를 호출합니다.
5. **[P1 번들/스타일] 초기 번들 지연 로딩 미흡 & 28개 CSS 파편화**: `Diary`, `CampDinnerUI`, `GardenWalk`의 `React.lazy()` 분리와 `src/styles/tokens.css` 중심의 스타일 통합이 필요합니다.

---

## 5. 우선순위별 추가 개선 로드맵 (P0 / P1 / P2)

| 우선순위 | 핵심 과제 | 대상 파일 | 기대 효과 |
| :--- | :--- | :--- | :--- |
| **P0 (즉시)** | 250ms 전역 리렌더링 제거 & 누락 `useEffect` 의존성 추가 | `src/main.tsx` | 유휴 시 초당 4회 리렌더링 제거, 모바일 발열·배터리 대폭 개선 |
| **P0 (즉시)** | WebSocket 연결을 `[token]`으로 분리 & WS 연결 중 폴링 완화 | `src/Diary.tsx`, `server/online.ts` | 서버 SQLite 부하 75%+ 절감, 공간 전환 시 연결 끊김 해소 |
| **P0 (즉시)** | 인메모리 `active` 방 맵 TTL 정리 추가 | `server/pair.ts` | 장기 운영 시 서버 메모리 안정화 |
| **P1 (단기)** | `server/pair.ts` 도메인별 핸들러 분해 + `RequestData` Discriminated Union | `server/pair.ts`, `src/pair.ts` | 컴파일 타임 타입 안전성 및 유지보수성 향상 |
| **P1 (단기)** | `src/travel/world.ts` 모듈화, `setPaused()` API 도입, `Diary`/`CampDinnerUI` `React.lazy()` | `src/travel/world.ts`, `src/components/ModalRouter.tsx` | 모바일 WebGL 안정성 향상, 초기 로딩 속도 단축 |
| **P1 (단기)** | 가구/집 JSON 동시 편집 낙관적 락(version) 적용 | `server/pair.ts`, `src/home/home.ts` | 2인 동시 가구 배치 시 덮어쓰기 유실 방지 |
| **P2 (중장기)** | 28개 CSS 디자인 토큰 통합 + 야간 HUD 대응 + 사진벽/타임캡슐/CI 자동화 | `src/styles/tokens.css`, `server/start.ts` | 시각 일관성·리텐션·무손실 운영 파이프라인 완성 |
