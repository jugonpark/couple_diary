# 둘이서 떠나요 | 로컬 PostgreSQL 18 운영

2026-12-18에 이 PC의 개발 앱을 전환했다. 기존 Windows 서비스 postgresql-x64-18은 5432에서 정상 응답했고 Codex 제한 환경의 동일 요청만 무응답이었다. 해당 서비스의 설정·사용자·DB는 변경하지 않았다. 앱 전용 클러스터는 이 프로젝트의 .diary/pg18에 있으며 127.0.0.1의 55438 포트에서만 수신한다. 데이터베이스는 diary, 앱 사용자는 diary_app이다. 이 클러스터는 Windows 자동 시작 서비스에 등록하지 않았다.

## 평소 실행

프로젝트 루트에서 `npm.cmd run dev`를 실행한다. 5174에 이미 앱이 열려 있으면 중복 실행하지 않는다. 개발·미리보기·배포 서버는 시작할 때와 사용 중 새 연결이 필요할 때 전용 PostgreSQL 기동을 시도한다. Windows 시작 프로그램이나 서비스는 변경하지 않는다.

기본 데이터 폴더의 postgres.json과 pg18 클러스터가 있고 127.0.0.1의 전용 포트에서 접속이 거부되면 pg_ctl로 중지 상태를 확인한다. PostgreSQL 설정의 포트가 일치할 때만 로컬 주소로 기동한다. DIARY_PG_CONFIG를 따로 지정한 경우, 기본 5432 포트, 인증 오류에는 자동 기동하지 않는다. 새 DB를 만들거나 초기화하지 않는다. 백업 도구는 실행 중인 DB에 연결한다.

기동에 실패하면 .diary/pg18.log를 확인하고 아래 명령으로 점검한다.

```powershell
$bin = 'C:\Program Files\PostgreSQL\18\bin'
& "$bin\pg_ctl.exe" status -D .diary/pg18
if ($LASTEXITCODE -eq 3) {
  & "$bin\pg_ctl.exe" start -D .diary/pg18 -l .diary/pg18.log -w
}
& "$bin\pg_isready.exe" -h 127.0.0.1 -p 55438
npm.cmd run dev
```

