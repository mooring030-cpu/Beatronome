## v0.34 (2027-01-02) — 무작위 조작 점검

- **Fix:** YouTube 준비 전 버튼 오류, 영상 없이 ‘함께 재생’ 오류, 백업 파일 날짜, 자정을 넘긴 연습 기록.
- **Improve:** 연습 기록에 음감 시간, 화면 읽기용 이름.
- 신규 `QA_V034_MONKEY.py`, `QA_V034_FIXES.py`, `fix-v034.css`.

---

## v0.33 (2026-12-31) — 베이스 24프렛 · 5현

- **New (사용자 요청):** 음감 연습 베이스 24프렛, 5현(로우 B).

---

## v0.32 (2026-12-31) — 음감 연습

- **New (사용자 요청):** 음감 연습(`ear.js`, `fix-v032.css`).
- 신규 `QA_V032_EAR.py`.

---

## v0.31 (2026-12-23) — 전체 화면 점검

- **Fix:** 토스트의 터치 막힘, 진행 바·한손 바가 버튼을 가림, iPhone 가로 화면 전반, 실행 취소 위치, 흰색 기본 버튼, Meter Chain 상단 글자, 320px 화면.
- 신규 `fix-v031.css`, `QA_V031_ALL_SCREENS.py`.

---

## v0.30 (2026-12-23) — iPhone 화면 맞춤

- **Fix (사용자 캡처):** iPhone 12 mini에서 START·BPM ± 잘림, 박자 −/＋ 겹침, 홈 바 여백 중복, 일부 탭 제목과 시계 겹침.
- 신규 `fix-v030.css`, `QA_V030_IPHONE_FIT.py`.

---

## v0.29 (2026-12-22) — 2·4박 클릭 · 코드 진행 연습

- **New (사용자 선택):** 2·4박 클릭, 코드 진행 연습(`chords.js`, `fix-v029.css`).
- **Fix:** 재생 중 설정 변경 시 내부 마디 번호가 한 마디 밀림(Internal Clock·Auto Tempo), Stage·Focus를 바로 닫으면 빈 전체 화면에 갇힘, 실행 취소 버튼 대비.
- 신규 `QA_V029_CHORDS_BACKBEAT.py`.

---

## v0.28 (2026-12-22) — 전체 기능 점검

- **Fix (v0.26 회귀):** 재생 중 Meter Chain 편집이 보이는 항목이 아니라 첫 항목에 적용됨.
- **Fix (데이터 유실):** 프리셋·세트리스트·루틴을 불러오면 커스텀 튜닝, A4 기준음, 튜너 감도, 테마·빠른 메뉴 등이 예전 값으로 덮임. BPM 되돌리기가 그 사이의 연습 시간을 지움.
- 루틴 STOP→START 후 자동 진행, 튜너 마이크 중복·잔류, 그루브 프리셋 재생 중 전환, 연습 시간 저장, 손상 데이터 실행 오류, 음소거 표시, 단축키, 검색 항목 정리.
- 신규 `QA_V028_FEATURE_AUDIT.py`(19개 점검).

---

## v0.27 (2026-12-13) — 튜너 하단 잘림 수정

- **Fix (사용자 보고, iPhone):** 메뉴 높이를 border-box로 측정(홈 바 여백 반영), 튜너 가운데 영역이 남은 높이에 맞춰 축소, 휴대폰에서 제목줄 숨김. 신규 `QA_V027_TUNER_FIT.py`(24가지).

---

## v0.26 (2026-12-13) — 43개 상황 시뮬레이션, 숨은 버그 수정

- Auto Tempo 왕복 중 수동 BPM 변경 시 시작값으로 튐 → 수동 BPM이 새 시작점.
- 저장·프리셋·백업 값 전체 보정(BPM 문자 → 무음 버그, 소수 박자, Auto Tempo·Mute·타이머 범위).
- Meter Chain STOP 후 첫 항목 표시.
- 신규 `QA_V026_SIMULATION.py`(엔진 기록 기반 43개 상황).

---

## v0.25 (2026-12-13) — 템포 전체 점검, Auto Tempo 수정

- **Fix (사용자 보고):** Auto Tempo '증가'에 목표가 현재보다 낮으면 바로 목표(예: 60)로 떨어지던 문제 → 목표 방향으로 한 단계씩만, 방향이 안 맞으면 변화 없음 + 경고. 감소·왕복도 동일 원칙.
- 신규 `QA_V025_TEMPO_AUDIT.py`(분할·분모 8종, Auto Tempo 6종, TAP, Meter Chain).

---

## v0.24 (2026-12-12) — 그루브 박자 버그·메트로놈 탭, 튜너 전체 화면, MY FILE 삭제, YouTube '여기가 1박', 연습관리

