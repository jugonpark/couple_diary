# 전체 기능 전수 조사 리포트 (2026-12-17)

> 조사 방법: `tsc --noEmit && vite build` 빌드 검증, 전체 단위 테스트(`npm test`, 182건), 주요 Playwright 브라우저 E2E 스위트 22종 직접 실행, 390px 모바일 라이브 상호작용 점검, 전체 소스 코드 정적 분석.

---

## 1. 검증 총괄 요약

| 검증 영역 | 실행 결과 | 핵심 소견 |
|---|---|---|
| **타입 검사 & 빌드** (`tsc --noEmit && vite build`) | **PASS** (오류 0건) | 빌드 성공. 단, `index.js` 587KB(청크 경고), `index.css` 341KB, `PretendardVariable` 2.06MB, `storybook.png` 2.35MB로 초기 번들 비대 |
| **자동 단위 테스트** (`npm test`) | **182 / 182 PASS** | 게임 로직·보행(D8)·시선/표정(D9)·환경(D5~D7)·서버 SQLite·보안 격리 로직 모두 정상 |
| **브라우저 E2E 스위트 22종** | **11 PASS / 11 FAIL** | 실제 제품 버그 2건, 의도적 중단(미완성) 기능 관련 2건, UI 리디자인 후 구형 테스트 셀렉터 불일치 7건 |
| **390px 라이브 추가 점검** | **핵심 모달 정상 열림** | `협동 요리`, `포즈 사진`, `별빛 잡화점`, `마음 성장일지` 390px 오픈 확인. 단, 모바일 `전체 메뉴`에 `여행 안내` 라벨 불일치 확인 |

---

## 2. 브라우저 E2E 22종 직접 실행 결과표

### ✅ 정상 통과 (11 / 22)
| 테스트 파일 | 검증된 기능 영역 | 소요 시간 |
|---|---|---|
| `tests/pictureBook.mjs` | 모바일 그림책 5탭 홈, 솔로/커플 닉네임 편집·권한, 산책 모드, 쪽지 | 24.0s |
| `tests/online.mjs` | 계정 가입·로그인, 커플 초대, 일기 작성, 사진 업로드, 방 탈퇴·복구 | 52.3s |
| `tests/exhibit.mjs` | 박물관·수족관 전시, 자연 도감 수집·배치 | 60.2s |
| `tests/notebook.mjs` | 다이어리 임시저장·복원, 날짜 이동, 반응형(320~1360px), 키보드 저장/수정 | 16.1s |
| `tests/travelFeet.mjs` | D8 한강 발 접지, 앞/뒤 이동, 정지, 손잡고 동행 걷기 | 21.4s |
| `tests/talkGaze.mjs` | D9 한강 대화 시작·턴 전환·종료·걷기 전환·동작 줄이기(390px) | 47.7s |
| `tests/home.mjs` | 우리 집 3D 이동, 가구 상호작용(소파/침대/식사/라디오) | 66.3s |
| `tests/garden.mjs` | 정원 화단 재배·물주기·수확·정원 이동 | 51.7s |
| `tests/homeHud.mjs` | 홈 HUD 표시 및 기본 동선 | 30.5s |
| `tests/hudRoutes.mjs` | HUD 라우트 전환 | 39.9s |
| `tests/landing.mjs` | 초기 진입·랜딩 흐름 | 80.4s |

### ❌ 실패 및 원인 분류 (11 / 22)

