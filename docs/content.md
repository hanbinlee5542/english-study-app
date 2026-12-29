# 학습 자료 제작과 확인

Dayling에서 사용하는 영문과 우리말 뜻, 예문, 해설은 이 앱을 위해 작성했다. 다른 학습 앱의 문제나 사용자의 지문·학습 기록은 공용 자료에 넣지 않는다. 외부 자료에는 해당 저작자의 이용 조건이 적용된다.

## 어휘

v1.3.0의 [입문 과정과 최소 학습량 변화](starter-levels.md#v130-입문-과정)와 [자료별 검증 현황](validation-progress.md)을 함께 확인한다.

뜻을 추가하거나 단계 사이에서 옮길 때 [입문자 난이도 기준](starter-levels.md)과 [일괄 제작·검사 절차](batch.md)를 적용한다. 새 뜻과 이동한 뜻, 예문·영작·음성·채점에 영향받은 기존 자료를 구분해 기록한다.

- `content/words/`의 각 묶음에 어휘 등급, 주제, 품사를 지정한다. 0~6은 Pre-A1, A1, A2, B1, B2, C1, C2 참고 구분이다. 공식 CEFR 평가나 등급 인증을 받은 자료는 아니다.
- `src/content/featured.txt`에는 예문과 팁이 있는 선별 항목을 둔다. 같은 철자를 여러 번 등록해도 한 단어로 묶는다. `content/families.txt`에서 기본형과 활용형을 연결해 수량을 계산한다. 하나의 표제어가 여러 수준에 속하면 가장 낮은 수준으로 한 번만 센다. 초기 목표의 기초 범위는 B1까지로 정했다.
- `src/content/forms.txt`의 `@noun`에 명사 기본형만 적으면 복수형에 자동으로 s를 붙이지 않는다. [moose](https://dictionary.cambridge.org/dictionary/english/moose), [sheep](https://dictionary.cambridge.org/dictionary/english/sheep), [deer](https://dictionary.cambridge.org/dictionary/english/deer)에 이 규칙을 적용했다. [hoof](https://dictionary.cambridge.org/us/dictionary/english/hoof), [cactus](https://dictionary.cambridge.org/dictionary/english/cactus), [volcano](https://dictionary.cambridge.org/dictionary/english/volcano), [buffalo](https://www.collinsdictionary.com/us/dictionary/english/buffalo)는 여러 복수 표기를 한 표제어에 연결한다. [starfish](https://dictionary.cambridge.org/dictionary/english/starfish)와 [species](https://dictionary.cambridge.org/us/dictionary/english/species), [radius](https://dictionary.cambridge.org/us/dictionary/english/radius)의 복수 용례는 단어별 예문과 팁에서 확인한다.
- [reindeer](https://dictionary.cambridge.org/dictionary/english/reindeer)와 [bison](https://dictionary.cambridge.org/dictionary/english/bison)은 단복수의 형태가 같다. [ox](https://dictionary.cambridge.org/dictionary/english/ox)는 oxen으로 바뀐다. [antelope](https://dictionary.cambridge.org/us/dictionary/english/antelope), [elk](https://dictionary.cambridge.org/dictionary/english/elk), [lynx](https://dictionary.cambridge.org/us/dictionary/english/lynx)는 복수형에서 원래 철자를 유지하거나 각각 antelopes, elks, lynxes로 나타낼 수 있다.
- `content/senses*.txt`에는 다의어의 문맥, 품사, 번역, 예문, 뜻별 발음을 기록한다. 같은 품사에 여러 뜻이 있으면 `src/content/usage.txt`에서 `명사:화장실`처럼 대표 뜻까지 지정해 팁을 붙인다. 저장된 문제에서 뜻을 복원할 때 한국어 첫 표기를 사용하므로 이 값은 유지한다.
- [thirties](https://dictionary.cambridge.org/us/dictionary/english/thirties?topic=decades-centuries-and-the-millennium) 등 열 단위 수의 복수형은 나이, 연대, 온도 범위로 구분한다. 소유격 뒤의 `her thirties`와 정관사 뒤의 `the thirties`를 나누고, 기온·최고·최저 온도를 말할 때는 도 단위로 읽는다. 예문에서는 미국의 일기 예보에 맞춰 화씨를 사용한다. `1990s`의 세기 정보는 유지한다. 발음은 [twenties](https://dictionary.cambridge.org/us/pronunciation/english/twenties)도 참조했다.
- `content/examples/`에는 뜻이 한 가지인 단어의 한영 예문을 둔다. 한 줄에 공백으로 구분한 표제어, 영문, 번역을 세로줄로 나눠 쓴다. 예를 들어 `child:children three|Three children are playing outside.|아이 셋이 밖에서 놀고 있어요.`는 두 단어에 예문을 연결한다. 뒤에 붙이는 학습 팁과 관련 표현은 첫 표제어에만 적용한다.
- `node scripts/lexicon.mjs --inspect --examples 1`로 예문이 빠진 A1 항목을 확인한다. 0~6 중 원하는 등급으로 바꿀 수 있다. Pre-A1부터 C2까지 모든 등급에서 단어의 뜻마다 영어 예문과 한국어 해석을 등록해야 콘텐츠 검사가 통과한다. 기본형과 별도 출제하는 활용형도 각각 검사한다. 수량 보고서의 `examples`에서 모든 뜻에 한영 예문이 있는 표기 수, 중복을 한 번만 센 영어·한국어 예문 쌍, 등급별 누락 표기 수를 구분한다. 예문은 문장 문제 수에 더하지 않는다.
- 한영 예문은 예문에 포함된 표현과 활용형까지 검색할 수 있어야 한다. 콘텐츠 검사에서 표제어와 사전, 구 단위 표현, 숫자·축약형 등의 설명으로 확인되지 않는 표기와 첫 예문을 함께 보여 준다. `DAYLING_EXAMPLES=1`로 실행하면 `.local/examples.json`에서 예문별 단어와 여러 뜻이 있는 경우의 후보를 검토할 수 있다. 자동 검사는 모든 단어의 문맥상 뜻을 보증하지 않는다.
- `src/content/forms.txt`에서는 명사도 뜻을 구분할 수 있다. `gum:껌`은 자동으로 복수형을 만들지 않고, `gum:잇몸 gums`는 잇몸을 뜻하는 항목에만 복수형을 연결한다. 사전, 단어 추출과 예문 해설에 같은 규칙을 적용한다.
- `src/content/spelling-data.ts`에서 `wordSpellings`는 개별 표제어의 표기만, `sentenceSpellings`는 일반 문장에서도 같은 뜻으로 쓸 수 있는 표기를 정한다. `['lightbulb','light bulb']`처럼 띄어쓰기를 개별 등록하고 `['resume:이력서','résumé','resumé']`처럼 뜻을 지정할 수 있다. 문장에서는 `inflectedSpellings`에 같은 시제와 수인 활용형 쌍만 추가한다. 엄격한 채점은 등록된 답안과 대조한다. 표기 차이는 별도 단어 수에 더하지 않는다.
- 예문에서 학습할 단어나 표현은 실제 형태 그대로 강조한다. [한국어 → 영어 직접 입력](../02_요구사항정의서.md#p02-한국어-뜻-하나로-출제하기)에서는 예문 힌트를 선택한 뒤에만 같은 자리를 가린 예문을 보여 준다. 목적어가 끼어드는 구동사는 동사와 뒤에 붙는 말 사이의 목적어도 함께 감춘다. `src/content/featured-forms.txt`에 짧은 표현의 활용형을 등록하면 검색과 예문에서 함께 찾을 수 있다. 시제가 다른 활용형은 자동으로 철자 정답에 넣지 않는다.
- 한국어 뜻이 겹치는 단어와 숙어의 P02 표시 문구와 추가 정답은 [문항별 목록](../src/content/p02Rows.ts)에서 관리한다. 각 행은 원본 ID, 원본 한국어 뜻, 기존 영어 대표 표현, 화면에 보일 한국어 문구, 추가 허용 답 순서다. 원본 키와 대표 표현을 모두 대조하며 다른 유형의 정답과 뜻별 저장 키는 그대로 유지한다. [전수 대조](../tests/p02.test.ts)에서 누락·중복과 두 채점 모드의 답안을 점검한다.
- [enquiry](https://dictionary.cambridge.org/dictionary/english/enquiry)와 *inquiry*처럼 둘 다 이미 개인 학습 기록에 쓰인 적이 있는 표기는 원래 카드 ID와 검색 결과를 유지한다. 두 철자와 문장의 복수형을 서로 인정하며 `content/families.txt`에서 표제어 하나로 집계한다.
- `src/content/forms.txt`와 `content/verb-en.txt`에서 원형과 활용형을 연결한다. 단어 추출과 검색, 문장 해설, 예문 힌트가 이 연결 정보를 공유한다. 철자 힌트는 예문의 표제어와 확인된 활용형을 가리고, 듣기와 발화에서는 답을 드러내는 예문을 숨긴다.
- `src/content/featured-senses.txt`에는 선별 단어의 추가 용례를, `src/content/relations.txt`에는 뜻별 유의어와 반의어를 둔다. 같은 줄에서 빗금 양쪽은 대조 관계이고, 같은 쪽은 뜻이 가까운 단어다. 다의어는 해당 뜻을 지정한다. 유의어는 객관식에서 오답 보기에 넣지 않으며, 철자 문제의 대체 정답으로 자동 인정하지 않는다.
- [delegate](https://dictionary.cambridge.org/pronunciation/english/delegate)의 명사·동사, [bicameral](https://dictionary.cambridge.org/us/pronunciation/english/bicameral), [disparagement](https://dictionary.cambridge.org/pronunciation/english/disparagement), [controversially](https://dictionary.cambridge.org/pronunciation/english/controversially)는 미국식 발음을 참고했다.
- 직장 어휘 중 [proofreader](https://dictionary.cambridge.org/pronunciation/english/proofreader), [payslip](https://dictionary.cambridge.org/pronunciation/english/payslip), [timesheet](https://dictionary.cambridge.org/pronunciation/english/timesheet), [timekeeping](https://dictionary.cambridge.org/pronunciation/english/timekeeping), [understaffed](https://dictionary.cambridge.org/pronunciation/english/understaffed), [monetization](https://dictionary.cambridge.org/pronunciation/english/monetization), [meritocratic](https://dictionary.cambridge.org/pronunciation/english/meritocratic)의 미국식 발음을 확인했다.
- 강세 위치나 모음이 다른 후보를 찾는 방법과 품사별 참고 자료는 [미국 영어 발음 기호 점검](pronunciation.md)에 정리했다.
- 날씨 용어인 [snowdrift](https://dictionary.cambridge.org/us/pronunciation/english/snowdrift), [thundercloud](https://dictionary.cambridge.org/us/pronunciation/english/thundercloud), [heatwave](https://dictionary.cambridge.org/pronunciation/english/heatwave), [subtropical](https://dictionary.cambridge.org/us/pronunciation/english/subtropical)의 미국식 발음을 참고했다. [미국 기상청의 sleet 설명](https://forecast.weather.gov/glossary.php?word=sleet)과 [일상적인 용법](https://dictionary.cambridge.org/us/dictionary/english/sleet)을 구분했다.
- [seabird](https://dictionary.cambridge.org/dictionary/english/seabird), [sandbank](https://dictionary.cambridge.org/us/pronunciation/english/sandbank), [headland](https://dictionary.cambridge.org/pronunciation/english/headland), [desertification](https://dictionary.cambridge.org/pronunciation/english/desertification), 동사 [overflow](https://dictionary.cambridge.org/pronunciation/english/overflow)의 미국식 발음과 [dive의 과거형](https://dictionary.cambridge.org/dictionary/english/dive)을 확인했다.
- 학교에서 자주 쓰는 [whiteboard](https://dictionary.cambridge.org/pronunciation/english/whiteboard)와 [coursework](https://dictionary.cambridge.org/pronunciation/english/coursework)의 미국식 발음을 확인했다.
- [irrecoverable](https://dictionary.cambridge.org/pronunciation/english/irrecoverable)의 미국식 발음을 확인했다.
- [attribute](https://dictionary.cambridge.org/pronunciation/english/attribute)는 명사와 동사의 미국식 강세를 따로 확인했다.
- 합성어의 강세를 보완할 때 [Cambridge의 self-doubt](https://dictionary.cambridge.org/pronunciation/english/self-doubt)와 [self-critical](https://dictionary.cambridge.org/us/pronunciation/english/self-critical)의 미국식 발음을 확인했다. [extrajudicial](https://dictionary.cambridge.org/pronunciation/english/extrajudicial)의 발음과 [convict](https://dictionary.cambridge.org/pronunciation/english/convict), [advocate](https://dictionary.cambridge.org/pronunciation/english/advocate)의 품사별 발음을 반영했다. [dishearten](https://dictionary.cambridge.org/us/pronunciation/english/dishearten)과 [inconsolable](https://www.ingles.com/pronunciacion/inconsolable)의 발음도 참고했다. 앱에서는 다른 단어와 같은 방식으로 간략히 표기한다.
- 미국식 발음은 `cmu-pronouncing-dictionary`의 CMUdict 기호를 IPA로 변환하고 `content/pronunciation.txt` 및 뜻별 표기로 보정한다. 강세와 음절 위치는 근사값이다. 원자료 고지와 이용 조건은 [패키지별 고지](../public/licenses/packages.txt)에 포함한다.
- 빌드에서 `public/data/words.tsv`와 압축본 `public/data/words.bin`, [수량 보고서](../public/data/lexicon.json)를 다시 생성한다. 철자 수, 활용형을 합친 표제어 수, 등급별 수, 발음 누락 수를 구분한다. 앱과 오프라인 설치에는 압축본만 내려받고 검수용 TSV는 제외한다. 테스트에서 압축을 푼 문자열이 원본과 같은지 확인한다.

### 단어 뜻이 늘어날 때의 기록 호환성

공용 단어와 표현은 저장할 때 그때 선택한 대표 뜻을 함께 기록한다. 새 뜻을 넣어 난이도 순서가 바뀌어도 저장한 뜻, 진행 중인 문제, 카드와 듣기 목록, 오답노트와 통계에서 당시의 뜻을 찾을 수 있게 한다. 개인 자료는 사용자가 편집할 수 있으므로 기존과 같이 출제 시점의 영어와 해석을 보관한다.

과거에 뜻이 하나뿐이어서 기록에 뜻이 없는 항목은 [이전 대표 뜻](../src/domain/legacySenses.ts)을 확인한다. 같은 뜻의 표현만 바뀐 경우에는 현재의 대표 뜻을 사용한다. 명시적으로 저장된 뜻은 항상 우선한다. 예전 자료를 읽는 것만으로 기기 기록이나 서버의 변경 대기열을 수정하지 않는다. 어떤 기록에도 당시 학습자가 생각한 세부 의미까지는 남지 않으므로, 여러 뜻이 한 카드에 묶였던 경우 그 카드의 대표 뜻을 기준으로 한다.

새로 다의어가 된 카드의 첫 뜻이 바뀌면 이전 ID와 그 뜻을 연결하고 [복원과 복습 시험](../tests/content.test.ts)을 실행한다. 단어장과 연습 화면의 실제 전환은 [오프라인 시험](../tests/practice.spec.ts)의 `legacy meanings`에서 확인한다.

### 단어에서 문법으로 이동

`src/content/grammar.ts`에 구조와 우리말 설명, 영어 예문과 번역을 등록한다. `src/content/grammar-words.txt`는 문법 항목 이름과 품사, 연결할 단어를 지정한다. 두 단어 이상인 표현은 품사 칸에 `표현`, 단어 자리에 `would_you_like`처럼 띄어쓰기 대신 밑줄을 쓴다. 한 품사에도 용법이 여러 개라면 `can:할_수_있다`처럼 대표 뜻까지 지정한다. 문법 사전에서 영어 단어를 검색하면 이 연결을 먼저 보여 준다. 단어 해설에서는 현재 선택한 품사와 뜻에 맞는 경우에만 문법 링크를 제공한다. 개인 자료에는 자동으로 붙이지 않는다. 테스트가 연결되지 않는 단어와 같은 뜻을 중복해서 연결한 경우를 검사한다.

빈칸 문제는 동작에 연결한 구동사와 사전에 등록한 연속 표현을 우선한다. 문장 안에서 붙어 있는 2~5단어를 가리며 처음부터 끝까지 가리거나 문장 부호를 넘기지 않는다. 예를 들어 `I took out the trash.`에서는 `took out`을 한꺼번에 연습한다. 빈칸 앞뒤가 모두 같은 등록 문장이 있으면 그 안의 다른 답도 허용한다. 이전 백업에 길이가 없는 빈칸은 한 단어로 유지한다. 오답 노트는 원래 빈칸을 다시 보여 준다.

`src/content/separable.txt`에는 동사와 부사 사이에 넣을 수 있는 목적어를 적는다. 첫 항목은 `content/expressions.txt`의 기본 표현이다. 뜻을 지정하면 해당 목적어일 때 그 뜻을 우선 표시하고, 여러 뜻으로 읽힐 때는 비워 둔다. 붙어 있는 고정 표현을 먼저 찾고 분리형은 등록된 동사 활용과 목적어가 모두 맞을 때만 인식한다. 문장 해설에서는 목적어도 따로 조회할 수 있다. 예문 힌트에서는 분리된 표현을 포함한 구 전체를 가린다. `scripts/lessons.mjs`와 앱은 `src/content/separableRules.ts`를 함께 쓴다. `Could you show me around?`의 `show me around`처럼 등록된 목적어와 일치하는지도 검사한다. `on boarding`처럼 단어의 일부분만 일치하는 경우는 `on board` 예문으로 인정하지 않는다.

`src/content/pattern-cues.txt`에는 공용 문형에서 뜻이 고정된 단어를 등록한다. 한 줄에 표제어, 문장에 실제로 쓰인 형태, 해당 뜻의 대표 번역, 공백으로 나눈 문형 ID 목록을 `|`로 구분해 쓴다. 예를 들어 `get|get|주문하다|order-get`은 카페 주문 문형의 모든 메뉴에 적용한다. 검사는 문형마다 해당 단어가 정확히 한 번 등장하는지와 각 문장의 해설이 지정한 뜻을 여는지 확인한다. 직접 입력한 문장은 이 규칙을 사용하지 않는다. 주변 표현으로 뜻을 특정할 수 없으면 학습자가 고를 수 있게 둔다.

단어와 짧은 표현의 예문은 **단어 보기**를 누르면 사전과 연결된다. 열어 둔 표제어는 목록에서 제외하되 그 단어가 쓰인 문법 설명은 유지한다. `DAYLING_EXAMPLES=1`로 [콘텐츠 시험](../tests/content.test.ts)을 실행하면 `.local/examples.json`에 공용 예문의 어휘 및 문법 연결과 등록되지 않은 표기가 기록된다. 선택지가 남은 단어는 앞뒤 문맥에 따라 뜻을 좁힐 수 있는지 검토한다. 개인 자료는 검사 대상에 포함하지 않는다.

같은 뜻으로 등록한 다른 정답은 기본 문장의 문형을 물려받지 않는다. 각 문장의 문맥으로 단어를 찾는다. `src/content/reading-cues.txt`의 `:duration`은 `ten-minute`, `2-hour`처럼 분이나 시간 단위로 뒤의 명사를 꾸미는 표현에만 해당한다. 예를 들어 `a ten-minute walk`에서 `walk`는 걸어서 가는 거리를 뜻한다. `go for a walk`처럼 사전에 구 전체가 등록된 경우는 구의 뜻을 먼저 보여 준다.

환경 변수 `DAYLING_LINKS`를 `1`로 설정하고 `pnpm exec vitest run tests/content.test.ts`를 실행하면 `.local/open-choices.json`에 여러 뜻 중 선택이 필요한 표현별로 문형 ID, 상황 ID, 공용 문장과 `표제어|뜻` 후보가 기록된다. 새 문맥을 연결할 때는 이 파일에서 용례를 대조하고 두 가지로 읽힐 수 있는 조합은 그대로 둔다. 이미 한 가지로 해석한 연결의 정확도는 별도로 확인한다. `DAYLING_LOOKUP=have,get`으로 같은 검사를 실행하면 `.local/lookup.json`에서 지정한 표제어에 연결한 문형·상황·표기·선택한 뜻·원문을 확인할 수 있다. 여러 뜻을 제시하는 경우 선택한 뜻을 비워 둔다.

숫자와 단위로 명사를 꾸미는 표현은 `src/domain/quantities.ts`에서 확인한다. `ten-minute`와 `10-minute`, `fifth-floor`와 `5th-floor`는 각각 같은 뜻으로 처리한다. 해설에는 숫자가 포함된 원래 표현을 남기고 문법 사전의 **복합 형용사**로 연결한다. 일반 채점에서는 단위와 값이 같은 등록 표현의 표기를 바꿔 쓸 수 있다. 엄격 채점에서는 적힌 표기까지 대조한다. 단독으로 쓰인 `twenty-second`처럼 뜻이 여러 가지인 표현이나 `11st-floor`처럼 순서가 잘못된 표기는 자동으로 바꾸지 않는다.

일반 영작과 받아쓰기에서는 `two million three hundred thousand`와 `2,300,000`처럼 영어로 읽은 수와 숫자를 비교한다. `trillion`까지 각 단위가 큰 순서로 이어져야 한다. 전화번호처럼 나열한 숫자, 앞자리 0, 부호, 소수점 아래 자릿수를 보존한다. `June first`, `June 1st`, `June 1`은 같은 날짜로 읽고 `the seventh grade`의 순서도 인식한다. `wait a second`의 시간 단위나 `11st`처럼 잘못된 어미는 서수로 처리하지 않는다.

`src/content/auxiliaries.ts`는 have, be, do 등이 문장에서 하는 역할에 따라 동사 묶음을 문법 사전에 연결한다. ‘The bus has stopped.’에서 **has stopped**는 현재완료 해설을 열고, **stopped**는 단어 stop을 연다. ‘I have a bike.’에서는 have의 동사 뜻을 표시한다. ‘I want to go.’의 `to go`는 부정사 설명을 열고, ‘Can I get this to go?’의 `to go`는 음식 포장 표현을 연다. `I go to work.`에서는 장소를 나타내는 전치사와 일터를 가리키는 명사를 각각 조회한다. `DAYLING_GRAMMAR=1`로 실행하면 `.local/auxiliaries.json`에서 각 문법 묶음의 용례를 검토할 수 있다. 이 규칙은 해설에만 사용하며 답안 채점이나 정답률을 바꾸지 않는다.

### 발음과 품사 확인

CMUdict에 발음이 여러 개 있는 경우 첫 항목이 학습 중인 품사와 다를 수 있다. [graduate](https://dictionary.cambridge.org/us/pronunciation/english/graduate)의 마지막 모음과 [perfect](https://dictionary.cambridge.org/us/pronunciation/english/perfect)의 품사별 강세를 미국식 발음과 대조했다. [accent](https://dictionary.cambridge.org/pronunciation/english/accent), [survey](https://dictionary.cambridge.org/us/pronunciation/english/survey), [impact](https://dictionary.cambridge.org/us/dictionary/english/impact), [transfer](https://dictionary.cambridge.org/pronunciation/english/transfer)도 대조해 뜻별로 대표 발음을 정했다. 표기는 학습용으로 단순화했다. 같은 품사에도 여러 발음이 가능하며 기기 음성이 모든 단독 단어의 문맥을 구분하지 못할 수 있다.

## 세부 주제

[세부 주제 목록](../src/content/topicRows.ts)은 큰 주제를 고른 다음 선택할 수 있는 연습 범위다. 주제 이름은 설정과 무제한 학습의 저장값에도 쓰이므로 이름을 바꿀 때 기존 기록의 호환성을 확인한다.

- `@취미|축구`로 묶음을 시작한다. `단어|goalkeeper shot=슛`처럼 여러 뜻 중 연습할 뜻을 지정한다. 띄어쓰기는 밑줄, 복수 선택은 쉼표로 구분한다. 해당 뜻에만 상위 주제를 연결하며 기존의 대표 주제를 유지한다.
- `문구|play-soccer`는 지정된 상황의 짧은 표현과 문장을 함께 연결한다. `항목|phrase:take-off=이륙하다`처럼 개별 구동사의 뜻이나 문장 ID를 지정할 수도 있다. 같은 표제어에 새 뜻을 추가하면 [주제 시험](../tests/subtopics.test.ts)이 빠진 뜻 지정을 찾는다.
- 문장 해설의 단어 뜻은 [고정 문형](../src/content/pattern-cues.txt)과 [상황별 문구](../src/content/slot-cues.txt)에서 검토한 경우를 구분한다. 개인이 입력한 글에는 공용 수업의 배정을 적용하지 않는다.
- 주제 목록은 [Vite의 빌드 설정](https://vite.dev/guide/build#chunking-strategy)과 [Rolldown의 코드 분할 설정](https://rolldown.rs/reference/OutputOptions.codeSplitting)을 이용해 별도 파일로 묶는다. 오프라인 설치 목록에도 함께 들어간다.

## 문장

선별한 예문은 `src/content/sentences.txt`, 장문은 `src/content/long.txt`에 둔다. 문형 연습은 직접 작성한 상황 표현과 문형을 같은 태그 안에서 조합한다. 예를 들어 설거지하기라는 동작으로 부탁, 과거 경험, 과거 사실과 다른 가정을 각각 연습한다. 결합 결과는 별도 작문을 한 문장 수와 구분한다.

1. `content/slots/`에 주제, 단위 종류, 호환되는 태그, 영문과 한국어를 넣는다. 성립하지 않는 문형 ID는 해당 표현의 제외 목록에 넣는다.
2. `content/frames/`에 문형 ID, 길이 단계, 어휘 수준, 문법, 영문, 한국어, 학습 팁을 기록한다. 7~8단계는 구절과 직역을 물결표로 나누어 일대일로 맞춘다. 허용할 대체 정답은 마지막 필드에 둔다.
3. `content/verb-en.txt`와 `content/verb-ko.txt`에 문형에 필요한 활용형을 둔다. 결합 시 영어와 한국어 형태, 한국어 조사를 문맥에 맞춰 선택한다.
4. `node scripts/lessons.mjs --examples`로 각 문형의 첫 예문을 확인한다. 나머지 결합도 주제 적합성, 자연스러운 번역, 대체 정답의 동등성, 수준을 확인한다. 문장에 포함된 단어를 다른 시제로 바꾸기만 한 형태를 별도 문형으로 추가하지 않는다.
5. 실행 시 표시할 ID는 문형과 상황의 고유 ID를 조합한다. 행 순서가 바뀌어도 이전 학습 기록과 연결된다. 문장 검색과 문제 구성에만 결합한 결과를 쓰고, 기기의 전체 백업에는 식별자와 개인 기록을 담는다.

### 이미 출제한 문장 교정

특정 조합에서 표현이 반복될 때는 `content/frame-edits.txt`의 교정 묶음에 문형과 상황 ID를 지정한다. `en`은 영어, `ko`는 한국어, `literal`은 끊어 읽기 직역, `alt`는 다른 정답이다. 공백으로 여러 ID나 열을 고르면 각 조합에 변경을 적용한다. 기존 문구가 없거나 같은 규칙을 중복 지정하거나 대상 문장이 사라지면 자료 생성을 중단한다.

배포된 교정 묶음은 남겨 두고 다음 버전은 `@2`, `@3`처럼 추가한다. 한 묶음에서 같은 문제의 여러 열을 고쳐도 그 문제의 버전은 한 번만 바뀐다. 처음 문장을 직접 고치면 과거 버전을 복구할 수 없다. 교정으로 문제 유형이나 빈칸을 만드는 동작 위치가 달라지는 경우에는 새 문형이 필요한지 따로 검토한다.

새 학습에는 최신 문장을 쓴다. 기기에 저장한 `edition` 번호로 기존 세트, 재도전, 오답 이력의 문장과 정답을 복원한다. 번호가 없는 예전 기록은 최초 문장을 가리킨다. 원문과 이전 판은 오프라인 자료에만 포함하고 문제 수와 검색 결과에는 한 번만 반영한다. 새 세트로 복습할 때 문장이 달라졌다면 빈칸 위치를 다시 고른다. `tests/editions.test.ts`와 `tests/problemTypes.spec.ts`에서 이전 버전과 새 버전을 모두 확인한다.

`pnpm run content`는 `src/content/readingRules.ts`로 문형·상황별 단어 지정 및 주변 단어 조건을 확인한다. `@`가 없거나 두 번 나온 경우, 대문자·잘못된 경계·빈 선택지·같은 조건의 중복이 있으면 파일명과 줄 번호를 출력한다. 조건이 겹치면 앞뒤 단어를 더 많이 지정한 쪽을 우선한다. 글자 그대로의 형태만 확인하려면 `@=get`처럼 쓴다. `I get it.`에서 정한 뜻을 `I got it.`에 그대로 적용하지 않는다. 앞뒤 길이가 같으면 형태를 지정한 규칙이 먼저이고 나머지는 원본 순서를 따른다.

`content/expressions.txt`와 `content/phrase-senses.txt`에는 짧은 표현과 뜻별 예문을 넣는다. `content/action-links.txt`로 문형의 동작과 뜻을 연결한다. `src/content/reading-cues.txt`에서 주변 단어를 보고 뜻을 고르는 조건을 보완한다. 조건에 맞는 뜻이 없고 가능한 뜻이 여러 개면 학습자가 문장 해설에서 직접 선택할 수 있다.

`pnpm run content`는 공용 원본만 읽고 외부로 전송하지 않는다. 필수 항목, ID, 활용형, 예외 적용, 구절 대응, 중복을 확인한 뒤 문장을 압축한 `public/data/lessons.bin`을 만든다. 이 파일은 빌드 때 재생성하며 오프라인 설치 자료에 포함한다. `pnpm test`로 앱에서 해석한 문항의 구조, 문맥별 채점, 보기의 유일성, 수량 집계를 검증한다.

## 출제 단위와 수량

[문장 집계](../public/data/lessons.json)는 Lv. 2 표현과 Lv. 3~8 문장을 나누고, 선별 원문과 문형을 결합해 만든 연습 항목을 각각 표시한다. 한 항목에 정답이 여러 개여도 한 번만 계산한다. `node scripts/lessons.mjs --coverage`를 실행하면 일상·여행 등 주제별 수량을 단계별, 어휘 등급별로 볼 수 있다.

공용 항목의 출처, 앱 내 용도, 버전과 검수 범위는 개별 파일에서 중복하지 않고 각 묶음의 보고서에 기록한다. 발음 자료는 원 고지를 따르며 외부 자료의 이용 조건을 변경하지 않는다. 원본의 뜻과 예문, 허용 표현, 학습 팁에 문제 유형별 적용 조건을 결합해 출제한다. 학습한 항목은 표제어와 문형의 고유 ID로 찾는다.

전체 랜덤 학습에서는 같은 어휘 수준의 주제를 번갈아 뽑고, 최근에 연습한 문형이나 상황은 다른 후보가 있으면 뒤로 미룬다. 주제·등급·검색어를 지정한 경우에는 해당 범위 안에서만 구성한다. 무제한 세트는 출제한 문항과 조건을 저장한다. 다음 묶음도 같은 조건과 복습 비율을 사용한다.

## 검수 범위

기본 추천은 [등급별 검증 기록](validation-progress.md)에서 현재 판본과 뜻이 확인된 문항만 사용한다. 미진단 상태에서는 Pre-A1을 먼저 제공한다. 사용자가 직접 고른 등급이나 진단 결과가 있으면 해당 범위를 지킨다. 개발판에서 ‘전체 수준’을 선택하면 다른 등급의 검증된 표현을 연습할 수 있다. 홈 추천에는 기존 어휘 수준이 유지된다. 선택한 등급과 단계에 검토 중인 자료나 직접 추가한 표현이 있을 때만 자료 범위를 표시한다. 이때 ‘검토 중 포함’ 또는 ‘내 표현 포함’을 선택해야 해당 자료가 추가된다. 기존 세트의 출제 범위와 개인 기록은 유지한다. 제외 사유가 있는 문항과 미승인 초안은 새 문제로 내지 않는다.

어휘 진단은 검증된 단어와 보기만 사용한다. 기본 자료로 먼저 시작해 같은 등급에서 서로 다른 보기 네 개를 만들 수 없을 때는 진단의 정답 단어를 유지하고, 제공 중인 등급 안에서 가까운 등급의 오답 보기를 보충한다. 일반 추천과 빠른 학습에는 이 예외를 적용하지 않는다.

전 등급의 구조 검사를 유지하면서 Pre-A1부터 순서대로 문맥과 난이도를 검토한다. 기존 자료의 결함을 고치고 필수 누락을 보완하는 동안 수량을 늘리기 위한 신규 제작은 보류한다. 검증 기록은 AI 내용 검토와 앱 시험 결과이며 외부 전문가 감수나 실기기 발음 품질을 보증하지 않는다.

## 부족한 조합과 새 문장 검토

1. `pnpm content`로 현재 공용 자료를 만들고 `pnpm candidates`로 10문제가 채워지지 않는 주제·단계·어휘 등급을 찾는다. 연습 문항 수를 기준으로 하며, 마이크 사용 여부나 그림 묘사 같은 유형별 조건은 포함하지 않는다. 등록이 전혀 없는 조합은 별도 집계한다. 길이와 어휘 수준에 맞지 않는 조합을 억지로 채우지 않는다.
2. 예를 들어 `pnpm candidates 자연 5 A1 20 1 --sources`로 해당 조건의 영문 초안을 최대 20개 제안받는다. 마지막 숫자는 난수 시드다. `--sources`를 붙이면 후보별로 원문 두 개와 연결에 쓰인 동사, 앞뒤 구절을 볼 수 있다. 준비된 후보가 없을 수도 있다. 사용자의 지문, 오답, 메모, 복습 기록과 외부 API는 사용하지 않는다.
3. `scripts/drafts.ts`는 공용 학습 자료만으로 동사 앞뒤에 등장하는 구절의 빈도를 계산한다. 두 예문에서 같은 동사를 찾으면 앞 예문의 주어와 동사 형태에 뒤 예문의 나머지 구절 전체를 한 번만 연결한다. 인칭과 시제 단서가 충돌하는 조합은 제외한다. 주제, 길이, 구절의 빈도와 등급을 고려해 동사별로 후보를 고른다. 이 모델은 문법과 의미를 보장하지 못한다. 출력의 상태는 항상 `draft`다. 후보 생성은 제작자가 명시적으로 실행하며 앱 화면이나 빌드에서 실행되지 않는다.
4. 문맥이 맞는 후보만 선별하고 잘못된 부분을 고친 뒤 번역, 문법 항목, 구체적인 학습 팁과 허용 답안을 작성한다. 긴 문장은 의미 단위로 나눈 원문과 각 단위의 직역을 함께 기록한다. 중복, 영문 문법과 자연스러움, 번역, 정답 모호성을 각 항목마다 확인한다. 적절한 답을 정할 수 없거나 이용 조건이 불확실한 후보는 폐기한다.
5. 확인을 마친 묶음만 `content/reviewed/`에 별도 JSON으로 편입한다. 모델 초안에서 시작한 문장은 `dayling-ngram-v2`(이전 단어 기반 모델은 `dayling-ngram-v1`), 직접 작성한 문장은 `dayling-original`로 출처를 구분한다. 안정적인 ID와 묶음 버전을 지정한다. 검수 표시의 의미는 제작 단계 검토이며 전문 감수 여부를 나타내지 않는다.
6. `scripts/review.ts`는 승인 상태, 네 검수 항목, 영어·한국어 필수 필드, 대체 답안, 중복과 장문 구절 연결을 검사한다. 하나라도 실패하면 새 묶음을 빌드하지 않는다. 기존 문형을 새 문장으로 대체할 수 없다. `pnpm test`에서 축약형 중복, 단어 연결, 문법 색인과 채점까지 확인한다. 통과한 묶음의 출처와 검수 표시는 보고서의 `reviewed.sources`에 남는다.

브라우저의 [선택형 문장 비교](local-ai.md)는 공용 문제를 만드는 도구와 독립적으로 동작한다.
## 그림 묘사

`src/ui/illustrations/`에는 이 앱에서 그린 벡터 그림이 있다. `src/content/scenes.ts`에는 시각 정보의 한국어 대체 설명, 핵심어와 바꿔 쓸 수 있는 표현, 그림 81장에 대한 영어 예시 375개와 각각의 한국어 뜻이 있다. `src/content/sentences.txt`에서 그림 이름을 영어 문장과 한국어 뜻에 연결한다.

그림 묘사에서 “I see a red car.”와 “The car is red.”는 같은 그림에 쓸 수 있다. 직접 영작은 제시한 한국어의 뜻에 맞게 별도로 등록된 답안만 자동으로 인정한다. 색깔 같은 요소를 말하지 않아도 자연스러운 묘사가 있으므로 핵심어 수로 채점하지 않는다. 등록한 표현과 다른 답은 학습자가 예문과 비교한다. 기본 문장과 다른 예시로 맞혔을 때는 학습자 답 아래에 그 예시의 뜻을 표시한다. ‘다른 묘사 예시’에서 두 문장을 제외한 표현을 뜻과 함께 한 개씩 넘겨 보거나 들을 수 있다. 내 답의 다른 묘사와 현재 보고 있는 예시에서 각각 **단어 보기**를 누르면 축약형, 단어와 묶음 표현을 확인할 수 있다. 상세 창에서 표현을 저장하고 닫으면 같은 문제로 돌아온다.

기본 문장과 허용 답안, 별도의 그림 예시에 등장하는 영어 표기는 사전, 표현 묶음, 숫자, 축약형 설명 중 하나로 연결한다. `DAYLING_CAPTIONS=1` 환경 변수로 콘텐츠 테스트를 실행하면 `.local/captions.json`에 문장별 연결과 뜻 후보를 저장한다. 자동 검사는 연결 누락을 찾고, 문맥상 의미는 그림과 원문·번역을 한 쌍씩 대조한다.

개발 중 `pnpm dev`를 실행하고 별도 창에서 `node scripts/inspect.mjs artwork/rabbit/birds/branch 960`을 실행하면 세 장면의 대체 설명과 그림을 한 화면에 모아 확인할 수 있다. `pnpm run e2e tests/practice.spec.ts -g P11`은 320px 화면에서 Pre-A1, A1, A2, B1 등급을 직접 선택해 3단계와 4단계 각 10문제를 풀고, 제출 뒤 해설과 새로고침 복원을 확인한다.