- **Groove:** 4/4 외 박자에서 드럼이 클릭과 어긋나던 문제 수정(16분 길이 고정), 스윙을 셋잇단 위치로(이전 83% → 67%), 재즈·셔플 프리셋 8분 칸, 프리셋 적용 시 4/4. 그루브 화면 `메트로놈` 탭(템포·박자만)과 START.
- **Tuner:** 한 화면 레이아웃, 보조 설정 접기, 현 한 줄.
- **MY FILE 삭제:** 화면·코드·`pitch-shifter.js` 제거, 저장 데이터 유지.
- **YouTube:** '여기가 1박' 격자 정렬(재생·탐색·LOOP·속도·BPM 변경 시 자동), LOOP 적용 시 START부터 바로 재생, PC 폭 확대.
- **연습관리:** 곡 줄 손잡이·안내 겹침 수정.
- `fix-v024.css`. QA 신규 `QA_V024_GROOVE_TIMING.py`, `QA_V024_YOUTUBE_BEAT1.py`.

---

## v0.23 (2026-12-12) — 빠른 설정 팝업 깨짐 긴급 수정

- **Fix (사용자 보고):** '고급 기능 펼치기' 시 팝업 안 섹션이 눌려 사운드 줄·훈련 패널이 잘림 → 섹션 높이 유지 + 팝업 본문 스크롤. `QA_V022_LAYOUT.py` 검사 추가(v0.22 FAIL / v0.23 PASS).
- 2차 작업은 v0.24로 이동.

---

## v0.22 (2026-12-12) — 메트로놈 전체 화면, 팝업, 클릭음 정리, Stage 조작

- **메트로놈 화면(사용자 요청 1~4):** 화면 높이에 맞춘 레이아웃(휴대폰 스크롤 없음), 박자 칸 높이 72~271px, 박자 [−]n[+], 분모·분할 원탭 버튼, 큰 TAP, PC/가로 태블릿 2열 전체 화면. `[−][START][+]` 유지.
- **Meter Chain·빠른 설정(5):** 버튼 → 시트(▶ START 포함), Meter Chain이 앞. 재생 중 적용 시점은 빠른 설정으로 이동.
- **글자 복사 방지(7):** 입력칸 외 선택·길게 누르기 메뉴 차단.
- **클릭음(11):** Basic·Wood·Digital·Clave만 유지, 삭제 소리는 Basic으로 자동 이전. Wood/Clave/Digital 재설계(강박·일반·분할 음높이 구분).
- **Stage(13):** 화면 Pulse(끄기 가능), BPM ±·TAP·박자·분모·분할 조작, LOCK 시 박자 변경도 차단.
- **누름 횟수(14):** 분모·분할·박자·Stage 진입 1번으로. 추가 제안은 QA_V022.md.
- `fix-v022.css` 번들. QA 신규 `QA_V022_LAYOUT.py`, `QA_V022_CLICK_SOUNDS.py`.

---

## v0.21 (2026-12-12) — Groove voice cleanup, audible-time visuals, tuner reference tones

- **Fix (사용자 보고):** Groove 장시간 무음 위험 — 클릭/드럼/기준음 한 타의 노드를 끝나면 disconnect(`releaseWhenDone`). 64초 테스트에서 생성 3,257개 중 동시 연결 최대 163개.
- **Fix (사용자 보고):** 템포 감소 시 시각 불일치 — `audibleAudioTime()`(getOutputTimestamp/outputLatency)로 박 표시를 들리는 시각에 맞춤(v0.20은 30~50ms 앞섬), Auto Tempo BPM 숫자는 해당 마디(새 템포 간격) 시작 시 표시, STOP 시 대기열 비움, 숨김 중 시각 대기열 정리.
- **Fix (사용자 보고):** 튜너 기준음 '둥'만 남 — 순수 사인 → PeriodicWave 정확 배음 플럭(저음 2~8배음 강조, 감쇠 필터), 재터치 시 이전 음 정리. 93개 기준음 0.27센트 이내, 250Hz 하이패스 후에도 음정 검출.
- QA 추가: `QA_V021_GROOVE_NODES.py`, `QA_V021_VISUAL_SYNC.py`, `QA_V021_TUNER_TONES.py`. 테스트 API 추가.


---

## v0.20 (2026-12-08) — Auto-apply updates + practice tab UI/UX

- **Fix (사용자 보고):** 수동 새로고침 전까지 구버전 유지 → `controllerchange` 시 새 버전 확인, 유휴(재생·튜너·MY FILE 열림·YouTube 재생·입력 없음)이면 자동 reload, 아니면 배너+4초 재시도+복귀 시 재시도, [지금 업데이트]. 루프 방지 키는 실제 reload 직전에만 기록.
- **Fix:** YouTube 플레이어 부재 시 `undefined===undefined`로 재생 중 오판(자동 업데이트 테스트에서 발견).
- **MY FILE:** VOLUME 카드(음악 음소거·±·슬라이더, 클릭 볼륨) PLAY 아래 배치, `s.localMuted`, 파일명 아래 180px 빈칸 CSS 수정, 최근 파일 한 줄 칩.
- **YouTube:** LOOP 위쪽 유지, 폰에서 구간 없으면 접힘 시작(선택 기억), 시간 입력 이중 테두리 정리. 클릭 볼륨 행 공용 바인딩.
- `fix-v020.css` 번들 추가. QA: `QA_V020_AUTO_UPDATE.py`(실제 SW) 3/3, `QA_V020_PRACTICE_UI.py` 6/6, 전체 회귀 통과. `QA_V018_FIRST_CLICK_AUDIO.py` 캡처 노이즈 보정.