#### A. 실제 제품 버그 / 회귀 (수정 필요)
1. **`tests/mobileSpaces.mjs` — 390px 바닷가 캐릭터 터치 영역 44px 미달**
   - 증상: 바닷가(`beach`) 화면에서 `상대 · 라쿤 (라쿤)에게 말 걸기` 버튼 폭이 **`43.99998px`** 로 44px 최소 터치 규격 위반.
   - 원인: [world.ts](file:///c:/Users/jugon/Desktop/다이어리%20앱%20만들기/src/world.ts)의 캐릭터 버튼 너비 계산에서 `Math.max(42, ...)` 를 사용해 44px 미만 값이 허용됨.
2. **`tests/journeys.mjs` & `tests/life.mjs` — 바닷가 산책 수첩 첫 지점(`진주빛 소라`) 클릭 후 채집 버튼 미노출**
   - 증상: 바닷가에서 `산책 수첩` → 첫 채집 지점 클릭 후 `.quest-key` / `소라 줍기` 버튼이 나타나지 않고 타임아웃.
   - 원인 추정: 바닷가 진입 직후 자동 행동/이동 상태 또는 `world.current.approach(point)` 호출 조건과 모달 닫힘 흐름 점검 필요.

#### B. 의도적으로 일시 중단된(미완성) 기능으로 인한 실패
3. **`tests/shop.mjs` — 별빛 잡화점 미리보기/착용 버튼 부재 (`벗어 보기` 타임아웃)**
   - 원인: [Shop.tsx:214](file:///c:/Users/jugon/Desktop/다이어리%20앱%20만들기/src/Shop.tsx#L214)에 *"지금은 착용이 중단되어 소품은 옷장에 보관돼요."* 로 소품 착용 기능이 중단됨. 구매·보관만 동작.
4. **`tests/rewards.mjs` — 커플 보상 케이프/리본 착용 버튼 부재 (`입기` 타임아웃)**
   - 원인: [RewardBook.tsx:271](file:///c:/Users/jugon/Desktop/다이어리%20앱%20만들기/src/components/RewardBook.tsx#L271)에 *"해금한 케이프는 보관돼요. 착용은 잠시 쉬어가요."* 로 착용 기능 중단됨.

#### C. 그림책 UI 리디자인 이후 구형 E2E 테스트 미갱신 (셀렉터 드리프트)
5. **`tests/moments.mjs`**: 데스크톱 11종 교감 동작(`hug`, `talk`, `answer`, `hold`, `gift`, `kiss`, `dance`, `wave`, `walk`, `run`)은 **모두 정상 통과**했으나, 390px 전환 후 구형 `교감하기` 버튼(현재 `전체 메뉴 → 교감 동작`)을 찾다가 타임아웃.
6. **`tests/growth.mjs`**: `교감하기` 버튼 라벨 변경으로 타임아웃.
7. **`tests/flowers.mjs`**: 꽃 3송이 채집·개인 다이어리 복원은 **정상 통과**했으나, 이후 구형 `다이어리` 버튼(모바일 `내 다이어리`)을 찾다가 타임아웃.
8. **`tests/parcels.mjs`**, **`tests/sharedDay.mjs`**: 구형 `다이어리` 버튼 라벨 불일치로 타임아웃.
9. **`tests/feelings.mjs`**: 화면 모드 변경으로 숨겨진 데스크톱 요소 클릭 시도로 타임아웃.

---

## 3. 미완성 · 일시 중단 · 부분 구현 기능 목록

| 구분 | 항목 | 현재 상태 및 위치 |
|---|---|---|
| **기능 중단** | **옷장/소품/보상 케이프 착용** | 구매·해금·보관은 작동하나 실제 캐릭터 착용 UI가 중단됨 ([Shop.tsx](file:///c:/Users/jugon/Desktop/다이어리%20앱%20만들기/src/Shop.tsx#L214), [RewardBook.tsx](file:///c:/Users/jugon/Desktop/다이어리%20앱%20만들기/src/components/RewardBook.tsx#L271)) |
| **임시 처리** | **솔로 모드 바닷가 유리병 기념품** | 솔로에서는 `localStorage` 임시 저장만 지원하며 커플 연결 후 확정 필요 ([MobileSpaces.tsx](file:///c:/Users/jugon/Desktop/다이어리%20앱%20만들기/src/components/MobileSpaces.tsx#L708)) |
| **아트워크 미완** | **오늘의 질문 계절별 삽화** | 겨울 시안(`storybook.png`, 2.35MB) 고정 사용. 봄·여름·가을 전용 삽화 미구현 ([roadmap.md](file:///c:/Users/jugon/Desktop/다이어리%20앱%20만들기/docs/design/roadmap.md#L28)) |
| **아트워크 미완** | **비클래식 캐릭터 합본 교감 원화** | 곰·라쿤 조합 외(토끼·고양이·동종 조합)는 전용 대화/포옹 합본 원화가 부족해 공용 제스처/개별 컷아웃으로 대체 |
| **기능 후속** | **지형 여행 지도 & 전용 스티커** | 여행 지도는 목록형(`journey-list`), 달력 스티커는 본문 키워드 추정 방식(꽃·요리 전용 스티커 미구현) |
| **비주얼 통일** | **집 외 지역 3D 소재 통일** | 집 지붕·겨울 장식 외 공원·한강·바닷가 일부 소품의 수채화·펠트 소재 통일 미완료 |

---

## 4. 중복 기능 · 중복 진입점 · 중복 구조 목록

1. **모바일 / 데스크톱 이중 HUD 및 버튼 라벨 불일치**
   - [HudLayout.tsx](file:///c:/Users/jugon/Desktop/다이어리%20앱%20만들기/src/components/HudLayout.tsx)(983줄), [MobileSpaces.tsx](file:///c:/Users/jugon/Desktop/다이어리%20앱%20만들기/src/components/MobileSpaces.tsx)(713줄), [BookHome.tsx](file:///c:/Users/jugon/Desktop/다이어리%20앱%20만들기/src/components/BookHome.tsx)(237줄)가 동일한 기능에 서로 다른 라벨을 사용합니다.
   - 예: `다이어리` vs `내 다이어리`, `메뉴` vs `전체 메뉴`, `교감하기` vs `교감 동작`, `여행 안내`(데스크톱 노출 vs 모바일 메뉴 누락).
2. **캐릭터 프로필·닉네임 편집 UI 3중 분산**
   - [BookHome.tsx](file:///c:/Users/jugon/Desktop/다이어리%20앱%20만들기/src/components/BookHome.tsx)의 `NameEditor`, [ModalRouter.tsx](file:///c:/Users/jugon/Desktop/다이어리%20앱%20만들기/src/components/ModalRouter.tsx)의 `CastPicker`, [Couple.tsx](file:///c:/Users/jugon/Desktop/다이어리%20앱%20만들기/src/components/Couple.tsx)의 프로필 편집이 분산되어 있습니다.
3. **3D 씬 보일러플레이트 중복**
   - [world.ts](file:///c:/Users/jugon/Desktop/다이어리%20앱%20만들기/src/world.ts)(1,728줄), [homeScene.ts](file:///c:/Users/jugon/Desktop/다이어리%20앱%20만들기/src/homeScene.ts)(1,831줄), [gardenScene.ts](file:///c:/Users/jugon/Desktop/다이어리%20앱%20만들기/src/gardenScene.ts)(740줄), `museumScene.ts`, `lighthouse.ts`가 각각 독립 `WebGLRenderer`, 직교 카메라, 그림자, 캐릭터 시트 로더를 중복 구성하고 있습니다.
4. **캐릭터 시선·표정·자율 행동 모듈 중첩**
   - `talkGaze.ts`, `dialogueArt.ts`, `characterLife.ts`, `idleTogether.ts`, `moments.ts`가 모두 `paper.ts`(921줄)의 머리·눈·기울기 채널을 제어하고 있어, 우선순위와 상태 복귀 규칙을 단일 컨트롤러로 정리할 필요가 있습니다.
5. **전역 CSS 분산 및 비대화 (341KB 단일 번들)**
   - 26개 이상의 CSS 파일(`style.css` 1,081줄, `campDinner.css` 1,436줄, `notebook.css` 676줄, `pictureBook.css` 658줄, `mobile.css` 579줄 등)이 `main.tsx`에 전역 import되어 우선순위 충돌과 번들 크기 증가를 유발합니다.
6. **테스트 스크립트 파편화**
   - `tests/`에 80개 이상의 파일이 있으나 `package.json`의 `test:browser`에는 구형 20개만 연결되어 있고, 최신 핵심 회귀 스위트(`pictureBook`, `mobileSpaces`, `journeys`, `rewards`, `travelFeet`, `talkGaze`)는 통합 스크립트에서 빠져 있습니다.

---

## 5. 우선순위별 개선 로드맵

### P0 · 즉시 수정 (실제 버그 & 회귀 복구)
1. **390px 캐릭터 터치 영역 44px 보장**: `world.ts`의 캐릭터 버튼 최소 너비를 `Math.max(42, ...)` → `Math.max(44, ...)`로 상향해 `mobileSpaces.mjs` 통과 복구.
2. **바닷가 산책 수첩(`진주빛 소라`) 이동·채집 흐름 점검 및 수정**: `journeys.mjs`와 `life.mjs`의 타임아웃 원인(`approach()` 및 `.quest-key` 전환) 해결.
3. **착용 기능 정책 결정**: `Shop.tsx`·`RewardBook.tsx`의 일시 중단된 착용 기능을 재개할지, 아니면 보관 전용 스펙으로 확정하고 `shop.mjs`·`rewards.mjs`를 맞출지 결정.

### P1 · 단기 개선 (테스트 신뢰성·모바일 UX·로딩 성능)
4. **모바일/데스크톱 버튼 라벨 및 접근 경로 통일 + 구형 E2E 6종 갱신**: `교감하기`·`다이어리`·`여행 안내` 접근성을 일관화하고 `moments`/`flowers`/`growth`/`parcels`/`sharedDay`/`feelings` 테스트 복구, `package.json`에 통합 E2E 스크립트 정비.
5. **초기 로딩 경량화**: `Diary`, `CampDinnerUI`, `GardenWalk` 추가 `lazy()` 분리, `storybook.png`(2.35MB) WebP 변환 및 지연 로드, 폰트 서브셋 적용.
6. **390px 여행 화면 HUD 오버레이 정리**: 대화 말풍선과 소품 칩(`편의점 봉투` 등) 겹침 해소 및 핵심 교감 1탭 접근성 개선.

### P2 · 중기 구조 개선 (유지보수성·완성도)
7. **대형 파일 분할**: `world.ts`(1,728줄), `homeScene.ts`(1,831줄), `island.ts`(1,583줄), `server/pair.ts`(1,570줄)을 도메인별 모듈로 분리.
8. **표정·시선·자율 행동 통합 레이어 정리**: `talkGaze`/`dialogueArt`/`characterLife`/`idleTogether`의 우선순위 및 `paper.ts` 인터페이스 단일화.
9. **미완성 아트워크·콘텐츠 마무리**: 계절별 질문 삽화, 전용 달력 스티커, 비동기 커플 흔적 브리핑 강화.
