# 0단계 변경 정리와 1B 로컬 HTTPS 검증

## 사용 방법

이 PC에서만 [테스트 웹](https://127.0.0.1:8443/)을 연다. 자체 서명 인증서를 사용하므로 일반 브라우저에서는 경고가 나온다. Windows 인증서 저장소는 변경하지 않았다.

1. 서버가 꺼져 있을 때만 [start_stage1b.cmd](../start_stage1b.cmd)를 실행한다. 프로젝트 전용 PostgreSQL이 실행 중이어야 한다. 필요하면 [기동 안내](POSTGRES.md)를 참고한다.
2. [open_stage1b.cmd](../open_stage1b.cmd)를 실행한다. 별도 Chrome 프로필에서 이 테스트 인증서의 공개키만 예외로 지정한다. 일상용 브라우저와 구분한다.
3. 프로젝트의 `.artifacts/stage1b/data/invites.secret`을 로컬 편집기로 연다. stage_a와 stage_b에 각각 대응하는 key로 가입한다. 두 번째 계정은 별도 시크릿 창에서 사용하거나 로그아웃 후 전환한다. 방 생성 후 발급되는 연결 코드는 가입키와 별개다. stage_c와 stage_d는 다른 방 확인용이다. 가입 후에는 설정한 비밀번호로 로그인한다.
4. 가상 글과 사진만 사용한다. 같은 브라우저 프로필의 기기 기록은 계정 전환과 별도로 관리된다. 서버 백업에 기기 기록은 포함되지 않는다.
5. 직접 실행한 서버는 콘솔에서 Ctrl+C로 종료한다. 백그라운드 서버는 PowerShell에서 `Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 8443 -State Listen`의 OwningProcess와 해당 프로세스의 명령줄이 `node tools/stage1b.mjs start`인지 확인한 뒤 해당 PID만 종료한다. PostgreSQL 서비스는 유지한다.

## 0단계 기준

`codex/ux-p0`의 `c7ac9ef`와 당시 수정 20개, 미추적 10개를 함께 보존했다. 미추적 목록에는 계획서 한 개가 포함된다. `.artifacts/stage1b/baseline.json`에 599개 파일의 초기 SHA-256을 기록했다. 사본은 같은 폴더의 app에서 실행한다. 원본 브랜치와 인덱스를 유지하고 기존 작업은 아래 단위로 분류했다.

| 구분 | 함께 검토할 파일 |
|---|---|
| 첫 연결과 사진 카드 | BookHome, ModalRouter, Diary, Pairing, PhotoCard, invite, diary.css, photoCard.css, pictureBook.css, homeHud, invite.test, uxP0, UX-P0 |
| 저장과 복원 | backup, online, pair, personalSpace, SaveRecovery, useDiary, online.mjs, online.test, saveReliability.test, STABLE-P0 |
| 여행 일시정지 | travel/world.ts, scenePause.mjs |
| 공통 문서 및 실행 명령 | README, ARCHITECTURE_FLOW, CODE_MAP, package.json, [계획](superpowers/plans/2026-12-20-solo-to-pair.md) |

package.json의 test:ux와 test:scene-pause는 각각 해당 기능에 속한다. server/online.ts와 미추적 server/personalSpace.ts는 함께 유지해야 한다. 이번 1B의 서버 변경은 server/start.ts의 선택적 로컬 TLS 처리다. 일반 실행은 기존 HTTP와 역방향 프록시 구성을 유지한다.

## 재현과 운영 범위

Node 24, PowerShell 7, PostgreSQL 18, Chrome과 기존 node_modules를 사용한다. 소스 변경 뒤에는 서버를 멈추고 프로젝트 루트에서 순서대로 실행한다.

```powershell
pwsh -NoProfile -File tools/stage1b.ps1 prepare
pwsh -NoProfile -File tools/stage1b.ps1 test
pwsh -NoProfile -File tools/stage1b.ps1 start
```

prepare는 사본을 갱신하고 빌드한다. 기존 파일을 삭제하지 않으므로 원본에서 소스를 삭제한 경우 사본과 비교한다. 인증서 유효기간은 90일이며 갱신 시 서버와 테스트 Chrome을 닫고 tls 폴더를 별도 보관한 뒤 prepare를 재실행한다.

start는 기존 55438 클러스터의 테스트 전용 계정으로 독립된 diary_stage_ 접두사 DB를 처음 한 번 생성한다. DB와 업로드는 분리되지만 클러스터와 테스트 역할은 다른 시험 DB와 공유한다. 데이터 경로는 `.artifacts/stage1b/data`다. 이 경로, tls, chrome에는 접속 정보와 키가 있으므로 공유하거나 일반 빌드 산출물처럼 정리하지 않는다.

test는 18443에서 별도 임시 DB 두 개를 사용하고 종료 시 해당 시험 자료를 제거한다. [검증 코드](../tests/stageHttps.mjs)는 서버 재시작과 독립 DB 복원 각각에서 재로그인, WSS, 공동 글, 개인 글 비공개, 사진 바이트, 다른 방 접근 거부, 두 조합별 단일 결과를 검사한다.

## 확인 결과

- 기준 사본과 TLS 반영 사본에서 관리자·앱 빌드와 기본 테스트 각각 223/223 통과. 기존 test:ux의 초대, 키보드, 공유, 사진 카드 검사 통과.
- 기준 사본에서 test:postgres 10/10 및 후속 이전·브라우저 검사 통과. PostgreSQL 37개 테이블, 이전 표본 5행, 공동 WebP 26,438바이트. 원본 업로드 없이 복원한 사진과 다른 방 차단 확인.
- 1B HTTPS 검사에서 가입키 오류 403, 가상 계정 4개와 방 2개, 시간차 기여, 동일 요청 재시도, 재시작, 복원, WSS 수신 통과. 가입 요청 네 개를 동시에 보내면 기존 서버의 동시 비밀번호 처리 상한 2개로 일부 거절되어 순차 가입으로 검사했다. 서버 제한은 유지했다.
- 수동 서버는 초대 필수, 초기 계정 0개, 전용 DB 연결 1개를 확인했다. Chrome 390×844와 1366×768에서 첫 화면 HTTP 200, 보안 컨텍스트와 가로 넘침 없음을 확인했다.
- 로컬 근거는 `.artifacts/stage1b`의 verify.log, final-verify.log, ux.log, pg.log, https.log, view390.png, view1366.png에 있다.
- 외부 HTTPS, 실제 두 휴대폰, 이동통신망 전환, 처음 사용하는 사람의 발견성은 이번 범위에서 제외했다. 1A와 본편 통합은 대기 상태다.
- 여행 장면 검사도 통과했다. 12프레임 동안 WebGL 상태 조회는 홈 0회, 여행 12회, 숨김 모의 0회, 복귀 12회였다. 실제 기기 성능 측정은 포함하지 않았다.