---

## v0.19 (2026-12-08) — YouTube VOLUME card in practice tab

- 사용자 요청: 연습 탭 YouTube 볼륨 조절이 어려움 → 앱에 YouTube 볼륨 컨트롤 자체가 없었음(임베드 기본 바는 PC hover 전용·모바일 없음).
- VOLUME 카드 추가(METRONOME 아래): 영상 ±5%·1% 슬라이더·음소거(올리면 자동 해제), 클릭 볼륨 ±5%·슬라이더(10~100, 사운드 탭과 연동). 두 줄 배치로 320px에서도 슬라이더 120px 이상 확보.
- `backing.js` 볼륨 저장(`youtube.volume/muted`)·다음 영상 적용·플레이어 측 변경 폴링, iOS/iPadOS는 영상 레벨 비활성+안내(음소거·클릭 동작).
- `app.js` `getClickVolume/setClickVolume` API와 `beatronome:click-volume` 이벤트. `fix-v019.css` 번들 추가.
- QA: `QA_V019_YT_VOLUME.py` 9/9 외 전체 회귀 통과.


---

## v0.18 (2026-12-08) — Stability patch + first-click timbre on START

- 버전 규칙 변경 첫 릴리스(0.17.11 → 0.18).
- **Fix (사용자 보고):** BPM 변경 후 START 시 첫 클릭만 소리가 다름. 녹음 샘플 디코딩 전에 첫 클릭이 예약되어 합성음으로 대체되던 경쟁 상태 → `startCore()`에서 AudioContext 재개 후 샘플을 최대 1.5초 대기. 재생 중 Basic 전환도 샘플 준비 후 교체.
- **Fix:** MY FILE 파형 — OfflineAudioContext 8kHz(대체 22.05kHz) 디코딩, PCM 48MB 예산 초과 시 생략, 파일 복사·PCM 보관·실시간 AudioContext 추가 생성 제거, 늦은 파형 무시.
- **Fix:** 페이지·서비스워커 버전 일치 + 캐시 완전 시 `CLEANUP_OLD_OFFLINE_CACHES` 전송(이전엔 미호출로 버전마다 캐시 누적).
- **Fix:** 세트리스트 곡 이름 `escapeHtml`. 클라우드 적용 플래그 `finally` 복구, 저장 예외 방어(cloud meta·탭·온보딩).
- **QA 추가:** `QA_V018_FIRST_CLICK_AUDIO.py`(실제 출력 녹음 비교), `QA_V018_SW_CACHE.py`(실제 SW), `QA_V018_WAVEFORM.py`. 세 검사 모두 v0.17.11에서 FAIL, v0.18에서 PASS.


---

## v0.17.11 (2026-12-08) — Deploy repo cleanup after account transfer

- 프로젝트를 ChatGPT에서 Claude로 이전. GitHub `mooring030-cpu/Beatronome` main(`53c9518`)과 인수인계 ZIP v0.17.10을 전수 비교: ZIP 파일은 모두 동일, 저장소에만 잔재 존재.
- 삭제: `stem-separation.js`, `stem-worker.js`(v0.17.4에서 제거 결정된 AI 코드), `beatronome-v0124-work/`(v0.12.4 앱 사본 34개 파일, 자체 sw.js 포함), `HISTORICAL_TESTS/`와 동일한 루트 QA 스크립트 15개.
- 이동: 보관본이 없던 `QA_V0170_TESTS.js`, `QA_V0172_*`(3), `audio_browser_qa.py`, `browser_dom_qa.py`, `browser_functional_qa.py` → `HISTORICAL_TESTS/`. v0.17.10 QA 스크립트도 보관하고 루트는 `QA_V01711_*`로 승계.
- 버전 `0.17.11`: `app.js`, `sw.js`(캐시 `beatronome-offline-v0.17.11`), `index.html` 에셋 쿼리·표시, `quality.js` 폴백.
- 검사 추가: 배포 루트 잔재 금지(`QA_V01711_TESTS.js`, `VERIFY_RELEASE.py`). 브라우저 하네스 Chromium 경로 이식성 수정.
- 앱 기능·저장 스키마·CSS 변경 없음. 검증 `QA_V01711.md`.


---

## v0.17.10 (2026-12-02) — More menu close navigation / settings responsive layout

- 더보기 메인에 **✕ 닫기 → 메트로놈**. 더보기에서 진입하는 클릭 사운드/프리셋/뮤직 지식/매뉴얼에 **✕ 닫기 → 더보기** 버튼 추가.
- Practice Tools의 기존 `← PLAYER`는 연습 탭에서 진입한 경우에 유지, 더보기에서 열면 `✕ 닫기 → 더보기`. 연습 관리 타이틀 우측에도 현재 진입 화면으로 돌아가는 독립된 메뉴 닫기 버튼 제공.
- 앱 설정 기존 X는 `✕ 닫기`로 표시, 검색/Stage Mode 닫기는 접근성 명칭 보완.
- **실제 결함 재현·수정:** 768px 이상에서 설정의 Theme/Interface Size Grid 텍스트 열 너비 0px → 글자가 한 자씩 아래로 쌓임. `사용 매뉴얼`도 동일. 반응형 Grid 행·열 명시로 해결. 280~1920px 총 11개 폭 점검.
- Community `Han Jazz Bass` → `hanjazzbass`, `Neuf Bass 네프베이스` → `네프베이스 Neuf Bass` (URL 변경 없음).
- Node 53/53, Chromium 1,027/1,027, 정적/해시 검증. iOS/Android 실기기·실외부서비스 검증 미수행으로 남김.
- 저장키·BPM·오디오 및 기존 기능 관련 로직 변경 없음.