브라우저에서 [우리 집](http://127.0.0.1:5174/)을 연다. 실행 중 유휴 연결이 만료되면 다음 독립 요청에서 다시 연결한다. 접속 실패 시 다음 시도까지 0.25초에서 최대 5초까지 간격을 늘린다. 끊긴 거래의 SQL은 자동 재실행하지 않는다. 저장 결과가 불확실하면 앱에서 같은 요청으로 재시도한다.

종료할 때는 앱을 먼저 닫고 필요한 경우에만 아래 명령을 실행한다.

```powershell
& 'C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe' stop -D .diary/pg18 -m fast -w
```

## 데이터 위치와 실행 조건

- .diary/postgres.json에는 앱 계정의 접속 정보가 있다. 비밀번호를 코드, 화면, 채팅, Git에 복사하지 않는다. .diary는 DB 원본·계정 정보·사진까지 들어 있으므로 삭제하거나 전체 폴더를 공유하지 않는다. 작업 폴더를 옮길 때 실행 중인 클러스터를 복사하지 않는다.
- Vite와 server/start.ts는 DIARY_PG_CONFIG에 지정한 설정 파일을 우선 사용한다. 기본 경로는 데이터 폴더의 postgres.json이다. 파일이 존재하거나 로컬 pg18 디렉터리가 있으면 연결 오류 시 SQLite로 자동 대체하지 않는다. 설정과 디렉터리가 둘 다 없는 신규 설치는 SQLite 호환 모드다. 기존 Docker Compose는 PostgreSQL을 자동 구성하지 않는다.
- 서버의 방·회원·공동 일기·소유권 등은 PostgreSQL, 서버 사진은 uploads에 있다. 개인 일기·개인 사진·진행도는 기존 브라우저와 주소에서 유지된다. 브라우저 저장소를 비우지 않는다.
- 현재 방 상태는 단일 Node 프로세스에 있다. 기존 동기식 게임 처리 순서를 유지하도록 Worker 한 개와 pg.Client 연결 한 개로 SQL을 직렬 처리한다. 쿼리 대기 동안 서버의 다른 요청도 지연될 수 있다. 시험 DB에서 유휴 연결과 거래 중 연결 만료를 검증한다. 대규모 동시 접속과 서버 간 자동 장애 전환은 검증하지 않았다. 앱 서버 여러 개를 같은 DB에 붙이지 않는다.

## 백업과 복구

PostgreSQL 백업은 같은 스냅샷에서 DB와 사진 목록을 읽는다. 기록이 참조하는 WebP 파일만 복사하고 원본과 바이트를 비교한다. 누락, 빈 파일, 잘못된 경로, 복사 오류가 있으면 백업이 실패한다. 원본을 확인하고 필요하면 이전 백업에서 해당 파일을 복구한 뒤 다시 실행한다. 이미지 디코딩은 검사하지 않는다. 작업 중인 `.pending-*` 폴더는 복원에 사용하지 않는다.

1. 사용자의 저장이 끝난 뒤 앱의 쓰기를 중지한다. PostgreSQL은 실행 상태로 둔다.
2. 프로젝트 루트에서 `npm.cmd run backup`을 실행한다. 기존 SQLite 백업과 새 PostgreSQL 백업은 형식이 다르다. PostgreSQL은 .diary/backups/postgres-*/pair.dump와 같은 폴더의 uploads를 한 세트로 보관한다. 세션은 제외되며 개인 브라우저 자료는 포함되지 않는다. 출력 경로와 종료 상태를 확인하고 별도 비공개 위치에 보관한다.
3. 동일한 역할 이름이 준비된 빈 복원용 DB에 PostgreSQL 18의 pg_restore를 사용한다. 예시 명령은 `pg_restore --exit-on-error -h 127.0.0.1 -p 55438 -U diary_admin -d NEW_EMPTY_DB PATH_TO_PAIR_DUMP`다. 실제 대상 이름과 파일 경로를 대입한다. 기존 diary에 덮어쓰지 않는다.
4. 빈 복원용 데이터 폴더에 백업의 uploads를 복사하고 복원 DB용 postgres.json을 만든다. DATA_DIR과 PORT를 분리한 시험 서버에서 재로그인, 다른 방 접근 거부, 사진 열람, 글·잔액·소유권, 백업 이후 발생한 연결 해제·삭제를 대조한다. 그 뒤에만 사용 대상을 변경한다.
5. 전환 직전 SQLite 사본은 .diary/backups/snapshot-9uTugZ/pair.sqlite다. 원본 .diary/pair.sqlite도 유지했다. 전환 당시 사용자 행은 0건이었다. 이후 발생한 PostgreSQL 쓰기는 이 파일에 없다. 전환 후 구버전으로 돌아가야 한다면 먼저 새 변경분을 보존·대조한다.

## 이전과 회귀 시험

- [이전 스크립트](../server/migratePostgres.mjs)는 읽기 전용 SQLite에서 빈 PostgreSQL DB로만 복사한다. 실행 인자는 SQLite 파일, 대상 소유자용 JSON 파일, 앱 역할 이름 순이다. 세션을 제외하고 각 반환값을 원본과 비교하며 오류 시 거래를 취소한다. 별도 기기로 옮긴다면 파일형 사진은 uploads도 옮겨야 한다. 이 PC에서는 이미 실행했으므로 다시 실행할 필요가 없다.
- 아래 두 환경 변수는 시험용 PowerShell 창에서만 지정한다. 시험용 관리자와 앱 설정이 모두 diary_test를 가리켜야 한다. 시험 계정은 실제 사용자와 분리한다. 이전 및 브라우저 시험은 임시 DB를 생성하고 종료할 때 제거한다. 방 생성 시험은 diary_test에 합성 기록을 남긴다.

```powershell
npm.cmd run build
npm.cmd test
npm.cmd run test:postgres-start
$env:DIARY_TEST_OWNER = '.diary/diary_test-owner.json'
$env:DIARY_TEST_CONFIG = '.diary/diary_test.json'
npm.cmd run test:postgres
```

기존 자동 테스트에는 메모리 SQLite와 파일 기반 이전 테스트가 포함되어 있다. PostgreSQL 통합 검사는 별도로 실행한다. 실제 스마트폰과 외부 HTTPS 환경은 별도 검증 대상이다.
