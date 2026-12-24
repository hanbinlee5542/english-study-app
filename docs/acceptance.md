# Dayling 기능별 확인 방법

[요구사항 정의서](../02_요구사항정의서.md)의 A01~A09를 기준으로 구현을 확인한다. 각 표의 파일 이름은 [테스트 폴더](../tests/) 아래 경로다. 개발에 사용한 데이터는 테스트 전용으로 만들었다.

## 사용자 흐름

| 번호 | 확인할 결과 | 자동 검사 |
| --- | --- | --- |
| A01 | 새 브라우저에서 홈의 학습 버튼을 누른다. 두 번째 문제의 임시 답안과 힌트는 다시 시작해도 남고 네 번째 문제에서 새로고침하면 같은 위치로 돌아온다. | [journey.spec.ts](../tests/journey.spec.ts) |
| A02 | 10개 중 두 번 틀리고 한 번 힌트를 쓰면 최초 정답률은 70%다. 틀린 두 문제를 보충해도 분모는 10이고 재도전 성공은 2회다. | [learning.test.ts](../tests/learning.test.ts), [report.test.ts](../tests/report.test.ts) |
| A03 | 같은 단어에서도 듣기만 틀리면 해당 영역을 복습한다. 이후 별도 세트에서 두 차례 독립적으로 맞히면 졸업하고 다시 틀리면 오답노트로 돌아간다. | [practice.spec.ts](../tests/practice.spec.ts), [learning.test.ts](../tests/learning.test.ts) |
| A04 | 재생이 막히거나 마이크를 거절해도 오답으로 남지 않는다. 연속 듣기가 중단되면 마지막 위치에서 다시 듣는다. | [voice.test.ts](../tests/voice.test.ts), [player.spec.ts](../tests/player.spec.ts), [practice.spec.ts](../tests/practice.spec.ts) |
| A05 | 두 브라우저가 같은 계정으로 한 문제를 열고 연결을 끊는다. 서로 다른 답을 낸 뒤 나중에 답한 쪽부터 연결한다. 두 응답이 모두 남고 첫 답만 집계된다. 여러 번 다시 동기화해도 같다. | 모의 인증과 기기 전송은 [cloud.spec.ts](../tests/cloud.spec.ts), 로컬 SQL과 병합은 [sync.test.ts](../tests/sync.test.ts) |
| A06 | 메모가 있는 항목을 공유 미리보기에서 확인하고 다른 계정으로 가져온다. 메모와 진도가 전송되지 않고 사본 편집은 원본에 영향을 주지 않는다. | [library.spec.ts](../tests/library.spec.ts), [cloud.spec.ts](../tests/cloud.spec.ts) |
| A07 | 준비한 영작 문제를 중단하고 인터넷을 끊는다. 새로고침 후 다시 풀고 백업한다. 테스트 프로필을 초기화하고 백업을 복원하면 풀이와 세트 기록이 일치한다. | [journey.spec.ts](../tests/journey.spec.ts), [preferences.spec.ts](../tests/preferences.spec.ts) |
| A08 | 320px 화면에서 다크 모드와 200% 글자 크기로 장문을 풀고 키보드로 다음 문제까지 이동한다. 문장과 버튼이 잘리지 않고 결과가 글자로도 보인다. | [accessibility.spec.ts](../tests/accessibility.spec.ts), [journey.spec.ts](../tests/journey.spec.ts), [stats.spec.ts](../tests/stats.spec.ts) |
| A09 | 11종의 문제에서 첫 답과 재도전을 확인한다. 사전 등록되지 않은 유사 표현은 스스로 비교할 수 있다. 선택형 기기 모델의 의견은 점수를 바꾸지 않는다. | [practice.spec.ts](../tests/practice.spec.ts), [comparison.test.ts](../tests/comparison.test.ts), [hints.test.ts](../tests/hints.test.ts) |

## 학습 중에 단어장 정리하기

1. 단어나 문장을 한 문제 풀고 해설의 북마크를 누른다. 처음 저장한 표현에는 기본 폴더가 표시된다.
2. **폴더 변경**을 누른다. 기존 폴더를 선택하거나 새 이름을 입력하고 만들면서 옮긴다. 검색 중 취소하면 원래 폴더에 남는다.
3. 폴더 이름을 누르면 해당 폴더의 저장 목록이 열린다. 새로고침해도 현재 계정에서 그 항목이 속한 폴더를 찾는다. 주소와 탐색 기록의 상태 값에는 폴더 이름을 넣지 않는다.
4. **학습으로 돌아가기**를 누르면 제출한 답과 점수가 유지된다. 문장 해설에서 단어를 따로 저장하면 문장과 단어의 저장 폴더는 서로 영향을 주지 않는다.

[practice.spec.ts](../tests/practice.spec.ts)의 C03 시험은 단어와 문장의 폴더 변경, 새로고침, 오프라인 복귀, 중복 제출 방지를 검사한다.

## 실행 순서

[설치와 실행 준비](../README.md)를 마친 뒤 실행한다. 설치용 빌드를 읽는 두 브라우저 검사 사이에는 미리보기 서버가 종료될 때까지 기다린다.

```sh
pnpm test
pnpm run build
pnpm run e2e
pnpm run test:mobile
pnpm run test:cloud
```

- `pnpm test`는 학습 규칙과 데이터 변환, 모의 IndexedDB, 로컬 PostgreSQL에서 실행한 이관 SQL을 확인한다. [학습 자료 검수 기준](content.md)에 따라 문항 중복, 허용 답안, 문법과 사전 연결을 검사한다.
- `pnpm run e2e`는 빌드된 앱을 별도의 Chrome 프로필에서 연다. 마이크, 기기 알림, 브라우저 내 문장 비교 모델에 의존하는 시험은 테스트용 응답을 사용한다.
- `pnpm run test:mobile`은 Chrome과 WebKit에서 화면 크기와 터치 입력을 모사한다. 키보드가 차지한 높이와 화면 확대는 시험 코드에서 재현한다.
- `pnpm run test:cloud`는 별도 개발 서버와 가짜 계정을 사용한다. 서버 응답 지연, 로그아웃 실패, 탭 간 전환, 게스트 합치기 선택, 서버의 계정 삭제 거절과 승인까지 확인한다. 실제 이메일을 보내지 않는다.

## 출시 전에 직접 확인할 항목

- **A04**는 iPhone Safari와 Android Chrome에서 설치 전후 각각 [마이크와 음성 시험](audio.md)을 진행한다. 실제 키보드, 잠금 화면에서의 음성 중단과 재개, 홈 화면 설치, 운영체제 알림과 [오프라인 자료](offline.md)를 확인한다.
- **A05**는 [계정 연결](cloud.md)을 마친 시험용 계정으로 PC와 휴대폰에서 반복한다. 이메일을 실제로 받고 로그인한 뒤 개인 자료가 없는 세트를 사용한다. 메모도 두 기기에서 다르게 편집해 사본이 보존되는지 확인한다.
- **A09**는 [기기 모델을 사용할 수 있는 환경](local-ai.md)에서 선택형 문장 비교를 점검한다. 모델이 없는 환경에서도 직접 비교와 다음 문제 이동이 동작해야 한다.
- 콘텐츠의 자동 점검으로 번역의 자연스러움이나 실제 학습 난이도를 판정할 수는 없다. 공개 전에는 수준별 문장, 다의어 문맥과 유사 답안을 사람이 읽고 확인한다.