---

## v0.17.9 (2026-12-02) — Pretendard typography and Community display name
- 요청에 따라 `DEVELOPER` 카드 이름 `anthonic` → `Anthonic` 변경. @anthonic0123 계정·Instagram 링크 유지.
- CSS의 무료 상업 사용 가능한 Pretendard Variable 1.3.9 (OFL-1.1) 우선 적용 및 시스템 폰트 폴백 지정. 폰트 파일 배포하지 않고 공식 CDN CSS 연결, 고지 문서 추가.
- 메트로놈·MY FILE·YouTube·Groove·Tuner·음악 지식·Community 등 소형 글씨 9~11px 영역을 선택적으로 11~13px대에 소폭 확대. BPM 큰 숫자, 기존 버튼 배치, 앱 로직 및 영구 저장키는 그대로.
- Chromium 7뷰포트 425/425 UI·기능 검사, Node 최신 25/25 회귀 및 오디오/조작 15/15 검사 통과. 실제 iOS Safari/Font CDN 다운로드/외부 서비스 검증 불가, 기록에 명시.
- PWA 자산/서비스워커 버전 v0.17.9로 분리, 소스 체크섬 갱신.

## v0.17.8 (2026-12-02) — Community roles / mobile double-BPM fix

- **Community 명칭 개선:** 더보기 홍보 섹션의 제목은 `Community`, 상단 분류는 `BEATRONOME COMMUNITY`로 통일. `DEVELOPER · anthonic`, `FEATURED ARTIST · 이한범 (Han Jazz Bass)`, `BASS WORKSHOP · Neuf Bass (네프베이스)` 3카드 구성. Instagram 주소/보안 속성/독자 디자인 SVG는 유지. `최고의` 수식어 제거.
- **점검 중 발견·수정:** 모바일 브라우저에서 손가락 TAP 이벤트의 `click.detail`이 0인 경우가 있어, BPM +/− 1회 터치가 +2/−2로 처리될 수 있었음. 기존 포인터 입력의 후속 click을 한 번만 소비하며 키보드/VoiceOver 대체 클릭은 허용하도록 이벤트 처리 수정. 실제 Chromium 모바일 터치로 120→122 재현 후 120→121 수정 확인; 직후 키보드 Enter도 정상 작동.
- **범위:** app.js의 BPM 버튼 클릭 디듀플리케이션 및 버전 문자열, index.html Community 텍스트, sw.js 버전. 오디오 스케줄러, 백업, YouTube, 로컬 파일, 클라우드 처리 방식은 수정하지 않음. PWA 캐시 v0.17.8로 격리.
- **검증:** 7개 뷰포트 397개 브라우저 체크 0 실패, Node 40건, Chromium 오디오 상태 5/5, 임시 저장소 저장→재실행 복원 통과. 실제 iOS Safari·외부 서비스 미검증. 자세한 내용 `QA_V0178.md`.


## v0.17.7 (2026-12-02) — MORE: Creator & Community / Legal Notice

- 더보기 탭에 개발자(@anthonic0123), 베이시스트 이한범(@hanjazzbass), 베이스 공방 네프베이스(Neuf Bass, @neuf_bass) 홍보 링크 3개 추가.
- 외부 이미지·공식 Instagram 상표·로고를 내려받지 않고, 자체 제작한 중립 SVG 아이콘으로 카드 전체를 클릭할 수 있게 구성. 새 탭 열기 및 `rel=noopener noreferrer` 적용.
- 더보기 하단에 접이식 저작권/오픈소스 안내 추가, 기존 `THIRD_PARTY_NOTICES.txt`에 접근할 수 있도록 링크 제공.
- 소스·기본 WAV·앱 아이콘·외부 의존성·YouTube 플레이어·로컬 파일 이용·홍보 문구를 대상으로 저작권/라이선스 정적 점검 진행. 법률 확정 판정 아님; `COPYRIGHT_AUDIT_2026-12-02.md` 참조.
- 메트로놈 오디오, YouTube/Backing, 저장·동기화 JS 로직에는 기능적 변경을 하지 않음.
- PWA 버전 0.17.7 및 오프라인 캐시 격리 업데이트.

## 2026-11-30 / v0.17.6 — Main BPM Transport & First-click Continuity

