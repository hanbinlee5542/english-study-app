# 일반 업데이트의 시험 계정

[기본 운영 절차](beta-operations.md) · [시험 도구](../ops/trial-session/cli.mjs) · [서버 집계](../ops/trial-session/snapshot.sql)

운영자는 **최초 연결, 갱신 실패, 실제 메일 재확인이 필요한 경우**에만 별도 창에서 직접 인증한다. 이후 같은 Windows 사용자로 작업하는 배포 담당자가 자동 검사, 실제 서버 점검, 새 풀이와 동기화, 발행, 사후 확인까지 진행한다. 이 절차는 같은 주 버전의 일반 업데이트 전용이다. 긴급 수정, 최초 개방, 구조 변경은 기존 절차를 따른다. 앱 이용자의 로그인에는 변화가 없다.

## 한 번 연결하기

이전한 개발 PC에서는 `F:\영어공부 앱`을 저장소 루트로 사용한다. 실행 전 `git rev-parse --show-toplevel`로 확인하고, 이전 경로를 가리키는 의존성이 남았다면 `pnpm install --frozen-lockfile`로 다시 연결한다. 작업 기록과 배포 후보도 새 루트의 `.local` 아래에 둔다.

저장소 루트에서 현재 시험 서버와 같은 전체 등급 후보를 선택한다. Windows, PowerShell 7, 프로젝트에 맞는 Node와 pnpm, 설치된 Chrome이 필요하다.

```powershell
node ops/trial-session/cli.mjs status
node ops/trial-session/cli.mjs connect
node ops/trial-session/cli.mjs probe
```

