---
name: create-pr
description: 현재 브랜치의 변경사항을 분석해 GitHub Pull Request를 생성한다. "PR 만들어줘", "PR 생성", "풀리퀘스트 올려줘", "create a PR", "open a pull request" 같은 요청이면 사용한다. 커밋은 됐고 리뷰를 요청하려는 상황이면 PR이라는 단어가 없어도 사용한다. 이 프로젝트(react-component-generator)는 한국어 템플릿, 그 외 프로젝트는 영어 템플릿으로 본문을 작성한다.
context: fork
---

# Create PR

현재 브랜치의 커밋을 분석해 템플릿에 맞는 본문을 만들고 `gh`로 PR을 생성한다.

이 스킬은 `context: fork`로 서브 에이전트에서 실행된다. 대화 기록이 없으므로 PR 내용은 전부 git 상태(커밋, diff)에서 파악한다. 호출 시 전달된 추가 지시(예: base 브랜치, draft 여부, 강조할 내용)가 있으면 그대로 따른다.

## 1. 사전 확인

아래를 병렬로 확인한다.

- `gh auth status` — 로그인되어 있지 않으면 중단하고 `gh auth login`이 필요하다고 보고한다.
- `git branch --show-current` — 현재 브랜치
- `gh repo view --json nameWithOwner,defaultBranchRef` — 저장소 이름과 기본 브랜치 (base 기본값)
- `git status --short` — 커밋되지 않은 변경이 있으면 PR에 포함되지 않는다는 점을 최종 보고에 적는다. 임의로 커밋하지 않는다.
- `gh pr list --head <현재 브랜치> --state open` — 이미 열린 PR이 있으면 새로 만들지 않고 그 URL을 보고한 뒤 끝낸다.

현재 브랜치가 base(`main` 등)와 같으면 PR을 만들 수 없다. 변경 내용에 맞는 이름으로 새 브랜치(`feat/...`, `fix/...`)를 만들어 이동한 뒤 진행한다. base보다 앞선 커밋이 없으면 "PR로 올릴 커밋이 없습니다"라고 보고하고 끝낸다.

## 2. 변경사항 분석

- `git log <base>..HEAD --format='%h %s%n%b'` — 커밋 목록과 본문
- `git diff <base>...HEAD --stat` 와 필요한 파일의 `git diff <base>...HEAD -- <path>`

커밋 메시지는 의도를, diff는 실제 변경을 알려준다. 둘이 어긋나면 diff를 믿는다. 분석한 내용에서 "무엇이 바뀌었나"와 "왜 바꿨나"를 분리해서 정리한다. 이유를 알 수 없는 부분은 추측해서 쓰지 말고 비워 두거나 커밋 본문에서 가져온다.

## 3. 템플릿 선택

저장소 이름(`gh repo view`의 `nameWithOwner`에서 owner를 뺀 부분)으로 고른다.

| 저장소 | 템플릿 | PR 제목 언어 |
| --- | --- | --- |
| `react-component-generator` | [references/template-kr.md](references/template-kr.md) | 한국어 |
| 그 외 모든 저장소 | [references/template-en.md](references/template-en.md) | English |

원격이 없어 저장소 이름을 알 수 없으면 현재 디렉터리 이름으로 판단한다. 선택한 템플릿 파일만 읽는다. 두 템플릿을 섞지 않는다.

## 4. 본문 작성

- 템플릿의 섹션 구조와 순서를 유지하고 각 항목을 채운다. 해당 사항이 없는 섹션은 지우지 말고 "없음"(en: "None")이라고 쓴다.
- 테스트 계획은 실제로 실행해 본 명령과 결과만 체크 표시한다. 실행하지 않은 것은 체크하지 않는다. 프로젝트의 테스트/빌드 명령은 `AGENTS.md`나 `package.json`에서 찾는다.
- 제목은 커밋 컨벤션을 따른다: `feat|fix|refactor|chore: 요약`. 70자 이내. 커밋이 하나뿐이면 그 메시지를 재사용해도 된다.
- 본문 마지막 줄은 템플릿 하단의 `Generated with Claude Code` 줄을 그대로 유지한다.
- 본문에 비밀 정보(키, 토큰, `.env` 내용)를 넣지 않는다.
- 이슈 번호가 커밋이나 브랜치 이름에 보이면 `Closes #번호`를 템플릿의 관련 이슈 항목에 적는다. 보이지 않으면 만들어 내지 않는다.

## 5. 푸시와 PR 생성

1. 원격에 브랜치가 없으면 `git push -u origin <브랜치>`로 올린다. 이미 있으면 필요한 경우에만 `git push`한다. force push는 하지 않는다.
2. 본문을 임시 파일에 쓰고 `gh pr create --base <base> --head <브랜치> --title "<제목>" --body-file <파일>`로 만든다. 줄바꿈이 있는 본문은 셸 인용 문제를 피하려고 `--body-file`을 쓴다.
3. 추가 지시에 draft 요청이 있으면 `--draft`를 붙인다.
4. 임시 파일을 지운다.

## 6. 보고

아래를 간결하게 보고한다.

- PR URL
- 사용한 템플릿(kr/en)과 base 브랜치
- 제목
- 주의할 점 (커밋되지 않은 변경, 실행하지 못한 테스트 등)

## 하지 말 것

- PR을 merge하지 않는다. merge는 사용자가 따로 요청할 때만 한다.
- 기존 PR을 임의로 덮어쓰거나 닫지 않는다.
- 사용자 변경을 대신 커밋하지 않는다. 커밋이 필요하면 `commit` 스킬을 쓰도록 안내한다.