- **요청 1:** ROTATE 다이얼 제거, START 왼쪽 `−`·오른쪽 `+` 원형 큰 버튼으로 이동. 하단 중복 버튼 제거. 첫 터치 짧게 ±1, 450ms 롱프레스부터 ±10씩(180ms 반복) 적용. `pointercancel`·포인터 업·앱 비활성화 시 반복 정지; BPM Lock/Undo/저장 동작 검증. Mini Mode의 BPM 버튼도 같은 버튼 처리기를 사용하므로 미작동 방지.
- **요청 2:** BPM·분할·박자/분모 변경 시 `now+50ms`에 강제로 beat0를 만들던 `liveChangeBoundary()`를 실제 안전한 예약 박 경계(+105ms 이상)로 교체. 변경 첫 클릭은 일반 박과 같은 샘플/게인으로 일회성 정규화하며, 나머지 마디의 사용자 `Accent(A)` 지정은 유지. 수동 첫 박 맞추기 기능의 명시적 강박은 그대로 보존.
- **구현:** `app.js`, `index.html`, 새 `fix-v0176.css` 및 런타임 `beatronome.bundle.css` 덮어쓰기, 버전 동기화 `sw.js`.
- **검사:** Node 신규 8건, BPM 오디오 가드 7건, 핵심 회귀 19건, 기존 기능 6건, Chromium 4개 폭(320/390/768/1366px)·클릭/롱프레스/Lock, 실제 Chromium WebAudio BPM 연속 변경 검증. **iPhone 실물/분할 변경 시 실제 스피커의 음색·음압은 미검증.**

## 2026-11-26 / v0.17.5 — Live BPM Click Peak Guard

- **사용자 실사용 보고:** 메트로놈 실행 중 BPM을 바꿀 때 소리가 갑자기 매우 커지는 현상.
- **코드 원인:** 기존 '즉시' 적용은 BPM 변경마다 현재 오디오 시간 + 50ms에 새 클릭을 강제로 예약했고, 그 직전의 기존 예약 클릭을 유지할 수 있었음. 70ms 간격 +/- 롱프레스 중 근접 클릭이 연속 생성되는 구조였음.
- **개선:** `stableBpmChangeBoundary()`에서 이미 예약된 다음 안전한 박 경계(최소 105ms 처리 여유)를 찾아 기존 클릭을 교체. 예약된 박이 없으면 오디오 스케줄러의 다음 미예약 스텝을 사용하며, 안전한 시점이 없으면 중복 재예약하지 않고 변경된 BPM을 다음 스케줄링에 적용.
- **보존:** 박자/분할 변경과 첫 박 수동 동기화는 기존 경로 사용. BPM 설정 저장/출력 Boost/일반 볼륨/오디오 그래프는 수정하지 않음.
- **검증:** Node 신규 7/7, 기존 핵심 회귀 19/19, 기존 안정화 6/6, Chromium WebAudio 실구동 16회 연속 BPM 조절(약 70ms 간격)에서 충돌 클릭 없음. 실제 iOS 기기 청음은 미검증.
- **배포:** PWA 코드와 정적 자산 URL v0.17.5로 변경, GitHub Pages 배포 필요.

## 2026-11-22 / v0.17.4 — Stability: AI 악기 분리 기능 전체 제거

- 사용자 요청: 모바일에서 안정적으로 쓸 수 없는 AI STEM MIXER 및 PC 전용 AI_BACKEND를 패치에서 완전히 제거. 새 기능 추가 없음.
- 실행 코드(`stem-separation.js`, `stem-worker.js`, `AI_BACKEND/`), HTML 옵션, 스템 오디오 라우팅, 오프라인 캐시 연결, AI 모델 라이선스 표기를 제거.
- MY FILE 전체 볼륨 0~100%와 일반 음악 재생, YouTube, LOOP, 메트로놈 동시재생, 기존 로컬 저장 데이터는 유지.
- 소스 버전/서비스워커 0.17.4 일치, 테스트 및 파일 해시 기록 갱신. 실제 iOS 기기는 검증 범위 밖.

## 2026-11-21 / v0.17.3 — AI Stem 브라우저 메모리 오류 대응: PC 네이티브 경로 추가

- 사용자 실사용 보고: v0.17.2에서 분리 엔진이 `브라우저 메모리 또는 WebAssembly 제한` 오류로 실패함. 이전 v0.17.2의 Worker 격리는 하드 메모리 제한을 해결하지 못함.
- `AI_BACKEND/`: PC에서 Python Demucs 6파트 추론을 실행하고 동일 출처 페이지로 6개 오디오 결과를 반환하는 선택형 로컬 서비스 추가. 정적 GitHub Pages 설치와 별개의 옵션임.
- `stem-separation.js`: 로컬 AI 서비스의 Health 확인 → 작업 생성/상태 폴링/파일 회수/취소 지원, 미연결이면 기존 브라우저 작업 유지. 오디오 선택 변경 시 기존 작업 안전 취소.
- `stem-worker.js`: `Aborted()`에 대한 과도하게 확정적인 메모리 오류 문구를 정리, PC 대체 실행 안내.
- `index.html`·`beatronome.bundle.css`: 처리 엔진 연결 상태 및 간단한 사용 안내 추가.
- **실제 6-stem 추론은 미검증** (외부 모델 다운로드 제한). API 계약/모의 결과, 브라우저 엔진 복귀 및 정적 검증 분리.

