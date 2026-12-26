# 지인 전용 정식 출시와 복구

[배포 현황](beta-status.md) · [인수 기준](../04_지인전용_정식출시_요구사항정의서.md) · [자료 검증](validation-progress.md)

> **2026.12.26 변경**  첫 출시 대상은 Pre-A1~C2 전 등급 v1.0.0이다. 지정 계정으로만 시험하고, 모든 검사를 통과하면 같은 후보를 초대 명단에 바로 개방한다. A2까지의 초급판은 지인에게 열지 않는다.
>
> 명령과 주소에 있는 `beta`는 기존 저장 경로와 로그인 상태를 유지하기 위한 내부 이름이다. 버전은 `package.json`에서 읽는다. 최초 정식판은 `v1.0.0`이고 이후에는 더 높은 정식 버전을 사용한다.

### 첫 정식 출시 준비

- [서버의 정식판 검사](../supabase/migrations/20261226012422_dayling_formal_release.sql)에 이어 [휴대폰 오프라인 시험 기준](../supabase/migrations/20261226025137_dayling_mobile_offline_checks.sql)을 적용한다. 두 번째 변경은 출시 판정 함수만 교체한다. 기존 이용 권한, 오프라인 168시간 제한, 학습 기록과 초대 명단은 유지한다.
- 서버에서 적용한 이력과 파일 이름을 맞췄다. [초대 권한](../supabase/migrations/20261224161959_invite_only_beta.sql), 정식판 검사, 휴대폰 오프라인 시험 기준의 이전 파일 시각은 순서대로 `20261224145000`, `20261226010724`, `20261226023917`이었다. 세 파일은 서버의 SQL과 내용이 같아 서버에 다시 적용하지 않았다. 이전 이름으로 관리하는 별도 환경에서는 변경 이력과 내용을 먼저 대조한다.
- 출시 기준 `dayling-all-v2`는 자동 8묶음, 실제 서비스 7항목, 실기기 4환경을 요구한다. PC 오프라인 시험은 최초 출시와 후속 업데이트의 모든 단계에서 제외한다. 이전 기준으로 만든 보고서는 개방에 쓸 수 없다. 같은 후보의 자동 검사를 마친 뒤 `trial`로 운영자 현황을 새로 반영한다. 이때 기존 풀이 기준값과 후보 식별자가 유지되는지 확인한다.
- [후보 조립](../scripts/build-beta.mjs)은 전 등급으로 고정했다. [이전 판본](../scripts/beta-previous.ts)의 자료를 함께 보관해도 초급판은 시험 주소에서 전환을 마칠 때까지만 쓸 수 있다. 지인용 주소의 허용 목록에는 넣지 않는다.
- [서버 발행](../scripts/beta-first.ts)과 [후속 전환](../scripts/beta-transition.ts)은 한 문장으로 적용할 SQL을 만든다. 첫 출시, 일반 업데이트, 긴급 수정의 판정 근거를 섞지 않는다.

### 기존 초급 후보 보관

활성 후보는 저장소 루트의 `.local/candidate.json`으로 확인한다. 이전 시험판을 조사할 때만 `Set-Location -LiteralPath .local/beta-intro`로 이동해 `node scripts/beta-status.mjs`를 실행한다. 커밋 `a75382f`의 별도 Git 작업 트리에서 당시의 로컬 증빙을 확인할 수 있다. 후보 번호 `0.1.0-beta.907e2d41`, 자료 `2026.12.24.8`, iPhone Safari의 온라인 확인과 설치판의 인식 중단을 기록했다. 설치판의 마이크 거부 후 대체 채점만 미확인이다. 교체 후에는 저장소 루트로 돌아가 새 후보의 `results`에서 증빙을 새로 기록한다. 개발판의 집계나 새 빌드를 기존 후보에 덮어쓰지 않는다. 로컬 증빙은 공개 저장소에 포함되지 않는다.

## 1. 환경과 권한

