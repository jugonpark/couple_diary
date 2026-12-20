# 브랜치와 검증

기존 [couple_diary](https://github.com/jugonpark/couple_diary)에서 `main`은 검증한 기준 버전, `develop`은 다음 변경의 통합 브랜치로 사용합니다. 배포는 별도 작업입니다. 브랜치를 바꿔도 로컬 DB와 사진 폴더는 바뀌지 않습니다. 가상 계정은 [격리 개발 서버](DEVELOPMENT.md)를 사용하세요.

## 기능 작업

작업 폴더가 깨끗한지 먼저 확인합니다. 아래 예시의 마지막 이름은 작업에 맞게 바꿉니다.

```powershell
git status --short
git switch develop
git pull --ff-only origin develop
git switch -c codex/diary-preview
npm.cmd ci --no-audit --no-fund
npm.cmd run verify
```

수정 후 검증을 반복합니다. 변경한 파일만 지정해 스테이징하고 `git diff --cached --stat`, `git diff --cached --check`, `git diff --cached`로 검토한 뒤 커밋합니다. `git push -u origin HEAD` 후 `develop`을 대상으로 초안 PR을 엽니다. 검증이 끝난 변경은 `develop`에 통합하고 출시할 때 `develop`에서 `main`으로 PR을 엽니다. 긴급 수정은 `main`에서 시작하고 수정 후 `develop`에도 반영합니다.

## 검증 범위

- [Verify](../.github/workflows/verify.yml)는 두 브랜치로의 푸시와 PR에서 Node.js 24로 잠금 파일을 설치하고 `npm run verify`를 실행합니다. 관리 화면과 앱 빌드, 기본 테스트를 포함합니다. 브랜치 보호 규칙이나 자동 배포는 설정하지 않습니다.
- 로컬 PostgreSQL과 Chrome이 필요한 테스트는 [관리자 검증 절차](ADMIN-P2.md)를 따릅니다. 브라우저 테스트 중 같은 폴더를 재빌드하면 테스트가 실패할 수 있습니다.
- 이 저장소에는 공개 가능한 코드와 합성 테스트 데이터만 올립니다. 실제 문의·사진·일기, 인증 정보, DB 덤프, 로그, 브라우저 캡처는 제외합니다. 무시 규칙은 이미 추적 중인 파일에는 적용되지 않습니다.

## 이전 상태 확인

ADMIN-P2 검증 기준은 `admin-p2-baseline` 태그로 표시합니다. `git show --stat admin-p2-baseline`으로 내용을 보고 `git worktree add --detach ../couple-diary-review admin-p2-baseline`으로 별도 폴더에 꺼낼 수 있습니다. 공개된 변경을 취소할 때는 원인 커밋을 확인하고 `git revert`로 취소 커밋을 만듭니다. DB와 사진은 Git에 없으므로 [백업·복원 안내](POSTGRES.md)를 별도로 따릅니다.