## 2026-11-21 / v0.17.2 — AI 오류 격리 및 플레이어 전면 UX 개선

- 사용자 보고 오류 `AI 분리 실패: Aborted()` 대응: 전용 Worker, 명시적인 에러 분기, 취소/재시도, 원본 오디오 보호. **실제 모델 성공은 검증 전**.
- STEM 전체 음원 6파트 분석(부분 선택/수동 분리 WAV 가져오기 제거), 44.1k 입력에 불필요한 OfflineAudioContext 회피, 원본/파트 볼륨 연결.
- YouTube LOOP `mm:ss`/`hh:mm:ss`; Premium/광고 및 YouTube 음원 분리 안내 UI 제거.
- YouTube 영상 우측(태블릿·PC)/바로 아래(모바일)에 동시재생·명시적 메트로놈 OFF·첫 박 수동 동기화·미니 SPEED 제공. MY FILE도 같은 원칙.
- Meter Chain → QUICK SETUP 순서 변경. 오래된 CSS 중요도 규칙을 덮어 실제 표시 순서까지 조정.
- Node Mock 9건·기존 회귀 19건·Chromium 5개 폭 사용자 조작 테스트 통과. 실제 iOS/YouTube/대용량 외부 AI 추론 미확인.


## v0.17.0 | 2026-11-21 | Audit-wide Stability, Audio, Data Backup, Meter Chain & Manual Sync

- 기준: v0.16.9 소스 + 31항목 종합 점검(확인된 결함 B-01~07, 실기기 위험 R-01~10, 개선 제안 I-01~14).
- **확인 결함 수정**: 드럼 OFF 정규화 B01, 5초 실행 취소 B02, 백그라운드 타이머 B03, 전체 백업 B04, YouTube SDK 실패 재시도 B05, 현재 버전 전용 QA B06, Quality/UX 버전 불일치 B07.
- **오디오**: 예약음원 취소·적용 시점 선택; 백그라운드 예약 기반 구조 유지·복귀 시 타이머/오디오 복구 보완. iOS/PDF/BT 청음은 미검증.
- **동시재생**: 로컬 Backing/YouTube 동일 사용자 클릭 내 시도; 수동 Sync Offset ±500ms, TAP BPM. 영상과 샘플 정확한 위상 동기 보장 없음.
- **사용자 데이터**: v2 JSON 백업(설정, 루틴, 프리셋, Backing 영상/마커), 선택 복원/실패 롤백, Cloud 동시 편집 백업 및 JSON 내보내기.
- **UI**: Meter Chain 현재/다음, 저장 패턴, 진동 미지원 경고, 오디오 진단, VoiceOver/키보드 일부 레이블, 1개 CSS 런타임 번들.
- **회귀 검사**: Node 17/17, Chromium DOM 18/18, Chromium AudioContext running→BPM 조작→stop, JS/CSS/ID/캐시 검사. 하드웨어/실서비스 검증 미실시: `QA_V0170.md`·`HARDWARE_QA_CHECKLIST.md` 참고.
- **배포**: GitHub Pages 배포는 사용자가 수행하며 배포 상태는 검증하지 않음. 진행 중 세션 강제 새로고침하지 않는 SW 정책 유지.


## v0.16.9 | 2026-11-21 | iOS Long-press · Inline Meter/Subdivision · Advanced Utilities · Numeric Meter Chain
- 사용자 요청 4건: iPhone 조작 버튼 롱프레스 시 복사 메뉴, 메인에서 빠른 설정을 바로 조작, Count-in/Pulse/진동 고급 기능 이동, Meter Chain 박자·분모 숫자 선택.
- `index.html`: 팝업 `coreSettingsModal`을 제거하고 **박자/분모 - TAP - 분할** 3열로 배치; BPM −/+ 버튼 유지. 클릭 사운드·고급 기능 토글·FOCUS를 별도 노출; Count-in/Pulse/진동을 고급 훈련 내부로 이동. Meter Chain 선택 단계 편집·사용자 숫자 추가 UI 신설.
- `app.js`: 기존 설정 객체 및 저장키에 연결해 단일 제어 ID 유지; 체인 선택 단계 편집/추가 이벤트 및 렌더 동기화. 길게 누를 때 앱 버튼의 contextmenu/selectstart만 차단하고 텍스트 입력은 예외 처리. 워커/워크렛 URL의 버전 갱신.
- `fix-v0169.css`: 터치 콜아웃 금지(버튼 한정), 작은 화면 3열 리듬 설정 및 간결한 TAP, 메인 설정 및 고급 기능·체인 편집 레이아웃.
- `sw.js`: 0.16.9 캐시 및 새 스타일 등록, HTML·JS·CSS 쿼리 통일.
- 기존 WebAudio/YouTube/Cloud Sync 엔진은 수정하지 않음.
- **검증:** Node v0.16.6 회귀 + v0.16.9 정적 QA, Chromium 320/390/768/1366px 실제 DOM 조작 테스트 통과. 가상 브라우저는 URL 직접 접속 제한으로 `set_content` 내장 자산을 사용. iPhone 실기기 터치·실제 오디오 출력·YouTube는 미검증. 상세 `../QA_V0169.md`.

