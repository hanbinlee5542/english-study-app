# 음성과 재생 확인

## 음성 선택

기기의 [음성 목록](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis/getVoices)에서 미국식 영어와 한국어를 따로 찾는다. 영어 음성이 하나면 이름과 미리 듣기를 보여 준다. 여러 개면 선택할 수 있다. 선택한 음성이 없을 때는 내장 음성을 우선 사용한다. 인터넷이 끊기면 목록에 있는 내장 음성으로만 대체하고, 연결이 복구되면 원래 설정을 다시 적용한다. 목록 자체가 비어 있을 때는 브라우저의 영어 기본값으로 재생을 시도한다.

- [SpeechSynthesisVoice](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice)의 이름과 언어를 사용한다. 표준 속성에는 성별이 없어 이름에서 추정하지 않는다. 기기나 음성 제공자가 표시한 이름과 미리 듣기로 목소리를 고른다.
- [localService](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService) 값에 따라 내장 음성과 온라인 음성을 구분한다. 온라인 음성을 사용할 때 읽을 텍스트가 기기의 음성 서비스에서 처리될 수 있다. 내장 음성을 선택하면 이 앱의 클라우드 동기화 여부와 무관하게 해당 음성을 우선 사용한다.
- 미리 듣기는 한 번만 재생한다. 학습 및 연속 듣기에서는 저장한 속도와 영어 반복 횟수를 사용한다. 연속 듣기의 한국어는 한 번 읽으며 사용할 수 없으면 번역을 화면에 보여 준다.

## 중단과 시간 기록

- 한 번에 한 재생만 유지한다. 새 재생으로 넘어가면 이전 대기열을 [취소](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis/cancel)한다. 브라우저가 [일시 정지 상태](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis/paused)이면 새 문장을 재생하기 전에 해제한다.
- [일시 정지 신호](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisUtterance/pause_event)가 오면 시간 집계를 멈춘다. 750ms 안에 재개되면 같은 단위에서 계속한다. 길어지면 현재 표현에 머물며 다시 재생할 수 있게 한다.
- 화면이 가려져도 음성이 계속 들리는 환경에서는 계속 재생한다. [화면 복귀](https://developer.mozilla.org/en-US/docs/Web/API/Document/visibilitychange_event) 직후 도착하는 이벤트를 250ms 기다린 뒤 [재생 중인지](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis/speaking), 대기열이 있는지, 일시 정지 상태인지 확인한다. 엔진이 사라졌다면 마지막으로 확인한 시점까지만 집계한다.
- 재생이 시작되지 않으면 6.5초 후 재시도할 수 있게 한다. 소리의 시작이나 구절 경계 신호가 없고 [경과 시간](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisEvent/elapsedTime)도 확인되지 않은 종료 신호만으로는 듣기 문제의 제출을 허용하지 않는다. 실제 스피커의 볼륨과 음소거 상태는 앱이 확인할 수 없다.
- 재생 목록과 위치는 계정별로 구분해 같은 탭의 세션 저장소에 둔다. 화면 잠금이나 같은 탭 새로고침 후 같은 표현부터 다시 시작할 수 있다. 탭을 닫으면 이 위치는 사라질 수 있다.

## 기기 확인 절차

`tests/voice.test.ts`는 모의 시계와 음성 이벤트를 사용한다. `tests/player.spec.ts`와 `tests/practice.spec.ts`는 Chrome에서 모의 음성 엔진으로 동작한다. 실제 모바일 기기의 음성 출력, 시스템 권한, 백그라운드 동작은 다음 절차로 별도 확인한다.

1. iPhone Safari와 Android Chrome에서 각각 브라우저와 홈 화면에 설치한 앱을 확인한다. 기종, OS, 브라우저 버전과 사용한 음성을 기록한다.
2. 미국식 영어 음성을 바꾸고 미리 듣는다. 학습에서 느리게 듣기와 반복을 시도한다. 영어 정답이 숨겨진 문제에서는 자동으로 정답이 재생되지 않는지 확인한다.
3. 연속 듣기에서 영어와 한국어를 번갈아 듣는 설정을 켜고 화면을 잠근다. 다시 켰을 때 재생이 이어지거나, 멈췄던 표현부터 다시 시작할 수 있어야 한다. 멈춘 동안의 시간은 집계하지 않는다.
4. 한국어 음성이 없거나 사용할 수 없는 조건에서 번역 표시 후 영어로 이어지는지 확인한다. 영어 음성이 재생되지 않을 때 입력 문제로 전환하고 듣기 오답 수가 늘지 않는지 확인한다.
5. 말하기에서 안내를 읽고 마이크 접근을 거절한다. 입력 문제로 바꾸거나 다시 시도한다. 말하기 성적에 오답이 생기지 않아야 한다.
## 같은 소리의 다른 단어

- 한 단어를 받아쓸 때 발음이 겹치면 재생이 끝난 뒤 한글로 뜻을 구분한다. 예를 들어 *sea*에는 ‘바다’만 보인다. 첫 글자와 원문은 표시하지 않는다. 구분용 뜻은 문제의 조건이므로 별도 힌트로 세지 않는다.
- 듣고 뜻을 고르는 보기에는 같은 발음인 다른 단어를 넣지 않는다. 오답으로 같은 소리의 단어를 썼을 때는 제출 후 두 단어와 뜻을 함께 표시한다.
- 수록된 미국식 발음 기호에서 강세와 길이 기호를 빼고 모음과 자음이 같은 경우만 비교한다. 다의어는 해당 뜻의 발음을 사용한다. 기기별 음성, 지역별 변이, 발음 기호가 없는 개인 단어까지 판별하는 기능은 아니다.
