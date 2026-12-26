# 선택적 계정 동기화

게스트 학습에는 서버 설정이 필요 없다. 연결 시에도 주 저장소는 브라우저의 IndexedDB다. 로그인할 때 게스트 자료를 계정으로 복사할지 선택하고, 로그아웃하면 게스트 저장소로 돌아온다. 참여하지 않은 기기의 브라우저 기록을 자동으로 불러오지는 않는다.

## 새 Supabase 프로젝트에 연결하기

1. [조직별 요금제와 무료 프로젝트 수](https://supabase.com/docs/guides/platform/billing-on-supabase)를 확인한다. 이 앱은 초기 비용과 월 비용이 모두 0원인 구성을 전제로 한다. 한도를 넘으면 동기화만 보류한다.
2. 빈 프로젝트에서 [초기 마이그레이션](../supabase/migrations/20261223133039_dayling_account_sync.sql)과 [분할 동기화](../supabase/migrations/20261223233643_dayling_exchange_page.sql)를 순서대로 한 번씩 적용한다. 이미 적용된 버전은 건너뛴다. `dayling_private`는 데이터 API에 노출되는 스키마 목록에 추가하지 않는다.
3. 프로젝트 루트의 `.env.example`을 `.env.local`로 복사한다. `VITE_SUPABASE_URL`에 프로젝트 URL, `VITE_SUPABASE_PUBLISHABLE_KEY`에 `sb_publishable_`로 시작하는 키를 적는다. 웹 빌드에는 입력한 값이 포함된다. 서버 비밀 키, 인증 토큰, DB 암호는 넣지 않는다. [Supabase API 키 구분](https://supabase.com/docs/guides/api/api-keys)
4. 변경 후 개발 서버를 다시 시작한다. 정적 배포라면 새로 빌드한다. `pnpm run test:connection`으로 인증 서비스 응답과 게스트 동기화 거절을 확인한다. 이 검사는 테스트 메일을 보내거나 사용자를 만들지 않는다.

## 이메일 로그인

- 개발 주소는 `http://localhost:3000/`이다. 앱을 배포하면 Authentication의 URL Configuration에서 Site URL과 허용할 반환 URL에 앱의 정확한 HTTPS 주소를 등록한다. 하위 경로까지 포함한다. [Supabase 반환 URL](https://supabase.com/docs/guides/auth/redirect-urls)
- 기본 메일의 링크는 요청했던 브라우저에서 연다. 이 브라우저만 가진 검증값으로 인증 코드를 교환하고 주소 표시줄에서 코드를 제거한다. 다른 기기로 링크를 옮겨도 인증되지 않는다. [PKCE 흐름](https://supabase.com/docs/guides/auth/sessions/pkce-flow)
- 숫자 코드를 원하면 Authentication의 메일 양식에서 **Confirm sign up**과 **Magic link or OTP** 두 본문에 `{{ .Token }}`을 넣는다. 앱이 코드 입력도 받는다. [Supabase 비밀번호 없는 이메일 로그인](https://supabase.com/docs/guides/auth/auth-email-passwordless)
- [기본 발송 서비스](https://supabase.com/docs/guides/auth/auth-smtp)는 조직 팀원 주소만 허용하고 발송 횟수도 제한한다. 지인에게 로그인 기능을 제공하려면 별도 발송 수단을 설정하고 무료 한도를 확인한다. 로그인 목적으로 지인에게 프로젝트 관리 권한을 부여하지 않는다. 게스트와 파일 공유는 이메일이 없어도 쓸 수 있다.

## 접속이 느릴 때

- [저장된 세션 확인](https://supabase.com/docs/reference/javascript/auth-getsession)이나 [이메일 링크의 인증 코드 교환](https://supabase.com/docs/reference/javascript/auth-exchangecodeforsession)에 3초가 넘게 걸리면 게스트 기록을 먼저 연다. 주소창에서 코드를 바로 지우고, 시작한 교환이 끝날 때까지 같은 코드를 다시 보내지 않는다. 링크가 거절되면 새 메일을 요청할 수 있다.
- 로그인 확인이 끝나면 계정 화면으로 돌아간다. 문제 풀이, 연속 듣기, 편집 창과 입력 중인 화면에서는 직접 돌아가기를 선택할 때까지 기다린다. 다른 탭에서 로그인한 경우에도 적용한다. 다시 온라인이 되거나 창으로 돌아와도 선택을 대신하지 않는다.
- 이메일 발송, 숫자 코드 확인, 링크 교환에는 [개별 요청 제한 시간](https://supabase.com/docs/reference/javascript/initializing)을 15초로 설정한다. 발송 중 창을 닫아도 이미 요청한 메일은 도착할 수 있다. 다시 열면 수신 주소부터 확인한다.
- 게스트로 새로 푼 문제는 게스트에 남는다. 첫 로그인에서 명시적으로 합치기를 선택할 때만 계정으로 복사한다. 브라우저 탭에 임시로 보관하는 마지막 답안도 게스트용과 계정용을 구분한다.
- [현재 기기 로그아웃](https://supabase.com/docs/reference/javascript/auth-signout)은 이 브라우저의 세션을 먼저 닫고 서버에 갱신 권한 해제를 요청한다. 이 기기에서 로그아웃됐지만 서버의 응답을 받지 못했다면 게스트 화면에 알린다. 기기에 저장한 계정 자료는 해당 계정으로 다시 로그인하면 확인할 수 있다.

## 데이터 처리

- `dayling_private.dayling_documents`에 사용자별 설정, 시도, 진행 중 세트, 단어장 항목, 활동 시간을 나눠 저장한다. 두 테이블은 [행 수준 보안](https://supabase.com/docs/guides/database/postgres/row-level-security)을 적용하며 현재 로그인한 소유자만 자신의 행에 접근한다.
- 공개 함수 `dayling_exchange`는 요청한 계정과 인증 계정이 일치하는지 확인한다. 버전이 다르면 먼저 서버의 변경분을 받아 합치고 다시 전송한다. 동시에 제출한 답안은 기록을 보존하며 문항당 첫 답안만 집계한다. 메모 충돌은 두 사본을 확인하고 선택한다.
- `dayling_delete_account`는 소유자를 확인하고 비공개 스키마의 함수를 통해 로그인한 계정만 삭제한다. 이때 서버의 관련 행도 함께 삭제한다. 다른 기기의 로컬 사본은 따로 정리한다. [함수 권한과 검색 경로](https://supabase.com/docs/guides/database/functions)
- 서버의 삭제 성공 응답을 받으면 해당 계정 ID에 삭제 표시를 남겨 다른 탭에서 늦게 도착한 변경도 저장하지 않는다. 기기 사본 정리가 끝나면 기기 기록, 동기화 기준 사본, 알림 기록과 재시도 표식을 지운다. 중간에 브라우저 저장 오류가 나면 게스트의 **설정 → 내 정보 → 남은 기기 사본 지우기**로 기기에서만 다시 시도할 수 있다. 삭제 표시까지 저장할 수 없는 환경에서는 필요한 다른 기록을 먼저 백업하고 브라우저의 사이트 데이터 삭제 범위를 확인한다.
- 큰 단어장과 백업은 변경분의 UTF-8 JSON 크기를 기준으로 나눠 순서대로 보낸다. 앱이 정한 목표 크기는 한 번에 512KiB다. 단일 항목이나 한 학습 세트와 풀이가 더 크면 한 번에 보낸다. 개인 표현을 먼저 보내므로 다른 기기가 중간 버전을 받아도 풀이의 원문과 뜻을 찾을 수 있다.
- 전송 중에는 이번에 보내는 항목 수를 보여 준다. 전송이 중단되면 기기에 전체 기록과 서버 확인이 끝난 범위를 저장하고 다음 연결에서 나머지를 보낸다. 확인 응답만 놓치면 서버에 반영된 변경부터 대조한다. 최종 완료 시각은 전체 동기화가 끝났을 때만 갱신한다. 네트워크 응답을 놓치거나 창을 닫은 경우에는 이전에 저장된 서버 버전을 기준으로 다시 대조한다.
- `dayling_exchange_page`는 기기의 기준 버전보다 새로 변경된 항목을 키 순서로 최대 256개, 본문 약 512KiB씩 불러온다. 큰 항목 하나는 그대로 포함한다. 모든 묶음에서 서버 버전이 같을 때만 기기와 합친다. 중간에 다른 기기에서 새로 저장하면 변경분 읽기를 처음부터 다시 시작한다. 계속 바뀌면 기기 학습을 유지하고 동기화를 잠시 보류한다.
- 새 [데이터베이스 함수](https://supabase.com/docs/guides/database/functions)는 호출한 계정의 권한을 사용한다. [기존 행 접근 규칙](https://supabase.com/docs/guides/database/postgres/row-level-security)을 유지하고 각 요청마다 계정을 확인한다. 구버전 설치에서 함수가 없다는 [PostgREST 응답 PGRST202](https://docs.postgrest.org/en/latest/references/errors.html)을 처음 받을 때만 기존 연결 방식을 쓴다. 타임아웃이나 권한 오류에는 같은 변경을 재전송하지 않는다.
- 오프라인에서는 기기 저장과 백업을 우선한다. 브라우저의 사이트 데이터를 지우기 전 동기화 대기 건수와 JSON 백업을 확인한다. 개인 메모와 오답이 포함된 백업은 본인만 보관한다. 지인에게는 단어장의 공유 기능을 사용한다.

## 검증

- `pnpm test`는 로컬 PostgreSQL 엔진에 마이그레이션을 적용한 뒤 모의 사용자 두 명으로 계정별 읽기·쓰기, 비로그인 차단, 역순 동기화, 자기 계정 삭제를 시험한다.
- `pnpm run test:cloud`는 두 브라우저를 열어 모의 인증 및 데이터 API로 로그인, 게스트 병합, 로그아웃과 기기 사본 삭제 실패 후 재시도를 확인한다. 오프라인 변경과 역순 복구는 휴대폰을 모사한 두 브라우저에서만 실행한다. 호스팅 서버에는 연결하지 않는다.
- 첫 화면에서 기기 기록과 공용 자료를 기다리는 동안 다른 탭의 로그인·로그아웃을 감지하면 표시할 프로필을 다시 읽는다. 화면을 연 후에는 [인증 상태 변경 이벤트](https://supabase.com/docs/reference/javascript/auth-onauthstatechange)로 계정 전환을 확인한다. 서버의 자료 접근은 계정별 권한으로 검사한다. 공용 자료를 늦게 받는 탭에도 이전 계정 이메일과 별도 보관한 게스트 단어장이 노출되지 않는지 모의 브라우저로 확인한다.
- 실제 메일 수신과 실기기 간 동기화는 별도 확인이 필요하다. 발송 한도가 있는 환경에서 자동 테스트로 메일을 요청하지 않는다.