# Beatronome 누적 변경 이력

> 기록 근거: 제공된 v0.16.6 ZIP 안의 `README.md`, `QA_*.md`, `V*.md` 및 실제 `app.js`, `backing.js`, `index.html`, `sw.js` 검토. 누락된 초기 버전은 임의로 복원하지 않음.

## v0.16.8 | 2026-11-21 | YouTube Clear · iPhone/iPad Audio Recovery
- 사용자 추가 요청: YouTube 영상 불러온 후 빈 화면으로 초기화, iPhone/iPad에서 메트로놈 시작 시 간헐적 무음(앱 재시작 후 동작).
- `index.html`, `fix-v0168.css`: YouTube URL 오른쪽에 **초기화** 버튼 추가. iOS 메트로놈 화면에 **↻ 소리 복구** 버튼 제공.
- `backing.js`: YouTube iframe destroy 및 재삽입, 영상 URL/ID·시간·Seek·구간 Loop·현재 영상 키를 초기화하고 저장. API 로딩 중 지우기 및 늦은 iframe 이벤트를 무시. 기존 재생 속도/마커 데이터는 보존.
- `app.js`: 초기 START에서 iOS audioSession ambient/playback 강제 교대 제거, `suspended`뿐 아니라 `interrupted` 상태도 검사. 정지 상태에서 중단된 WebAudio Context 재생성, 재생 중에는 resume 우선. 재생 실패 시 플레이 표시를 켜 두지 않고 수동 복구 유도.
- 사용자 제스처에서 20ms 초저레벨 오디오 신호를 예약해 iOS 오디오 경로 초기화를 돕고, Basic WAV 18개를 병렬 비차단 로딩(준비 전에는 기존 synth fallback 사용). 1.2초 이내에 오디오가 동작하지 않으면 무한 대기 대신 실패 표시.
- 화면 복귀 시 iOS `resume()`을 시도하며, 수동 복구에서는 오디오 그래프를 재생성하되 BPM/프리셋/설정은 유지. 재생 중 워커/워크렛 비동기 생성 레이스 방어 및 Stop 도중 늦게 재생되는 문제 차단.
- `sw.js`: v0.16.8 버전 분리 캐시 + 신규 CSS 등록, `manifest.webmanifest`/HTML 쿼리 통일.
- **검증**: 정적 검사, v0.16.6 회귀 및 v0.16.8 신규 Node 가상 이벤트 모의 QA 통과. **실제 iOS Safari/PWA 청음·실제 YouTube 재생은 미검증**; 브라우저 내 URL 접근이 제한되어 UI 런타임 렌더까지 확인하지 못함. 상세: `../QA_V0168.md`.

## v0.16.7 | 2026-11-21 | Background Audio · Mobile UI · Meter Chain · YouTube
- 사용자 요청: PDF/타 앱 백그라운드 전환 후 템포 저하, PC·태블릿 UI 차이, Meter Chain 팝업 의존, YouTube+메트로놈 동시 재생 실패.
- `app.js`: AudioWorklet/Worker/타이머 다단 스케줄 heartbeat, 백그라운드 3초 선예약(자동 템포는 1초), 끊긴 스케줄의 박자 위상 복구, Stop 시 예약 드럼·클릭 취소. OS가 AudioContext 자체를 중단하는 상황은 복구 보장 불가.
- `fix-v0167.css`: 태블릿·PC·모바일 단일 열(최대 760px) + 하단 메뉴 UI 통일.
- `index.html`: Meter Chain을 설정 팝업 밖으로 옮겨 고급 훈련 바로 위에 표시. YouTube 동시 재생 버튼 및 상태 표시 추가.
- `backing.js`: YouTube iframe play 전에 **사용자 클릭 이벤트 안에서** 메트로놈 시작 요청; 영상이 시작한 메트로놈만 영상 정지 시 종료. 첫 박 자동 정렬 기능은 아님.
- `sw.js`: `0.16.7` 캐시 및 신규 CSS/AudioWorklet/Worker 포함. QA 0.16.6 + 신규 0.16.7 회귀 검사 실행.
- 검증: Node 정적/모의 테스트, Chromium (390·768·1366px) DOM/버튼 렌더 및 가상 오디오/YouTube 이벤트 통과. **실제 PDF 백그라운드, iOS·Android, 실제 YouTube·GitHub Pages·Supabase는 미검증.** 상세: `QA_2026-11-21.md`, `../QA_V0167.md`.

## 2026-11-17 | 프로젝트 이력관리 통합 (기능 버전 변경 없음)
- 제공된 최신 ZIP이 **v0.16.6**임을 소스·manifest·서비스워커 기준으로 확인.
- 기존 이력관리 초안의 `v0.16.5`, `미해결/소스 미검증` 표기를 실제 0.16.6 반영 상태에 맞춰 정정.
- `PROJECT_HISTORY/` 아래 개발 이력, 문제 추적, 의사결정, 재검증 계획, QA 및 소스 식별 기록 추가.
- 루트 `README.md`의 첫 제목이 구버전 0.16.5로 남아 있던 문서 오류만 교정. JS/CSS/오디오/manifest/서비스워커 실행 파일 **변경 없음**.