- `status`는 보호된 저장값의 유무만 확인한다. 이미 연결돼 있으면 `connect`를 생략한다. `in-use`는 다른 창 또는 갱신 작업이 실행 중이라는 뜻이다. 같은 작업을 다시 열지 않는다.
- `connect`는 [시험 주소](https://check.dayling-study.workers.dev/)만 새 창에 연다. 사용자가 지정된 시험 이메일과 일회 번호를 그 창에 입력하면 자동으로 닫힌다. 같은 PC의 기존 Chrome 창과 프로필은 사용하지 않는다. 운영자·지인 계정으로 연결할 수 없다.
- `probe`는 [공식 세션 갱신](https://supabase.com/docs/reference/javascript/auth-refreshsession) 후 [서버 사용자 확인](https://supabase.com/docs/reference/javascript/auth-getuser), 시험 전용 권한과 앱 버전 확인, 운영 주소와 초대 관리의 거절, 새 Chrome의 자료 로딩을 확인한다. 확인 후 브라우저는 닫되 시험용 세션을 매번 로그아웃하지 않는다. 최초 연결 뒤 별도 프로세스로 두 번 실행해 두 번 모두 `verified`이고 새 메일이 없는지 확인한다.
- `node ops/trial-session/cli.mjs probe-pair`는 별도 저장소 두 개에서 같은 판본과 오늘의 풀이 수, 동기화 대기 0건을 비교한다. 문제를 제출하지 않으므로 새 양방향 풀이 증거에는 포함하지 않는다.
- 접근 토큰과 브라우저 상태를 파일로 내보내지 않는다. 갱신 값과 소유자·세션·환경 식별자는 [Windows DPAPI](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.protecteddata)의 현재 사용자 범위로 보호해 로컬 앱 데이터의 전용 폴더에 저장한다. 계정이 같은 Windows 프로세스는 신뢰 경계 안에 있다. 공유 PC 계정에서 사용하지 않는다. 다른 사용자나 PC에 복사하지 않는다. [Playwright의 인증 상태 주의사항](https://playwright.dev/docs/auth)도 참고한다.
- 인증번호, 메일 주소, 쿠키, 토큰, 프로필을 Git·로그·캡처·채팅에 남기지 않는다. 디버거, 네트워크 추적, 세션 녹화는 끈다. `forget`은 폐기할 때만 쓴다. 해당 시험 세션의 원격 로그아웃 결과와 로컬 삭제 여부를 확인한다. 원격 연결이 실패하면 원격 종료로 보고할 수 없다. [세션의 유효 기간과 회수](https://supabase.com/docs/guides/auth/sessions)는 서버 설정을 따른다.

## 업데이트 시작 전에

1. GitHub 로그인 계정과 대상 저장소, 정식판과 복구 후보, 현재 초대·기록·한도를 점검한다. 작업 전 기존 시험판에서 `probe`를 실행한다. 패키지 조립, 전체·선택 자동 검사, 복구 자료 보존, 두 주소의 기존 Worker 배포와 HTTPS 확인은 그대로 수행한다.
2. 연결된 프로젝트에서 [읽기 전용 SQL](../ops/trial-session/snapshot.sql)을 실행한다. 결과가 한 행이어야 한다. 현재 환경과 함수 메타데이터를 공식 관리 도구에서 갱신한다. 개인 주소, 키, 원본 문서는 포함하지 않는다. 아래 표의 필드만 담은 UTF-8 JSON을 로컬의 Git 제외 경로 `.local/qa-audit.json`에 준비한다. 각 전환과 풀이 전후에는 새로 수집한다. 생성 10분이 지난 상태로 확인을 진행할 수 없다.
3. 메일 공급자, 발신자, 자격 정보 또는 포털의 인증 설정이 바뀌면 `providerRevision`을 교체한다. 관리 도구가 알려 주지 않는 변경은 운영 변경 기록으로 확인한다. 발신자와 비밀 설정은 이 도구가 직접 읽지 않는다. 변경 여부를 확인할 수 없으면 이전 수신 근거를 재사용하지 않는다.

| 필드 | 근거 |
|---|---|
| `project`, `plan`, `status` | 현재 프로젝트 참조, 조직 요금제, 프로젝트 상태. 대상과 일치하는 정상 무료 프로젝트만 진행 |
| `edge` | 배포한 dayling-code의 slug, version, status, updated_at, verify_jwt, ezbr_sha256만 보관 |
| `providerRevision` | 발신 설정을 바꿀 때마다 갱신하는 비밀값 없는 운영 식별자. 동일한 설정이면 기존 값 유지 |
| `workerBudgetChecked`, `mailBudgetChecked`, `dictionaryF0BindingChecked` | Worker 무료 한도, 메일 무료 한도, 사전 F0 바인딩을 대조한 경우에 각각 true. 계정 전체 청구액이나 포털 재조회를 뜻하지 않는다 |
| `db` | 해당 시점 서버 집계의 한 행. 배열이나 전체 API 응답을 넣지 않는다 |

## 시험과 발행

```powershell
function Invoke-DaylingTrialCheck([string] $Step) {
  Get-Content -LiteralPath '.local/qa-audit.json' -Raw -Encoding utf8 |
    node ops/trial-session/cli.mjs $Step
  if ($LASTEXITCODE -ne 0) { throw '시험 계정 점검 중단' }
}
Invoke-DaylingTrialCheck plan
```

`plan`은 후보·검사 방식·메일 근거·대기 시험을 표시한다. 연결 여부는 권한 통과와 다르다. **아래 순서대로 한 단계씩** 진행한다. 전환문은 기존 서버 판정과 조건을 유지하고 현재 시험 계정의 권한 부여 시각과 세대, 등록 인원, 서버 풀이 수, 발송 오류, 집계 시각까지 확인한다. SQL을 만드는 도구에는 데이터베이스 관리 키가 없다. 배포 담당자가 연결된 동일 프로젝트에서 검토한 출력문을 적용한다. 반환된 전환 이벤트가 한 행인지 확인한 뒤 서버 상태를 다시 조회한다. 전환이 불명확하면 재시도부터 하지 않는다.

| 순서 | `Invoke-DaylingTrialCheck` 인수 | 수행할 일 |
|---|---|---|
| 1 | `trial` | 이전 판본의 시험 권한과 운영·관리 차단을 다시 확인한다. 시험판만 전환하는 SQL을 적용한다. 정식판은 유지한다. |
| 2 | `plan` | 새 집계로 trial 상태와 활성 후보, 검사 계획, 메일 판정을 확인한다. 새 수신 대기면 아래 절차를 따른다. |
| 3 | `pair` | 새 브라우저 저장 공간 두 개에 같은 시험용 세션을 적용한다. 음원 56건을 검사하고 서로 다른 두 문제를 하나씩 제출한다. 반대쪽과 재실행 후 건수, 설정 복원, 미전송 0건을 확인한다. |
| 4 | `publish` | 새 집계에서 서버의 풀이와 완료 세트가 각각 2개 증가했고 미완료 세트 수와 설정은 같은지 확인한다. 현재 권한을 다시 확인하고 전체·선택 검사 결과와 서비스 근거가 일치하면 정식 전환문을 적용한다. 추가 개방 승인이나 실기기 대기는 없다. |
| 5 | `postflight` | 두 실제 주소에 대해 `pnpm run beta:sites`, `node scripts/check-beta-browsers.mjs`와 Worker 버전·보호 경로·이전 기록 대조를 다시 마친다. 새 집계로 정식판과 기존 복구판, 권한, 새 브라우저의 자료 로딩을 확인한다. 불일치 시 기존 중지·복구 절차를 따른다. |

서버 변경 전 `check`와 `beta`가 모두 동일한 새 후보와 직전 정식판을 포함해야 한다. 파괴적인 초기화, 관리자 대리 로그인, 토큰 직접 발급은 하지 않는다. 실제 서버에 연결한 두 Chrome 저장소만 `two-client-online`으로 기록한다. 휴대폰 실측이나 새 메일 수신으로 집계하지 않는다.

## 메일과 중단 복구

- `received`는 사용자 수신 확인과 해당 시험 계정의 실제 인증 시각이 있는 원본이다. 도입 시 이미 발행된 판본은 기존 원본과 동일한 설정을 대조한 뒤 `anchor`로 한 번 연결한다. `anchor` 자체는 메일을 요청하지 않는다.
- `reused`는 이전 실제 근거의 후보, 시각, 해시를 표시한다. 원본까지 모든 연결에서 환경·발신 설정 이력·배포 함수·서버 권한 함수·시험 좌석·로그인 화면·Worker·의존성과 관련 Git 변경을 확인한다. 새 판본에 과거 수신 파일을 복사하지 않는다. 전체 검사와 실제 양방향 동기화 요건은 그대로다.
- 학습 자료를 교체했다면 [추가 대조](../ops/trial-session/material-review.mjs)를 수행한다. 자료 버전은 이전·다음 명세에서 읽은 번호만 바뀌어야 한다. 생성 자료는 지정한 세 파일의 수정만 허용한다. 실행 도구까지 달라지면 검토한 오프라인 제작 도구의 이전·이후 Git 파일 식별자와 변경 종류가 **전체 목록과 일치**해야 한다. 306→307 검토에는 보호된 음성 묶음의 저장 방식만 바꾼 빌드 변경이 포함된다. 307→308은 단어·발음 제작과 학습 기록 이전 검사에 쓰는 오프라인 도구 6개의 변경만 따로 대조한다. 두 목록을 섞거나 일부만 일치하면 거부한다. 로그인 전 공개 파일 14개를 이전과 현재 두 폴더에서 읽어 각각 검사하고, 보호된 패키지 구성과 Worker 설정도 비교한다. 누락, 그 밖의 도구 변경, 인증·발송·의존성 변경은 이전 수신 기록으로 통과할 수 없다.
- 앱 로그인 연결, 실제 메일 수신, 외부 서비스 관리 계정은 따로 확인한다. `dictionaryF0BindingChecked`는 두 Worker의 전용 키·등급 설정과 시험 계정에서 허용된 무료 사전 경로를 가리킨다. Azure 포털의 요금제나 월 잔여량은 별도 조회 결과로만 보고한다.
- `required`는 새 확인이 필요하다는 뜻이다. 사용자가 가능할 때만 `node ops/trial-session/cli.mjs reconnect`를 실행한다. 새 창에서 사용자가 직접 인증하고 실제로 받은편지함에 도착했다고 확인한 뒤, 새 집계로 `confirm-inbox`를 실행한다. 기존 미확인 항목이 남아 있어도 독립 시험은 이어간다. 손상된 증거가 있으면 그 원인을 먼저 조사한다.
- `reauthentication`이면 시험판 전환 전에는 `connect-before`, 전환 후에는 `connect`로 다시 연결한다. 네트워크 오류나 429·5xx 응답은 복구 후 같은 단계에서 재개한다. 권한 회수, 운영 채널 노출, 권한 판정 불일치가 있으면 발행을 중지한다. 설정을 변경해 접근 제한을 풀지 않는다.
- 후보별 진행 상태는 `.local/editions/<후보>/results/trial-session/`에 남는다. 제출 전 중단은 재개할 수 있다. 이미 끝난 두 풀이를 재전송하지 않는다. `reconcile`은 전송 여부가 불명확하거나 서버 집계가 달라졌다는 뜻이다. 전송 시각과 건수, 두 방향 동기화 완료 여부를 확인하기 전에는 재제출하거나 기록을 지우지 않는다. 실제로 관찰하지 못한 방향을 통과 처리하지 않는다.
- 시험 계정의 임의 학습이나 검색값은 먼저 정리한다. 도구는 예상하지 못한 설정, 날짜 경계, 권한·할당량·기록 이상을 만나면 중지한다. 운영자와 지인 기록을 바꾸지 않는다.

## 도구 자체 점검

```powershell
node --test ops/trial-session/session.test.mjs ops/trial-session/policy.test.mjs ops/trial-session/material-review.test.mjs ops/trial-session/exercise.test.mjs
node ops/trial-session/mock.mjs
```

첫 명령은 Windows 보호 저장소의 임시 영역, 만료·회수·오류·중단 사례, 임시 PostgreSQL의 전환과 복구를 확인한다. 두 번째는 조립된 후보와 Chrome이 필요하며, 외부 통신을 차단한 시험 계정 모의 환경에서 실행한다. 이 결과만으로 실제 서비스 근거를 만들 수 없다.
