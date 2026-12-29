# 자료와 음성의 일괄 제작·검사

일반 앱 빌드와 별개로 제작 PC에서 실행한다. 공개 저장소에는 원고, 제작 규칙과 검수 근거를 넣는다. 모델과 음원, 빈도 자료, 실행 기록, 개인 계정 정보는 넣지 않는다. 편집 중인 파일이나 실제 학습자의 계정에서 대량 작업을 시험하지 않는다.

## 실행 환경과 재개

PowerShell 7, 프로젝트의 Node와 pnpm, [로컬 음성 제작 환경](audio.md#미디어-음성-준비)을 사용한다. 아래는 저장소 루트 기준이다. `.local/audio-engine`에 기본 Python, `.local/sentence-engine`에 문장용 ONNX Runtime, `.local/voice-inspect`에 PyAV, CTranslate2, faster-whisper, RapidFuzz와 검사용 모델이 있다. [검사기](../scripts/batch/hearing.py)는 모델 옆 `index.json`의 파일별 SHA-256도 대조한다. 합성·검사 도중 모델을 자동으로 내려받지 않는다. CPU로 돌릴 경우 `-Cuda`를 뺀다. 검사 환경이 바뀌면 해당 근거를 재검사한다.

```powershell
$runner = 'scripts/batch/launch.ps1'
$py = '.local/audio-engine/Scripts/python.exe'
pwsh -NoProfile -File $runner -Action sample -Name trial-small -Count 12 -Delay 0.25
pwsh -NoProfile -File $runner -Action status -Name trial-small
```

- 시작 명령은 독립적인 숨김 프로세스를 띄우고 종료한다. 첫 반환은 실행 접수다. 작업은 생성 후 검증까지 이어진다. 상태의 `locked`가 참이면 같은 이름으로 다시 시작하지 않는다. `state=complete`, 예상 작업 단계와 건수, 실패·대기 목록을 대조한다.
- 작업 폴더는 `.local/batches/<이름>/`이다. `launch-*.json`, `*.out.log`, `*.err.log`, `status.json`, `run.jsonl`, `jobs.sqlite3`와 `reports/`를 보존한다. `*-complete.jsonl`, `*-failed.jsonl`, `*-pending.jsonl`에서 ID별 상태를 보고 `*-summary.json`에서 재사용·실패·미처리 건수를 확인한다. 원장은 SQLite WAL과 동기 커밋을 사용한다. 실행 중 원장 파일만 복사해서 이전하면 안 된다.
- 일시정지는 해당 작업 폴더에 빈 `pause` 파일을 두고 다음 저장 경계에서 잠금이 풀리는지 확인한다. 다시 시작하기 전에 해당 파일만 지운다. 종료된 작업은 아래 명령으로 목록을 복구하고 기존 계획으로 재개한다. 원고나 계획 자체를 바꾸면 수정한 계획을 지정해 원래 작업 종류로 다시 실행한다. 기존 작업은 한 번만 실행한다.
- PC가 깨어 있고 사용자 세션과 저장 공간이 유지돼야 한다. 절전 중 진행되지 않으며 전원을 끄거나 로그아웃하면 재개 명령이 필요할 수 있다. 터미널 종료 뒤 독립 샘플 40건의 생성과 검사를 확인했다. 별도 50건을 21건에서 강제 중단한 뒤 21건을 재사용하고 남은 29건을 끝냈다. 반복 예약이나 로그인 시 자동 실행은 사용하지 않는다.

```powershell
pwsh -NoProfile -File $runner -Action export -Name trial-small
pwsh -NoProfile -File $runner -Action resume -Name trial-small
pwsh -NoProfile -File $runner -Action status -Name trial-small
```

## 뜻별 자료

1. 직전 출시판을 보관한다. `pnpm run content` 후 `node --max-old-space-size=5568 scripts/batch/snapshot.mjs .local/work/before --links`를 실행한다. 발행한 자료의 `input.json`, `catalog.json`과 `links.ndjson.gz`가 짝을 이루며 `pending`과 `orphaned`가 0이어야 한다. 수정 후에는 별도 경로를 쓴다.
2. [난이도 기준](starter-levels.md)에 따라 같은 철자라도 뜻·품사·예문을 따로 확인한다. `signals.json`에는 로컬에서 사용 가능한 비교 자료만 넣는다. `yle`는 소문자 표제어별 `[[등급번호, 설명], …]`, `sub`는 표제어별 `[빈도값, …]`이다. 참조 자료가 없는 경우 두 객체를 비워 두고 그 사실을 기록한다. 빈도나 목표 수량이 배치 결정을 대신하지 않는다.
3. 아래 명령을 순서대로 실행한다. 동일한 입력과 사용처·검사 규칙의 결정만 재사용한다. 직접 추가, 변경한 답, 옮긴 뜻, 예전 문장의 사전 연결까지 확인한다. 오류 제보는 해당 ID에 새 검토 번호를 부여한다.

```powershell
$before = '.local/work/before'
$after = '.local/work/after'
$signals = '.local/work/signals.json'
$journal = '.local/work/reviewed.jsonl'
pnpm run content
node --max-old-space-size=5568 scripts/batch/snapshot.mjs $after $before --links
node scripts/batch/issue.mjs $after check
node --max-old-space-size=5568 scripts/batch/review.mjs list $before $after $signals $journal
node scripts/batch/review-index.mjs $after
```

4. `affected.jsonl`, `groups.jsonl`, `review-queue.jsonl`와 `review-index.jsonl`에서 각 사용처의 실제 문장을 확인한다. 문제가 있으면 원고를 고치고 3번부터 다시 진행한다. 검토한 행만 `fingerprint`, `type`, `verdict` 값 `keep`, 구체적인 판단 근거 `reason`을 가진 JSON 배열로 남긴다. 이전 결과를 내보내거나 이름만 바꿔 일괄 승인하지 않는다. `record`는 현재 대기열과 일치한 결정만 추가한다.
5. `emit`은 남은 검토, 바뀐 근거, 중복 답, 연결이 불명확한 예문이 있으면 중지한다. `stage` 후 `proposed.json`의 변경 파일과 원문을 대조한 뒤 `apply`를 수행한다. 발행 파일에는 검수한 뜻만 포함한다. 이 단계는 앱을 배포하지 않는다.

```powershell
node scripts/batch/review.mjs record $after $journal .local/work/decisions.json
node --max-old-space-size=5568 scripts/batch/review.mjs emit $before $after $signals $journal
node scripts/batch/level-audit.mjs $after $signals --require-reviewed
node scripts/batch/issue.mjs $after stage
node scripts/batch/issue.mjs $after apply
pnpm run content
node --max-old-space-size=5568 scripts/batch/snapshot.mjs .local/work/issued --links
```

6. 마지막 `input.json`을 복사한 계획에 `previous`로 직전판 `input.json` 경로와 `priorHash`로 직전판 `sha256` 값을 추가한다. `issues`는 ID별 제보 객체다. `revision`이 바뀌면 검토를 다시 열고, 실제 교정과 확인 후 `reports/integrity.jsonl`의 해당 `fingerprint`를 `resolution`에, 근거를 `reason`에 넣는다. [검사기](../scripts/batch/content.py)는 신규·편집·영향 범위를 분리하고 모든 식별자와 기존 채점 가능 답, 저장한 뜻, 중복과 채점 충돌을 대조한다. `integrity.jsonl`과 실패·대기 목록이 비어 있는지 확인한다.

```powershell
pwsh -NoProfile -File $runner -Action content -Name work-content -Plan .local/work/issued/checked.json
pwsh -NoProfile -File $runner -Action status -Name work-content
pnpm run validation
```

## 음원

- 기준판의 원본 목록과 검증 보고서는 새 카탈로그를 쓰기 전에 별도 보관한다. [보호 계획](../scripts/batch/guard.py)은 `catalog`와 `sha256`, `verification`과 보고서의 `checksum`, MP3가 저장된 `cache`, `counts`에 언어·용도별 `word`, `english`, `korean` 연결 수를 지정한다. v1.1.2의 `wordList`는 추가 대조용이다.
- `guard`는 파일별 해시와 전체 순서까지 대조하고 `issued.json`을 만든다. 게시 전 검토용 `--preview`는 단어만 다룬다. 배포를 준비할 때는 실제 앱 자료를 바탕으로 `--verified`로 다시 만든다. 아래 예에서 입력 파일이 만들어진 작업만 실행하고 각 단계의 완료와 결과를 확인한 뒤 다음에 필요한 자료로 쓴다.

```powershell
pwsh -NoProfile -File $runner -Action guard -Name work-guard -Plan .local/work/guard.json
node scripts/batch/clip-plan.mjs .local/work/guard.json .local/work/clips --verified
pwsh -NoProfile -File $runner -Action voice -Name work-english -Engine sentence-engine -Plan .local/work/clips/english-plan.json -Cuda -Jobs 2 -Size 24
pwsh -NoProfile -File $runner -Action voice -Name work-words -Plan .local/work/clips/word-plan.json -Jobs 2
pwsh -NoProfile -File $runner -Action voice -Name work-korean -Plan .local/work/clips/korean-plan.json -Jobs 2
```

### 예문을 교체할 때

기존 `clip-plan`은 사라진 음성이 하나라도 있으면 `changes.json`을 남기고 멈춘다. 기존 영어 예문을 실제로 바꿔 더 이상 쓰지 않는 녹음만 아래 순서로 확인한다. 두 폴더에는 각각 검수 완료 시점의 자료와 연결 정보가 있어야 한다.

```powershell
& $py -B scripts/batch/example_clips.py .local/work/before .local/work/after .local/work/guard.json .local/work/clips/changes.json .local/work/examples.json
node scripts/batch/clip-plan.mjs .local/work/examples.json .local/work/clips-final --verified
```

사라진 각 녹음의 이전 주소와 원래 예문 또는 관련 구절, 같은 뜻의 새 예문을 함께 대조한다. 교체 목록을 읽고 원래 뜻과 새 예문이 맞는지 확인한 뒤 새 계획을 사용한다. 합본의 `guard`에는 `examples.json`, `candidate`에는 `clips-final/plan.json`을 넣는다. 기존 단어·한국어 음성 변경, 설명되지 않은 누락, 교체 목록 변경은 중단한다. 교체한 예문의 예전 파일은 기존 판본에 유지한다.

### 합본과 검증

- `voice`는 발화별 제작과 자동 검사를 순서대로 처리한다. 같은 입력은 한 번만 만들되 표기가 다른 연결은 각각 점검한다. 모델·설정·도구와 파일 내용이 동일한 유효 결과만 재사용한다. 음성 제보가 들어오면 계획의 `issues`에 해당 음성 ID와 새 제보 번호를 넣는다. `recheck`는 `issued`와 `guard` 경로를 받은 뒤 기존 단어의 해시를 확인하고 그 파일을 재검사한다.
- 합본 계획에는 `guard`, `issued`, `candidate`의 경로, `out` 결과 폴더, `batches`에 기존 결과와 새 작업의 이름, `issues`에 제보 번호를 넣는다. 이전 검사 원장도 함께 보존해야 변경분만 검증할 수 있다. 공유 음원에 검사가 더 필요하면 `alias-plan.json`을 `-Action aliases`에 지정해 완료한 다음 합본 계획에 그 작업 이름을 추가한다. `unresolved.json`이 비고 `complete`가 참이 될 때까지 합본을 확정하지 않는다.
- 공유 녹음 검사는 `-Action aliases -Engine sentence-engine`으로 실행한다. 이 환경에는 MP3 처리와 음성 인식 의존성이 모두 있어야 한다. 이전 검사 도구와 현재 도구가 일치해야 한다. 파이썬 소스 파일 전체의 줄 끝 표기가 LF와 CRLF로만 다른 경우 원래 해시와 두 표기를 대조한다. 다른 글자나 공백이 달라진 경우, 모델·녹음·원장 파일의 바이트가 달라진 경우에는 이전 근거를 쓰지 않는다.
- `transcripts.py`의 계획에는 `jobs`로 확인할 작업 이름 배열, `catalog`에 최종 `plan.json` 경로, `out`에 결과 폴더를 지정한다. `differences.jsonl`과 `triage.jsonl`을 검토한다. 새로 녹음할 때는 [같은 문장과 원래 발음이 일치할 때만 적용하는 규칙](../scripts/connected-reading.mjs)을 사용한다. 표기 차이, 동음이의어, 반복 인식은 소리와 문맥을 확인한다. 인식 점수만으로 원문이나 정답을 고치지 않는다.
- `--stage`는 검사한 음원을 기존 캐시에 추가한다. 다른 파일이 같은 주소를 차지하면 중지한다. 캐시의 순서별 검증 결과와 합본 `digest`가 일치해야 한다. 캐시를 갱신해도 이전 정식판의 패키지는 바뀌지 않는다.

```powershell
& $py -B scripts/batch/assemble.py .local/work/assembly.json
& $py -B scripts/batch/transcripts.py .local/work/transcripts.json
& $py -B scripts/batch/assemble.py .local/work/assembly.json --stage
node scripts/voice-catalog.mjs --all
& $py -B scripts/render-voice.py --all --verify --jobs 3
```

## 회귀 검사와 배포

```powershell
& $py -B -m unittest discover -s tests -p 'batch_*test.py'
node --test tests/batch_clip_plan.mjs tests/batch_review.mjs tests/batch_connected_reading.mjs
pnpm run typecheck
```

자료·음성 검사의 완료는 운영 개방과 별개다. [정식판 운영 절차](beta-operations.md)에 따라 후보를 묶고 검사한다. 버전을 바꾸면서 일부 세트가 잠시 숨겨질 수 있다. 구판에 없는 뜻과 보기가 있는 세트는 원본을 지우지 않고 지원하는 버전에서 다시 보여 준다. 선택한 승급 경로는 구판도 보존하는 메타데이터로 전송한다. 새 풀이·적응 구간·이월 세트에만 구분자가 있는 ID를 부여한다. 사용자의 과거 식별자와 단어장, 메모를 그대로 유지한다.
