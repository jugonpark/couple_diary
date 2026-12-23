# 둘이서 떠나요 코드 수정 안내

프로젝트 폴더를 VS Code로 열고 아래 파일 링크를 따라가세요. 화면에 보이는 문구는 Ctrl+Shift+F로 검색하면 해당 버튼이나 대사를 찾기 쉽습니다. 파일 이름의 대소문자는 그대로 유지하세요.

[모바일 홈 안내, 초대 코드, 첫 일기와 추억 카드 수정 위치](UX-P0.md)

## 폴더에서 바로 찾기

| 폴더 | 여기서 수정하는 내용 | 먼저 확인할 테스트 |
|---|---|---|
| [src/characters](../src/characters/) | 캐릭터 그리기, 착용 위치, 손잡기와 걸음 동작 | `node tests/cast.mjs` |
| [src/home](../src/home/) | 집 화면, 실내 배치, 조명, 라디오, 마당 | `node tests/home.mjs` |
| [src/garden](../src/garden/) | 정원 산책, 꽃 성장과 방문, 꽃다발 만들기 | `node tests/garden.mjs` |
| [src/shop](../src/shop/) | 상점, 옷, 가구, 정원 상품과 구매 규칙 | `node tests/shop.mjs` |
| [src/travel](../src/travel/) | 여행지 3D 장면, 이동, 카메라, 생물과 탐험 | `node tests/movement.mjs` |
| [src/cooking](../src/cooking/) | 지역별 요리 데이터, 조리 화면과 게임 규칙 | `node --experimental-strip-types --test tests/campDinner.test.mjs` |
| [src/journal](../src/journal/) | 일기 화면, 커플 연결, 저장과 동기화 | `node tests/notebook.mjs` |
| [server/database](../server/database/) | PostgreSQL 연결, 워커, 테이블 정의, 사진 저장, 중복 방지 | [PostgreSQL 시험 환경](POSTGRES.md) |

브라우저 테스트는 먼저 `npm.cmd run build`로 최신 화면을 빌드한 뒤 실행하세요. 테스트용 Chrome이 필요합니다. 예전 문서에 `src/paper.ts`처럼 짧은 경로가 보이면 VS Code에서 Ctrl+P로 파일 이름을 검색하세요.

### 자주 헷갈리는 위치

- 캐릭터의 원본 그림은 [public/characters](../public/characters/), 그림을 움직이는 코드는 [src/characters](../src/characters/)에 있습니다.
- 집의 배치는 [home.ts](../src/home/home.ts), 구매 가능한 가구 종류와 가격은 [interior.ts](../src/shop/interior.ts)에서 확인하세요.
- 정원에 꽃을 심고 돌보는 규칙은 [gardenLife.ts](../src/garden/gardenLife.ts), 정원 상점의 판매 목록은 [gardenShop.ts](../src/shop/gardenShop.ts)에 있습니다.
- 바닷가 캠핑의 공간은 [campScene.ts](../src/travel/campScene.ts), 식탁 메뉴와 재료는 [beachCamp.ts](../src/cooking/beachCamp.ts)에서 수정하세요.
- 백업·복원·이전 명령의 시작 파일은 [backup.mjs](../server/backup.mjs), [checkRestore.mjs](../server/checkRestore.mjs), [migratePostgres.mjs](../server/migratePostgres.mjs)입니다. 기존 명령을 그대로 사용합니다.

## 처음 수정할 때