| 환경 | 입장 | 학습과 저장 |
|---|---|---|
| 개발용 localhost | 개발판의 게스트 또는 개발 계정 | 개발판 원본은 이 환경에만 둔다. 주소가 달라 기기 저장소도 분리된다. |
| [기기 시험](https://check.dayling-study.workers.dev/) | 서버에 지정한 외부 시험 계정 한 개 | `trial`과 일치하는 자료만 받는다. 지인 권한이나 명단 조회 권한은 부여하지 않는다. |
| [지인용](https://beta.dayling-study.workers.dev/) | 현재 초대를 가진 이메일과 운영자 | `live`가 비어 있으면 지인 입장을 거절한다. 운영자는 개방 전에도 관리만 할 수 있다. |
| [초대 관리](https://beta.dayling-study.workers.dev/#manage) | 지정한 운영자 | 지인을 등록·검색·회수·재초대한다. 다른 사람의 학습 기록은 열지 않는다. |

두 주소의 로그인 화면은 공개된다. Cloudflare의 [Worker 우선 실행](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/)을 켜고 [버전별 미리보기](https://developers.cloudflare.com/workers/configuration/previews/)를 끈다. Worker가 주소·허용 경로를 검사한다. 자료를 요청할 때마다 Supabase가 사용자·세션·초대·계정 종류·공개 상태를 다시 확인한다. 학습 파일의 식별자와 앱·자료 버전·등급·커밋이 모두 일치해야 한다. 서버가 거절하면 동기화도 중지한다.

공개 자산 14개 중 서비스 워커 자체를 제외한 13개만 인증 전 캐시에 넣는다. 학습 파일은 허가가 확인된 후 기기·세션·버전에 연결한다. 정상 응답, 다운로드 및 파일 검증, 기기 저장이 끝나야 오프라인 이용을 안내한다. 로그인 화면의 오프라인 재실행과 인증 뒤 오프라인 학습을 구분한다.

### 메일 연결

1. 운영자가 [Brevo 발신자](https://app.brevo.com/senders/list)에서 본인 소유 주소의 [인증 상태](https://help.brevo.com/hc/en-us/articles/208836149-Create-a-new-sender-From-name-and-From-email)를 확인한다. 계정 가입과 휴대폰 인증만으로 메일 수신 성공을 기록하지 않는다.
2. [Supabase의 함수 비밀값](https://supabase.com/docs/guides/functions/secrets)에 `BREVO_SENDER_EMAIL`과 `BREVO_API_KEY`를 저장한다. 발신 이메일과 [전용 API 키](https://help.brevo.com/hc/en-us/articles/40159485019794-Create-and-manage-your-API-keys)를 각각 사용한다. [권한](https://help.brevo.com/hc/en-us/articles/40158285046930-About-API-key-permissions)은 Restricted에서 Transactional email만 All로 둔다. 클라이언트, Git, 대화, 스크린샷, 점검 로그에 키나 코드를 넣지 않는다.
3. `node scripts/check-beta-connection.mjs`로 메일을 보내지 않고 연결을 확인한다. `503 secrets incomplete`이면 설정 두 항목과 프로젝트 대상을 확인한다. `configured`는 함수와 권한 검사 준비를 뜻한다. 등록된 발신자의 실제 발송 가능 여부는 다음 단계에서 확인한다.
4. 사용자가 지정한 Gmail로 시험판에서 한 번만 요청한다. 받은 코드 입력은 요청한 창에서 사용자가 직접 한다. 성공 여부·도착 시간·스팸함 여부와 서버의 처리 결과만 남긴다. 사용자가 자리를 비운 동안에는 발송하지 않는다. 에러가 나면 발송 단계, 공급자 상태 코드, 실패 횟수만 확인한다. 무료 계정의 발신 제한과 스팸함도 확인한다. 60초 이내 중복 요청이나 일괄 발송으로 확인하지 않는다.

### 발송 접수 뒤 메일이 오지 않을 때

- 앱의 요청 응답은 초대 여부를 숨긴다. 서버의 `ready`는 메일 API가 요청을 접수했다는 의미다. [Brevo 발송 기록](https://app.brevo.com/transactional/email/logs)에서 요청 시각과 제목이 같은 행의 [처리 이력](https://help.brevo.com/hc/en-us/articles/360021533839-Manage-your-transactional-logs-and-email-previews)을 확인한다. 미리보기에는 인증번호가 표시될 수 있다. 기록에는 오류 분류와 시각만 남긴다.
- `Sent` 이후 `Error`가 발생하고 발신자가 유효하지 않다고 표시되면 해당 API 키를 만든 계정에서 `BREVO_SENDER_EMAIL`과 정확히 같은 이메일이 `Verified`인지 확인한다. 운영자 계정, 발신자 인증, 시험 메일 수신은 별도 절차다. 발신자가 빠진 경우 [발신자 추가](https://help.brevo.com/hc/en-us/articles/208836149-Create-a-new-sender-From-name-and-From-email)에서 해당 주소를 인증한다. 기존 키와 사용 중인 다른 발신자는 유지한다.
- 해결 후에는 시험판에서 새 번호를 한 번만 요청한다. 발송 기록의 재전송 버튼은 사용하지 않는다. 새 요청을 받으면 이전 요청은 무효가 된다. [Gmail 전체 검색](https://support.google.com/mail/answer/7190?hl=ko)에서 `in:anywhere subject:Dayling`으로 스팸함까지 확인한다. 메일로 도착한 최신 코드만 요청한 창에 입력한다.

## 2. 같은 후보로 시험하기

현재 운영판이 없는 최초 출시 단계에서는 먼저 두 실제 주소의 상태와 `trial`, `live`, `report.candidateId`를 확인한다. 기존 시험판의 `.local/candidate.json`과 해당 폴더를 보관한다. 새로 만든 정식 후보의 `.local/candidate.json`은 `.local/editions/<후보 식별자>`와 그 안의 `results`를 가리킨다.

앱, 콘텐츠, 빌드 입력, 접근 규칙, 배포 파일이나 [검사 계획 목록](../scripts/beta-verification.ts) 밖의 배포 소스가 바뀌면 새 후보를 빌드하고 모든 검사를 다시 진행한다. 문서 변경은 배포 파일에 영향을 주지 않는다.

앱과 서버의 학습 동작을 바꾸지 않고 검사 계획만 개정할 때는 목록에 있는 파일의 이름과 내용을 함께 확인한다. 판정 정책과 파일별 SHA-256으로 계산한 `verification`이 다르면 예전 자동 로그 8묶음은 모두 무효가 된다. 시험 도중 바뀐 경우에도 새 결과를 저장할 수 없다. 같은 후보의 기존 실기기·서비스 관찰은 식별자, 관찰 시각과 원문을 대조한 뒤 여전히 필요한 동작에 한해 보존한다. 변경되거나 누락된 실측 결과를 다른 판본 또는 모의 시험으로 채우지 않는다.

새 빌드는 [미디어 음성 준비](audio.md#미디어-음성-준비)를 먼저 실행한다. 이미 고정한 후보에는 음성을 따로 덧붙이지 않는다. 초대 권한과 현재 판본을 요청마다 확인하며, 한 번에 해당 문구의 MP3만 내려보낸다. 음성 묶음의 직접 접근과 권한 회수 후 재생 요청도 배포 검사에 포함한다.

기존 시험판이 있으면 첫 명령 전에 `.local/candidate.json`의 `localid`를 서버의 후보 번호와 대조한다. 기존 시험판이 없는 첫 설치에서만 `--replace-trial --from $previous`를 생략한다.

```powershell
$previous = (Get-Content -Raw -Encoding utf8 .local/candidate.json | ConvertFrom-Json).localid
pnpm run beta:build --replace-trial --from $previous
pnpm run beta:verify
pnpm run beta:status
```

- `--replace-trial`은 운영판이 비어 있는 상태에서만 적용한다. 변경 전 시험판 자료의 원본 파일과 배포 환경이 일치해야 한다. 이전 시험용 앱이 열려 있으면 풀이를 저장하고 모든 창을 닫았다가 다시 연다. 서버에 운영 이력을 만들지 않는다.
- `beta:build`는 검증 집계와 현재 소스를 대조한다. 정상 판정된 뜻과 예문, 문장, 필요한 과거 이력만 복원해 검사하고 전용 파일을 만든다. 모의 후보나 개발 빌드 `dist/`는 게시하지 않는다.
- `beta:verify`는 자료 재검사, 단위·통합 시험, 개발판 빌드, 로컬 Cloudflare 실행 시험, 초대 전용 브라우저 시험, 기존 PC·모바일 모사·모의 동기화 시험을 실행한다. 나눠 실행할 때는 `validation unit build gateway beta pc mobile cloud` 중 시험 이름을 인수로 준다. 가상 API와 임시 DB로 시험한 결과를 실제 수신·실기기 증거로 쓰지 않는다.
- [로컬 Worker 시험](../scripts/check-beta-runtime.mjs)은 두 환경에서 실제 라우팅, 권한 거절 후 재확인, 허가 시 파일 해시, 메일 응답 형식과 리디렉션 거절을 검사한다. 권한 서버와 메일 서버는 127.0.0.1로 대체한다.
- PC 프로젝트는 온라인으로 재실행한다. `@phone-offline` 시나리오는 휴대폰 모사에서만 실행한다. 두 환경이 공유하는 채점·복원 검사는 [연결 상태 확인](../tests/offline.ts)으로 분리한다. 실제 주소의 공개 화면도 PC는 온라인, 휴대폰 모사는 온라인과 오프라인을 각각 검사한다.
- 휴대폰 전용인 경우 `setPhoneOffline`을 사용한다. [업데이트 확인](../tests/update.spec.ts)처럼 기본 시험을 확장해 등록한 경우에도 `@phone-offline`을 지정한다. 프로젝트가 휴대폰과 터치를 모두 지원하고 해당 태그가 있을 때만 연결 상태를 전환한다. 공통 검사에서는 `studyConnection`을 사용한다. 별도의 브라우저 연결 전환 코드는 [단위 검사](../tests/betaEligibility.test.ts)에서 차단한다.
- 후보 폴더의 자산이나 시험 로그가 변경되면 기록을 재사용하지 않는다. 시험이 진행 중일 때도 완료 수를 임의로 채우지 않는다. 필수 항목이 남아 있을 때 상태 명령의 비정상 종료는 의도한 개방 보류 동작이다.

### 닫힌 상태로 주소 준비

무료 주소와 계정, 현재 배포된 Worker 버전, 서버의 `trial`과 `live`를 먼저 확인한다. 아래 게시 명령은 **최초 개방 전**에만 이 순서로 사용한다. 같은 버전이 이미 올라가 있으면 주소 확인부터 실행한다. 다른 운영 버전이 있으면 먼저 유지할 자료와 복구 대상을 정한다.

```powershell
$edition = (Get-Content -Raw -Encoding utf8 .local/candidate.json | ConvertFrom-Json).path
pnpm exec wrangler deploy --dry-run --config "$edition/check.jsonc"
pnpm exec wrangler deploy --dry-run --config "$edition/beta.jsonc"
pnpm exec wrangler deploy --config "$edition/check.jsonc"
pnpm run beta:sites check
pnpm exec wrangler deploy --config "$edition/beta.jsonc"
pnpm run beta:sites beta
node scripts/check-beta-browsers.mjs
```

[설정](https://developers.cloudflare.com/api/workers/legacy/scripts/script-and-version-settings/methods/get/)에서 채널, 허용 주소, 서버 대상, 공개 클라이언트 설정, 판본 목록, 자산 바인딩을 대조한다. 공개 파일 전체의 해시와 보안 헤더를 확인한다. 로그인 전 거절할 경로는 공통 7개와 판본별 4개다. 한 판본은 11개, 직전 판본을 함께 제공할 때는 15개다. 설정 원문은 로그에 보관하지 않는다. Worker의 하위 요청은 `redirect: 'manual'`로 처리하고 리디렉션 응답을 거절한다. 이 실행 환경에서 지원하지 않는 리디렉션 값은 권한 서버에 도달하기 전에 실패할 수 있다.

## 3. 시험 계정과 실제 증거

[첫 배포 명령](../scripts/beta-first-statement.mjs)은 SQL을 출력한다. 대상은 기존 영어 앱 Supabase 프로젝트 하나다. 후보와 DB 상태가 바뀌지 않았음을 확인하고 출력된 한 문장을 그 프로젝트에 적용한다. 성공하면 이벤트 한 행이 반환된다. 0행이면 현재 판본·명단·메일 한도·증거를 다시 확인한다.

| 단계 | 명령 | 결과 |
|---|---|---|
| 격리 시험 | `node scripts/beta-first-statement.mjs trial` | 자동 시험과 두 실제 HTTPS 검사가 모두 통과했을 때만 지정한 시험 계정용 `trial`과 운영자 보고서를 준비한다. 지인용 `live`는 비워 둔다. |
| 시험판 교체 | `node scripts/beta-first-statement.mjs replace-trial <기존_후보_ID>` | 지인 개방 전에만 사용한다. 기존 시험판의 정확한 식별자와 자료, 새 후보의 자동 시험·실제 주소 결과가 모두 일치할 때 시험 계정만 전환한다. |
| 판정 | `pnpm run beta:status` | 빠진 자동 검사·실제 서비스·실기기 확인을 나눠 출력한다. 미확인은 보류다. |
| 첫 개방 | `node scripts/beta-first-statement.mjs publish` | 모든 항목이 통과했을 때만 발행문을 출력한다. 적용 시에도 시험판 일치, 실제 운영자 인증, 시험판 학습 기록 존재, 초대 및 발신 한도를 검사한다. |

시험판 설정 시 지정된 시험 계정에 저장된 풀이 수를 기록한다. 같은 후보의 현황을 갱신해도 기준값은 유지된다. 첫 발행과 후속 업데이트 모두 시험판 전환 후 새로 저장된 풀이가 있어야 한다. 과거 기록만으로 개방할 수 없다. 대상 후보에서 확인한 관찰 결과만 등록한다. 영수증에 이름·주소·인증번호·답안·메모·세션 값을 남기지 않는다. 실제 인수 시험 결과는 담당자가 확인한 범위에서만 기록하고, 미완료·재시험 대기는 해당 증거를 무효화한다. 체크박스나 자동 집계로 실제 통과 기록을 만들지 않는다.

| 증거명 | 기록 전 확인할 내용 |
|---|---|
| `check-https`, `beta-https` | `pnpm run beta:sites`가 두 실제 주소를 재점검하고 생성한다. |
| `external-mail` | 지정한 외부 메일 수신, 요청한 창의 1회 인증 성공, 실수신 시간과 받은편지함 분류 |
| `invited-study` | 지정 계정이 시험판에서 학습을 시작하고 문제를 푼 뒤 재실행해 진도와 저장·전송을 확인한다. 정상 계정의 초대 관리 접근 차단도 확인한다. |
| `two-device-online` | 같은 계정으로 PC → 휴대폰과 휴대폰 → PC 양방향을 확인한다. 각 방향의 실제 기기 표시와 서버 집계를 대조하고 `pcToPhone`, `phoneToPc` 둘 다 확인해야 한다. |
| `operator` | 운영자 로그인, 실제 등록한 대상의 상태, 명단 관리와 권한 거절 확인. 중복·회수·재초대는 승인된 시험 대상에서만 추가로 확인한다. |
| `free-tier` | 계정의 무료 사용 상태, 발송 가능 상태, 메일·요청·저장·전송량의 잔여 한도 확인 |
| `iphone-browser`, `iphone-installed` | 실제 iPhone Safari와 홈 화면 앱 각각의 기기·OS 및 해당 범위의 필수 동작 |
| `android-browser`, `android-installed` | 실제 Android Chrome과 홈 화면 앱 각각의 기기·OS 및 해당 범위의 필수 동작 |

### 정식판 실기기 종합 시험

시험용 앱의 설정에서 버전 뒤 괄호 안 여덟 자리를 확인한다. 이 값은 실제로 열린 학습 파일의 `release.id` 앞 8자리다. 같은 v1.0.0 안에서도 시험판을 교체하면 이 값이 바뀐다. 이전 판본이 열리면 풀이를 저장하고 시험 앱과 같은 주소의 창을 모두 닫았다가 다시 연다. 기록을 지우거나 앱을 재설치할 필요는 없다. 시험 기록에는 전체 후보 식별자를 사용한다.

T06·T07은 최초 출시할 전 등급 후보에서 한 차례 진행한다. iPhone 실기기 확인은 운영자가 요청할 때까지 보류한다. 이 기간에 미확인 결과를 통과로 집계하거나 초대 명단에 학습을 개방하지 않는다. 같은 후보에서 모든 필수 확인이 끝나면 별도의 베타 운영이나 재승인 없이 정식 출시한다.

iPhone Safari, Android Chrome과 각각의 홈 화면 앱에서 로그인, 대표 학습, 듣기, 말하기 재시도, 마이크 권한 거부 후 입력 채점, 화면 잠금 후 복귀와 오프라인 재실행을 확인한다. iPhone은 무음 설정에 따른 재생도 확인한다. 네 환경 중 한 곳이라도 결과가 빠지면 개방을 보류한다.

PC와 휴대폰에서는 같은 계정으로 온라인 상태를 유지한 채 양방향 동기화를 확인한다. 양쪽 풀이 수와 서버 집계를 대조하고 미전송 0건을 확인한다. PC의 네트워크 또는 특정 탭의 연결을 끊는 단계는 없다. 역순 전송과 최초 성적·진도·오답·메모 보존은 격리된 휴대폰 모의 환경과 로컬 DB에서 자동 검사한다. 별도의 실기기 병합 시험이나 면제용 기록을 만들지 않는다. 개발용 기록은 자동 이관하지 않는다.

[판정 코드](../scripts/beta-eligibility.ts)는 같은 이름의 원본과 JSON을 짝지어 검사한다. 자동 시험은 후보 번호로 시작하는 `.log`, 나머지는 개인 정보를 뺀 관찰 기록 `.txt`를 보관한다. 기록에는 `candidate`(후보 식별자), `at`(UTC), `passed`, `hash`(원본 바이트의 SHA-256)를 넣는다. 자동 시험은 `tests`와 `verification`을 기록한다. 로그 첫 줄의 후보 번호, 시작 시각, 묶음 이름, 검사 계획 식별자까지 대조한다. 실기기 결과에는 `model`, `os`, `browser`, `installed`와 실제 확인한 `signIn`, `study`, `listening`, `retryMic`, `deniedMic`, `typedFallback`, `resume`, `offline`을 기록한다. iPhone 두 환경은 `silentMedia`도 필요하다. 기기에서 실행하지 않은 항목은 미확인으로 남긴다. 기존 시험판의 보류 기록으로 통과할 수 없다.

### 첫 인증과 기록 확인

지인용 주소에서 초대된 이메일로 인증한다. 홈 화면에 설치할 사람은 아이콘으로 연 뒤 인증하면 같은 앱에서 로그인 상태를 이어 쓰기 쉽다. 같은 브라우저나 앱에서는 저장된 로그인을 자동 갱신하면서 서버에서 초대 권한을 확인한다. 로그아웃, 앱·사이트 데이터 삭제, 로그인 갱신 실패 또는 저장소가 분리된 환경에서는 다시 인증해야 할 수 있다. 168시간은 마지막 권한 확인 이후 오프라인으로 학습할 수 있는 상한이다.

풀이·진도·복습 기록·메모는 기기에 먼저 저장하고 연결되면 계정별로 동기화한다. 설정 → 계정에서 ‘미전송 0건’과 마지막 완료 시각을 확인한다. 다른 기기에서 이어갈 때는 같은 이메일을 사용한다. 미전송이 남으면 인터넷에 연결해 ‘지금 동기화’를 실행하고 저장 완료 전까지 앱 데이터를 지우지 않는다.

## 4. 실제 개방과 복구

1. 사용자에게 받은 실제 참여자만 등록한다. 운영자가 직접 관리 화면에 입력한다. 지인에게 임의로 메일이나 카카오톡을 보내지 않는다.
2. 재개 시 프로젝트의 활성 상태와 주소·메일·유료 전환 여부를 다시 확인한다. 기기와 서버 증거가 모두 확보되면 같은 후보에 대해 첫 개방을 진행한다. 추가 개방 승인을 요청하지 않는다. 자동 예약은 만들지 않는다.
3. 적용 직후 실주소에서 초대 계정의 로그인, 대표 학습, 재실행과 양방향 저장, 비회원과 회수 계정의 자료 차단을 점검한다. 통과한 경우에만 적용 시각과 판본을 적고 운영자에게 공유 가능 상태를 알린다.
4. 권한, 기록, 실행, 보안 이상이 있으면 `node scripts/beta-first-statement.mjs access`, `save`, `startup`, `security` 중 해당 사유 하나를 사용한다. 적용 시 현재 판본이 정확히 일치할 때만 지인용 학습을 닫고 이벤트를 기록한다. 재개방 전 차단 사유를 해결하고 해당 후보를 다시 검사한다. 첫 배포에는 되돌릴 정상판이 없으므로 미개방 상태로 복귀한다.
5. 후속 업데이트에서 이전 정상판 복원이 필요하면 당시의 Worker, 자산 및 허용 판본 세트를 확인하고 서버가 가리키는 판본을 일치시킨다. 사용자 DB를 과거 백업으로 덮어쓰지 않는다. 보안 결함이 있는 버전으로 복귀하지 않는다. 업데이트 실패 시에는 직전 정상 파일과 풀이를 유지한다. 이미 받은 파일은 원격 삭제할 수 없으며 오프라인 학습은 마지막 권한 확인부터 168시간 미만만 허용된다.

### 후속 배포와 긴급 수정

1. 직전 정식판의 64자리 `localid`와 폴더를 보관한다. `release.id`는 학습 파일의 확인값이므로 후보 번호와 다르다. `package.json`의 버전을 올리고 일반 개선은 `pnpm run beta:build --from <운영_후보_ID>`로 조립한다. 이전 판본과 새 판본의 ZIP 및 음성 파일을 대조한다. 새 버전은 일곱 등급을 모두 포함해야 하며 시험판 교체 명령을 사용하지 않는다.
2. 긴급 수정은 보안·기록 유실·학습 장애·명백한 오답에 한정한다. 운영 커밋을 기준으로 고친 뒤 `.local/hotfix.json`에 `kind`를 `hotfix`로, `scope`를 운영 중인 `all`로 넣는다. `reason`은 `security`, `lost-progress`, `blocked-study`, `incorrect-answer` 중 하나다. `baseCommit`에 기존 40자리 커밋, `detail`에 원인과 영향, `changeReport`에 수정 전후 결과를 남긴다. 긴급 수정 명령은 `pnpm run beta:build --hotfix --from <운영_후보_ID>`이다.
3. `pnpm run beta:verify`와 `pnpm run beta:status`를 실행한다. 새 후보의 `previous`에 포함된 운영 범위와 계획을 기준으로 판정한다. 결과 폴더의 별도 계획 파일로 바꾸지 않는다. 두 주소의 새 Worker가 직전과 새 판본을 모두 허용하는지 배포 전 확인한다. 새 파일은 닫힌 상태로 두고 기존 운영 판본을 유지한 채 위의 두 주소 점검을 반복한다.
4. `node scripts/beta-transition-statement.mjs trial`로 시험판만 전환한다. 다음 명령들도 SQL을 출력한다. 적용 시 기존 판본과 식별자, 한도, 시험 계정이 일치해야 한다. 운영자 화면의 ‘다음 배포’에서 남은 시험을 확인한다. 최초 출시와 마찬가지로 미실시 항목을 통과로 기록하지 않는다.
5. 이상이 있으면 `cancel-trial`로 시험 전환을 취소한다. 통과한 후보는 `publish`를 적용하고 두 주소의 접근·저장·동기화를 확인한다. 운영 중인 버전이 예상과 다르거나 새 풀이가 없으면 전환하지 않는다. 문제가 생겨 안전한 직전 판본으로 돌아갈 때만 `rollback`을 사용한다. 현재 파일·초대·풀이와 새 버전에서 생성된 기록을 삭제하지 않는다.
6. 안전한 복귀가 어려우면 `pause`, 보안 문제라면 `pause-security`를 적용한다. 첫 배포는 위의 첫 배포 전용 중지 사유를 쓴다. 시험·지인 학습을 모두 닫고 중지한 판본을 보존한다. 이 판본을 출발점으로 같은 등급의 긴급 수정만 시험할 수 있다. 보안으로 중지했다면 보안 수정만 가능하다. 새로 시험하고 발행한 뒤에도 중지한 버전으로 되돌릴 수 없다.

로컬 연습은 `node scripts/build-beta.mjs --rehearse --full-audio`, `node scripts/check-beta-runtime.mjs --rehearse`, `pnpm exec playwright test --config=playwright.beta.config.ts` 순으로 실행한다. 모의 계정과 가상 서버 응답을 사용한다. 첫 정식 후보에서 모의 후속 전 등급판으로 바꿨다가 되돌리는 시험과, 실제 교체 대상이 있는 경우 해당 시험판에서 정식 후보로 넘어가는 시험을 구분한다. 후속 업데이트는 복구할 실제 직전 판본으로 확인한다. 연습 기록은 배포 증거로 사용하지 않는다.

## 5. 무료 운용 점검

| 서비스 | 확인할 기준 | 이 앱의 초기 설정 |
|---|---|---|
| [Cloudflare Workers](https://developers.cloudflare.com/workers/platform/limits/) | 무료 요청 하루 100,000건, Worker별 정적 파일 20,000개, 하나당 최대 25 MiB | 두 주소에서 요청을 합산한다. [인증을 먼저 거치는 정적 파일 요청](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)도 포함한다. 배포판과 복구판 파일 수와 크기를 빌드·검사 시 확인한다. |
| [Supabase](https://supabase.com/docs/guides/platform/billing-on-supabase) | 무료 DB 500 MB/프로젝트, 외부 전송 월 5 GB, 함수 월 500,000회 | 학습 파일은 Cloudflare에서 내려받는다. 인증·권한·기록 전송은 별도로 센다. |
| [Brevo](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan) | 무료 계정 하루 300건, 다른 용도와 한도 공유 | 앱에서는 최근 24시간 120건, 한 주소당 1시간 6건·60초 간격으로 제한한다. 실패한 발송 예약도 포함한다. |

한도는 바뀔 수 있으므로 확장 전 공급사에서 다시 확인한다. 인원은 10명 이내로 시작한다. 무료 한도가 부족하면 `report.quotaBlocked`를 표시해 신규 초대와 개방을 보류하고 미전송 기록은 기기에 남긴다. 별도 결제, 도메인 구매나 유료 전환을 하지 않는다.

오래 중단했다면 [Supabase 무료 프로젝트의 비활성 중지 조건](https://supabase.com/pricing)과 [Brevo의 키 만료·비활성 조건](https://help.brevo.com/hc/en-us/articles/40159485019794-Create-and-manage-your-API-keys)을 먼저 확인한다. 프로젝트가 중지된 경우 동일 프로젝트를 정상화한 후 재검사한다. 계정이나 키를 불필요하게 다시 만들지 않는다.