## v0.16.6 | Recent / Internal Clock / Save & Sync
- 최근 본 항목/즐겨찾기 칩이 기본 흰색으로 보일 수 있는 CSS 배경 미지정 문제 개선 (`fix-v0166.css`).
- 훈련 패널 접기 또는 고급 기능 숨기기 시 Internal Clock 자동 OFF + 로컬 저장. 소리/무음 마디 수는 유지.
- `practice.trainingExpanded` 저장, 구버전 저장값·프리셋·클라우드·백업 적용 시 숨겨진 ON 상태 정규화.
- 실시간 오디오 스케줄러가 변경된 training 값을 참조하도록 유지; BPM 지연 저장은 화면 종료 시 flush.
- 동기화 요청 도중 새 편집을 지우지 않도록 수정 리비전 감지 및 후속 동기화.
- 근거: `QA_V0166.md`, `QA_V0166_TESTS.js`, 소스. 실기기/실서버는 미검증.

## v0.16.5 | Knowledge 카드·튜너 겹침
- 레퍼런스 카드의 즐겨찾기/확장 컨트롤을 같은 흐름 그룹으로 배치; aria 상태 및 작은 화면 대응.
- 태블릿 너비의 튜너 표시/현 카드 행 겹침 개선.
- 근거: `QA_V0165.md`, `V0165_FIX_NOTES.md`.

## v0.16.4 | LOOP 및 YouTube 속도
- 로컬·YouTube A–B LOOP 표기를 `LOOP`, 구간 버튼을 `START`/`END`로 통일.
- YouTube 속도 25–200%(5% 단계) 슬라이더, 숫자 직접 입력 및 ±5% 버튼 추가.
- iframe API가 지원하는 실제 속도와 사용자가 요청한 속도를 분리 표시.
- 근거: `V0164_CHANGELOG.md`, `QA_V0164.md`, `backing.js`, `index.html`.

## v0.16.3–0.16.4 | 반응형 배치 개선
- 연습 Backing Player 너비 및 좌우 콘텐츠 배치, 더보기 9개 카드의 그리드 위치 수정.
- 근거: `V0163_FIX_NOTES.md`. 해당 파일 제목에는 0.16.4로 기록된 부분이 있으므로 버전 경계는 원본 문서의 표현을 유지함.

## v0.16.0–v0.16.2 | 디자인/인터랙션/성능
- Jazz/Studio 다크 테마의 색상/카드 레이아웃 체계화, 퀵시트/탭 이동 애니메이션, 프리셋 롱프레스 메뉴, reduced-motion 지원.
- 근거: 제공된 `README.md` 역사 부분, `QA_V0162.md`.

## v0.15.0–v0.15.1 | Backing Player·상태 진단
- 로컬 음원 파형 Seek·A–B Loop·최근 파일 설정 복원, 상태 진단 기능 추가.
- 근거: 제공된 `README.md` 역사 부분, `QA_REPORT.md`.

## v0.14.4–v0.14.6 | 캐시·설정·오디오 안정성
- 버전별 캐시/프리셋 병합·백업, 설정 카테고리 정리, 스케줄러 진단·튜너 표시 안정화.
- 근거: 제공된 `README.md` 역사 부분.

## 새 버전 기록 템플릿
### vX.Y.Z | YYYY-MM-DD
- 변경 요청 / 관련 BUG·TODO:
- 변경 파일:
- 적용 내용:
- 자동 테스트 결과:
- 실기기/실서버 결과 (미검증이면 명시):
- 남은 위험/배포 메모:


## v0.17.1 · 2026-11-21 — YouTube Loop UX + Local AI Stem Mixer
- YouTube Loop 위치를 영상 상단의 접이식 구간 설정으로 이동. 초 단위 START/END 직접 입력, 현재 시점 복사, 적용 시 LOOP ON, 지속 입력값 보존.
- YouTube Premium 이용자 외부 원본 영상 열기 링크 및 공식 로그인/쿠키 안내 추가. **임베디드 광고 제거 기능 없음.** YouTube 스트림 추출 및 오디오 분리 없음.
- MY FILE에 6-stem Demucs ONNX 모델을 이용하는 실험적, 사용자가 직접 시작하는 AI 분리 옵션 추가(보컬/드럼/베이스/기타/피아노/그 외). 외부 모델 약 136MB 필요, 메모리 대량 사용, 구간 제한 있음.
- 이미 분리된 로컬 파일 2~6개 다중 불러오기, 볼륨(0~200%)/MUTE/초기화/원본 복귀, 메트로놈 동시재생과 마스터 영상의 타임라인 연동. 다른 트랙 선택 시 미디어 객체 URL 해제.
- 소스 탭 변경 시 비활성된 탭의 소리 재생 중단, 새 오디오 소스 전환과 객체 정리, PWA 오프라인 쉘에 새 분리 스크립트 추가.
- Node 회귀 19, Chromium 기능 18, 로컬 Stem Mixer Chromium 12, 320~1366px 반응형 검사 통과. **원격 Demucs 실제 실행과 iOS 실기기/실제 Premium 광고 여부는 미검증.**