1. 터미널에서 `npm.cmd run dev:isolated`를 실행합니다. 이미 실행 중이면 [개발 화면](http://127.0.0.2:5175/)을 바로 엽니다. [로컬 PostgreSQL 설정](DEVELOPMENT.md)이 필요합니다.
2. 가상 계정으로 수정할 화면을 확인합니다. `.tsx`는 화면과 동작, `.css`는 모양, `.ts`는 데이터와 동작 규칙을 담습니다. 3D 장면도 `.ts`로 그립니다.
3. 파일을 저장하고 화면을 확인합니다. 두 서버가 같은 소스 코드를 읽으므로 기존 앱 화면도 갱신됩니다. 데이터는 개발 서버에서만 입력하세요.
4. `npm.cmd test`와 `npm.cmd run build`로 확인합니다. 일기 수정 뒤에는 `npm.cmd run test:notebook`으로 임시 저장과 날짜 이동을 확인할 수 있습니다.

## 일기, 사진, 커플 연결

예전 `src/Diary.tsx`의 코드는 [journal 폴더](../src/journal/)로 나눴습니다.

| 바꾸고 싶은 부분 | 먼저 열 파일 | 찾을 이름 |
|---|---|---|
| 일기 달력, 작성 화면, 추억 복사, 사진 표시 | [Diary.tsx](../src/journal/Diary.tsx) | `Diary`, `CopyMemory`, `useSnapshots` |
| 일기장 배경, 감정 얼굴, 임시 글 읽기 | [Notebook.tsx](../src/journal/Notebook.tsx) | `Meadow`, `MoodFace`, `draftFor` |
| 일기와 노트 디자인 | [diary.css](../src/journal/diary.css), [notebook.css](../src/journal/notebook.css) | 화면의 `className` 검색 |
| 프로필, 초대 코드, 상대 연결 | [Pairing.tsx](../src/journal/Pairing.tsx) | `ProfileEditor`, `Pairing` |
| 함께 산책할 때 하단 버튼 | [WalkBar.tsx](../src/journal/WalkBar.tsx) | `WalkBar` |
| 기록 불러오기, 전송, 동기화 | [useDiary.ts](../src/journal/useDiary.ts) | `useDiary`, `call` |
| 저장 재시도와 중복 방지 | [SaveRecovery.tsx](../src/SaveRecovery.tsx), [saveOnce.ts](../server/database/saveOnce.ts) | 브라우저 재시도와 서버 처리 기록 |
| 회원가입과 로그인 | [AccountPanel.tsx](../src/AccountPanel.tsx), [account.ts](../src/account.ts), [accounts.ts](../server/accounts.ts) | 화면 → 요청 → 서버 인증 |

## 여행지와 요리

| 장소 | 재료, 레시피, 설명, 색상과 좌표 |
|---|---|
| 집 앞 공원 | [park.ts](../src/cooking/park.ts) |
| 한강 피크닉 | [hanRiver.ts](../src/cooking/hanRiver.ts) |
| 바닷가 캠핑 | [beachCamp.ts](../src/cooking/beachCamp.ts) |
| 해외 리조트 확장용 설정 | [resort.ts](../src/cooking/resort.ts) |

예를 들어 한강 요리 안내를 바꾸려면 `hanRiver.ts`에서 `cookingHint`를 검색해 따옴표 안의 문구를 수정합니다. 기존 기록이 참조하는 재료·요리 ID와 장소 번호는 유지하세요. 리조트 설정만으로 새 여행지가 열리지는 않습니다.

- [campDinner.ts](../src/cooking/campDinner.ts)에서 지역별 설정을 연결하고 조합, 조리, 후기와 저장 데이터 검사를 처리합니다. [campDinner.test.mjs](../tests/campDinner.test.mjs)로 규칙을 확인합니다.
- [CampDinnerUI.tsx](../src/cooking/CampDinnerUI.tsx)와 [campDinner.css](../src/cooking/campDinner.css)는 조리 화면, [campDinnerArt.ts](../src/cooking/campDinnerArt.ts)는 요리 그림, [campDinnerSync.ts](../src/cooking/campDinnerSync.ts)는 동기화를 담당합니다.

## 앱 화면과 3D 장면

| 원하는 수정 | 파일 |
|---|---|
| 앱 시작, 화면 전환, 게임 상태 연결 | [main.tsx](../src/main.tsx), [game.ts](../src/game.ts) |
| 메뉴와 팝업이 열리는 조건 | [HudLayout.tsx](../src/components/HudLayout.tsx), [ModalRouter.tsx](../src/components/ModalRouter.tsx) |
| 공통 색상·간격, 모바일 배치, 시작 화면 | [tokens.css](../src/styles/tokens.css), [mobile.css](../src/styles/mobile.css), [landing.css](../src/landing.css), [style.css](../src/style.css) |
| 캐릭터 원화와 걷기 그림, 화면에 그리는 방식 | [characters](../public/characters/), [motion](../public/characters/motion/), [paper.ts](../src/characters/paper.ts), [actors.ts](../src/characters/actors.ts) |
| 집 화면, 생활 규칙, 3D 집 | [House.tsx](../src/home/House.tsx), [home.ts](../src/home/home.ts), [homeScene.ts](../src/home/homeScene.ts) |
| 정원 화면, 성장 규칙, 3D 정원 | [GardenWalk.tsx](../src/garden/GardenWalk.tsx), [gardenLife.ts](../src/garden/gardenLife.ts), [gardenScene.ts](../src/garden/gardenScene.ts) |
| 여행지 장면, 섬, 이동, 카메라 | [world.ts](../src/travel/world.ts), [island.ts](../src/travel/island.ts), [movement.ts](../src/travel/movement.ts), [travelCamera.ts](../src/travel/travelCamera.ts) |
| 상점, 옷, 가구, 정원 상품 | [Shop.tsx](../src/shop/Shop.tsx), [wardrobe.ts](../src/shop/wardrobe.ts), [interior.ts](../src/shop/interior.ts), [gardenShop.ts](../src/shop/gardenShop.ts) |
| 낚시, 곤충과 탐험 | [angling.ts](../src/travel/angling.ts), [insects.ts](../src/travel/insects.ts), [trails.ts](../src/travel/trails.ts) |

## 서버와 데이터

- **운영 관리** — [활동 분석, 비용, 문의, 장애 알림](ADMIN-P2.md), [콘텐츠 설정과 코드 위치](ADMIN-P1.md) 및 [관리자 안내서](ADMIN-P0.md)에서 로그인 방법을 확인하세요. [관리 화면](../admin/ui/main.tsx), [권한과 세션](../admin/server.ts), [통계와 저장소](../admin/status.ts)는 일반 앱과 분리되어 있습니다.

- **실행** — [package.json](../package.json)에서 명령을 찾습니다. [vite.config.ts](../vite.config.ts)는 개발 서버 주소, [pairPlugin.ts](../server/pairPlugin.ts)는 Vite와 API 연결, [development.ts](../server/development.ts)는 개발 DB 준비, [start.ts](../server/start.ts)는 빌드한 앱의 서버 실행을 담당합니다.
- **통신** — [src/pair.ts](../src/pair.ts)는 요청과 응답에 쓰는 공통 타입과 검증, [server/online.ts](../server/online.ts)는 HTTP와 실시간 연결, [personalSpace.ts](../server/personalSpace.ts)는 개인 공간·비공개 기록·방문 동의, [server/pair.ts](../server/pair.ts)는 커플 방과 게임 명령 처리를 담당합니다. 권한과 저장 검증은 서버에서도 확인하세요.
- **저장** — [postgres.ts](../server/database/postgres.ts), [pgWorker.mjs](../server/database/pgWorker.mjs), [photoStorage.ts](../server/database/photoStorage.ts)에서 연결과 사진 저장을 관리합니다. [postgres.sql](../server/database/postgres.sql)은 새 DB용입니다. 기존 DB에는 별도 변경 절차가 필요합니다.
- **백업** — [PostgreSQL 안내](POSTGRES.md)와 [비공개 베타 안내](P0-D.md)를 먼저 확인하세요. `.diary/`에는 실제 데이터, 사진, 접속 정보가 있습니다. 직접 수정하거나 Git에 올리지 마세요.

`dist/`는 빌드 결과, `node_modules/`는 설치된 패키지, `.artifacts/`는 검증 결과입니다. 앱 수정은 원본 코드와 `public/`에서 진행합니다.

## 집과 여행지의 이동 규칙

- 집과 마당에서 여행을 누르면 [목적지 선택 화면](../src/components/MobileSpaces.tsx)이 열립니다. 목적지를 선택해야 이동합니다. [여행 카드](../src/components/Explorer.tsx)에서 장소별 안내와 퀘스트를 수정합니다.
- [방 이동](../src/home/House.tsx)은 생활 모드에서 캐릭터의 방과 위치를 함께 기록합니다. 가구 배치 중에는 편집할 방만 바뀝니다. [문과 현관](../src/home/homeScene.ts)의 위치를 바꾸면 [가구 배치 검사](../src/shop/interior.ts)의 여유 공간도 확인하세요.
- [지형 경계](../src/travel/travelCoast.ts)는 렌더링과 이동 판정이 공유합니다. 나무와 가로등, 해변 바위의 좌표는 [scenery.ts](../src/travel/scenery.ts)에 있습니다. 길의 무늬는 [islandWash.ts](../src/travel/islandWash.ts)에서 그립니다.
- [채집 위치](../src/travel/trails.ts)는 30분마다 바뀝니다. 장소와 수집품 번호는 기존 기록을 식별하므로 순서를 유지합니다. 봄과 여름에만 야외 꽃을 표시하고 나비는 맑은 낮이나 노을에만 표시합니다. 실내 장식과 직접 재배한 식물은 별도로 관리합니다.

`npm run build` 후 `node tests/spaceJourney.mjs`를 실행하면 문을 눌러 침실로 이동하고 마당과 여행지를 확인합니다. 화면 캡처는 `.artifacts/space-*.png`에 저장합니다.
