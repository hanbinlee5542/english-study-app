# 지인 전용 베타 운영 현황

[배포 기준](../04_지인전용_베타배포_요구사항정의서.md) · [검증 현황](validation-progress.md) · [등급별 검증 기준](grade-validation.md)

## 현재 작업 범위

사용자가 A2 검증 후 B1~C2 정밀 검증과 나머지 개발을 일시 정지했다. 지인 전용 베타에 필요한 구현, 시험, 수정, 재검사와 배포 준비만 진행한다. 베타 개방 후에도 사용자 재개 지시가 있을 때까지 상위 등급 검증을 시작하지 않는다. 사용자가 직접 해야 하는 확인만 남으면 결과와 절차를 저장하고 작업을 중지한다.

## 주소와 비용

- 새 계정에서 기존 Worker가 0개이고 등록된 기본 주소도 없는 상태를 확인했다. 2026-12-24 UTC에 Wrangler 인증 후 [Cloudflare Workers 기본 주소](https://developers.cloudflare.com/api/workers/subdomains/methods/update/)로 `dayling-study.workers.dev`를 등록하고 다시 조회했다. 인증 정보는 Windows 자격 증명 관리자와 연동된다.
- 지인용 `beta.dayling-study.workers.dev`와 격리 시험용 `check.dayling-study.workers.dev`를 구분한다. 개발판은 localhost에 둔다. 주소 등록 또는 화면 배포만으로 학습을 허용하지 않는다.
- 월 0원 제한을 적용한다. [Workers 무료 한도](https://developers.cloudflare.com/workers/platform/pricing/)와 [Brevo 무료 한도](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan)를 확인한다. 결제 수단이나 유료 도메인을 추가하지 않는다.
- [Supabase 기본 인증 메일](https://supabase.com/docs/guides/auth/auth-smtp)은 외부 수신에 제한이 있다. Brevo 발신자와 발송용 키는 [서버의 비밀값 설정](https://supabase.com/docs/guides/functions/secrets)에만 등록한다. 인증 코드·수신자·명단·관리 키를 저장소나 배포 파일에 넣지 않는다.

## 개방 판정

현재 개방 보류. 시험용 계정은 지정된 외부 수신 시험에서만 사용한다. 지인에게 초대 안내를 직접 보내는 일은 운영자가 맡는다. 판정 기록은 자동 시험, 브라우저 모사, 실기기 관찰, 실제 서버와 메일 수신 결과를 구별한다. 각 단계의 시험은 같은 후보에서 다시 확인한다.

## 1차 기반 확인

- 콘텐츠 버전 2026.12.24.8, 자료 커밋 `cad7b94`. Pre-A1 510/510, A1 4,002/4,002, A2 14,649/14,649, 고유 대상 합계 19,161건이다. 이 버전의 개발판에서 자동 검사 233건, PC 213건, 모바일 브라우저 모사 346건, 모의 동기화 21건이 통과했다. 지인용 후보의 시험과 실기기 결과는 별도로 남긴다.
- 2026-12-24 16:19 UTC에 [초대 권한과 인증 규칙](../supabase/migrations/20261224145000_invite_only_beta.sql)을 적용했다. 서버 기록은 `20261224161959 invite_only_beta`이다. 적용 전후 기존 이용 계정과 동기화 문서는 0건이었다. 실제 프로젝트 진단의 보안·성능·상태 경고는 0건이었다.
- 정책 적용 테이블 7개, 기존 사용자 기록의 추가 접근 정책 2개를 확인했다. 운영자 1명과 격리된 인증 시험 대상 1명을 서버에만 지정했다. 지인 0명이고 두 환경 모두 개방 전이다. 시험용 주소는 지인 초대가 아니다.
- 초대 한도 10명, 인증 요청은 주소당 60초 간격·시간당 6회, 전체 24시간 120회, 코드 검증은 10분 이내 최대 5회로 시작한다. 발신 실패도 비용 상한에 포함한다. 회수 전의 인증과 세션은 재초대 후에도 사용할 수 없다.
- [DB 격리 시험](../tests/betaDatabase.test.ts) 4건과 [메일 처리 시험](../tests/betaEmail.test.ts) 4건이 통과했다. 시험 DB와 모의 메일 처리 결과이다. 실제 서버에는 이메일 코드 처리 함수 `dayling-code`를 배포했다. 로그인 전 요청이 가능해야 하므로 초대·재발송·유효 시간·시도 횟수와 [Supabase의 확인 코드](https://supabase.com/docs/reference/javascript/auth-admin-generatelink)를 직접 확인한다. 계정 인증과 허용된 세션 확인을 모두 거친 뒤 로그인 정보를 반환한다.
- [무발송 서버 점검](../scripts/check-beta-connection.mjs)에서 두 환경의 접근 확인, 관리자 목록, 내부 코드 처리와 동기화 2개 경로의 게스트 요청 6건을 모두 401로 거부했다. 최초 메일 상태는 503(설정 미완료)이다. 실제 메일 전달·수신 및 기기 간 데이터 왕복은 미확인이다.
