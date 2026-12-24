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
