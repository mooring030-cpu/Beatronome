# v0.34 배포·검증 체크리스트 (2027-01-02)

- [x] 무작위 조작, 수정 5/5, 전체 회귀, VERIFY_RELEASE.
- [ ] 실기기.

---

# v0.33 배포·검증 체크리스트 (2026-12-31)

- [x] 음감 8/8, 전체 화면 520/520, 브라우저 1125/0, VERIFY_RELEASE.
- [ ] 실기기.

---

# v0.32 배포·검증 체크리스트 (2026-12-31)

- [x] 음감 8/8, 전체 화면 510/510, 전체 회귀, VERIFY_RELEASE.
- [ ] 실기기.

---

# v0.31 배포·검증 체크리스트 (2026-12-23)

- [x] 전체 화면 420/420, 전체 회귀, VERIFY_RELEASE.
- [ ] 실기기.

---

# v0.30 배포·검증 체크리스트 (2026-12-23)

- [x] 화면 104/104, 회귀, VERIFY_RELEASE.
- [ ] 실기기.

---

# v0.29 배포·검증 체크리스트 (2026-12-22)

- [x] 신규 10/10, 기능 점검 19/19, 시뮬레이션 43/43, 회귀, VERIFY_RELEASE.
- [ ] Pages 반영.

---

# v0.28 배포·검증 체크리스트 (2026-12-22)

- [x] 기능 점검 19/19, 시뮬레이션 43/43, 회귀, VERIFY_RELEASE.
- [ ] Pages 반영.

---

# v0.27 배포·검증 체크리스트 (2026-12-13)

- [x] 튜너 맞춤 24가지·회귀·VERIFY_RELEASE.
- [ ] Pages 반영.

---

# v0.26 배포·검증 체크리스트 (2026-12-13)

- [x] 시뮬레이션 43/43, 회귀, VERIFY_RELEASE.
- [ ] Pages 반영.

---

# v0.25 배포·검증 체크리스트 (2026-12-13)

- [x] 템포 점검·회귀·VERIFY_RELEASE.
- [ ] Pages 반영.

---

# v0.24 배포·검증 체크리스트 (2026-12-12)

- [x] 신규 2종 + 전체 회귀·VERIFY_RELEASE.
- [ ] Pages 반영, v0.23 기기 자동 업데이트.

---

# v0.23 배포·검증 체크리스트 (2026-12-12)

- [x] 팝업 검사·회귀·VERIFY_RELEASE.
- [ ] Pages 반영, v0.22 설치 기기 자동 업데이트.

---

# v0.22 배포·검증 체크리스트 (2026-12-12)

- [x] 신규 레이아웃 7크기·클릭음 검사, 전체 회귀·VERIFY_RELEASE.
- [ ] GitHub Pages 반영, v0.21 설치 기기에서 자동 업데이트로 v0.22 적용 확인.

---

# v0.21 배포·검증 체크리스트 (2026-12-12)

- [x] 신규 3종(Groove 노드, 시각 동기, 튜너 93음) 통과, 전체 회귀·VERIFY_RELEASE.
- [ ] GitHub Pages 반영, v0.20 설치 기기에서 자동 업데이트 동작 확인.


---

# v0.20 배포·검증 체크리스트 (2026-12-08)

- [x] 실제 SW 자동 업데이트 3상황 통과, 연습 UI 6/6, 전체 회귀·VERIFY_RELEASE.
- [ ] GitHub Pages 반영 확인. [ ] 다음 배포(v0.21) 때 실기기에서 자동 적용 확인.


---

# v0.19 배포·검증 체크리스트 (2026-12-08)

- [x] VOLUME 카드 Chromium 검사 9/9(4개 폭, iPhone UA 포함), 전체 회귀·VERIFY_RELEASE 통과.
- [ ] GitHub Pages 반영 확인, 실기기 확인.


---

# v0.18 배포·검증 체크리스트 (2026-12-08)

- [x] 첫 클릭 문제 실제 오디오 녹음으로 재현(v0.17.11 FAIL) → 수정 후 PASS.
- [x] 파형 메모리·SW 캐시 정리 브라우저 실검증(v0.17.11 FAIL → v0.18 PASS).
- [x] Node 12+19+13+7+8, Chromium 1,027/1,027, 오디오·볼륨·저장 복원·배치 검사, VERIFY_RELEASE.
- [ ] GitHub Pages 반영 및 새 Service Worker 적용 확인.
- [ ] 실기기 iOS/Android 확인.


---

# v0.17.11 배포·검증 체크리스트 (2026-12-08)

- [x] 저장소 ↔ 인수인계 ZIP v0.17.10 전수 비교(ZIP 파일 누락·차이 0).
- [x] AI 잔재·v0.12.4 사본 삭제, 옛 QA 스크립트 정리(중복 삭제/보관 이동).
- [x] 버전 0.17.11 정렬(app.js·sw.js·index.html·quality.js), 지문 재생성.
- [x] Chromium 1,027/1,027, Node 54/54(7+19+13+7+8), 오디오·볼륨·저장 복원 브라우저 검사, VERIFY_RELEASE.
- [ ] GitHub Pages 반영 및 새 Service Worker 적용 확인.
- [ ] 실기기 Safari/iOS·Android 확인(기존 과제).


---

# v0.17.10 배포·검증 체크리스트 (2026-12-02)

- [x] 더보기 및 하위 메뉴 모두 닫기/복귀 경로 확인 (클릭 사운드·프리셋·뮤직 지식·매뉴얼·연습 관리).
- [x] App Settings `✕ 닫기` 표시, 검색 및 Stage Mode 기존 X 동작 유지.
- [x] 태블릿·PC 화면·디자인 및 연습·조작 설정의 0px 텍스트 컬럼 버그 수정.
- [x] 앱 설정 전체 5개 카테고리, 280·320·360·390·430·600·768·834·1024·1366·1920px 점검.
- [x] Community 아티스트·공방 표기 순서, Instagram 링크 불변.
- [x] Chromium 1,027/1,027, Node 53/53, JS/CSS/HTML, PWA 버전, WAV 18개, ZIP 무결성 검사.
- [ ] **실기기** Safari/iOS와 Android 화면·앱 설정·닫기 터치 확인.
- [ ] 실제 GitHub Pages 배포 및 신규 Service Worker 적용 확인.
- [ ] YouTube/Supabase/오디오 실기기/외부 서비스의 별도 검증 항목 보존.


---

# v0.17.9 배포·검증 체크리스트 (2026-12-02)

- [x] Community `Anthonic` 표시 및 Instagram `@anthonic0123` 계정 유지.
- [x] Pretendard Variable 1.3.9/OFL-1.1 공식 배포 경로와 고지 문서 확인. 폰트 바이너리 ZIP 미포함.
- [x] 가독성 관련 작은 라벨·안내문 1~2px 선택 확대. 320/390/430/768/1024/1366/1920px에서 스크롤·중복·텍스트 클리핑 검사.
- [x] Chromium 425/425, Node 25/25, 핵심 오디오/버튼 15/15 검사.
- [x] HTML/JS/CSS/버전/캐시/핵심 파일 해시와 ZIP 무결성 검사.
- [ ] GitHub Pages 배포 후 실제 Pretendard 온라인 로딩 및 폴백 확인.
- [ ] iPhone/iPad/Android 실기기에서 글자 크기, 메뉴/버튼, 메트로놈 재생, Instagram 링크 열기 확인.
- [ ] 기존 기본 WAV 18개 및 앱 아트워크 저작권 증빙 확보.

---

# v0.17.8 배포 및 검증 체크리스트 (2026-12-02)

- [x] 더보기 상단 `BEATRONOME COMMUNITY` / 제목 `Community` 표시.
- [x] `DEVELOPER · anthonic`, `FEATURED ARTIST · 이한범 (Han Jazz Bass)`, `BASS WORKSHOP · Neuf Bass (네프베이스)` 표기.
- [x] 세 Instagram URL과 카드/아이콘/키보드 클릭·보안 속성 유지.
- [x] 모바일 짧은 TAP이 ±1만 처리되고, 직후 키보드 Enter도 ±1 처리.
- [x] 320·390·430·768·1024·1366·1920px Chromium 실제 앱 스크립트 로딩·기본 터치/레이아웃 테스트.
- [x] Node 회귀 / Chromium 오디오 스모크 / 로컬 저장 복원 / 자산·캐시·압축파일 무결성 검사.
- [ ] 실제 iOS Safari/Android 단말의 소리·롱프레스·외부 Instagram 전환 실기기 확인.
- [ ] 실사용 GitHub Pages에 v0.17.8 업로드 및 PWA 업데이트 검증.
- [ ] 과거 제거 기능 `stem-separation.js`, `stem-worker.js`, `fix-v0173.css`, `AI_BACKEND/` GitHub 잔존 여부 확인.


# v0.17.6 배포 체크리스트

- [x] ROTATE 제거 후 큰 − / START / + 가로 배치, 중복 BPM 조절 줄 제거
- [x] 짧게 ±1 / 길게 ±10 연속, 키보드·BPM 잠금·포인터 취소 확인
- [x] 분할·박자 즉시 변경의 beat0 인위적 재시작 제거 / 첫 클릭 정상화
- [x] BPM 변경 시 중복 박 예약 원인 개선 및 Node 신규 7/7 검사
- [x] Chromium WebAudio 재생 중 BPM 16회 연속 변경 타임스탬프 점검
- [x] AI STEM MIXER HTML/JS/Worker/Backend 제거
- [x] 기존 MY FILE 음악 볼륨과 핵심 재생 UI 보존
- [x] PWA 새 버전/캐시 등록 반영, AI 파일 캐시 제거
- [x] JS·CSS·HTML·기본 WAV·파일 SHA256 검사
- [x] Node 및 Chromium UI·오디오 자동 QA
- [ ] GitHub 저장소에서 `stem-separation.js`, `stem-worker.js`, `fix-v0173.css`, `AI_BACKEND/` **수동 삭제**
- [ ] GitHub Pages 배포 후 v0.17.6 표시 확인
- [ ] iPhone/iPad에서 재생 중 BPM ±1 및 롱프레스 ±10, 분할 변경 첫 클릭 음색·볼륨 동일성 확인
- [ ] iPhone/iPad에서 앱 종료/재시작 후 메트로놈/음악/볼륨 동작 확인
- [ ] 실제 YouTube 영상과 메트로놈 함께 재생/클릭만 끄기 확인
- [ ] 실 Supabase 2기기 동기화 테스트

※ 실기기/외부 서비스 확인 전에는 완전한 무결함 출시로 보고하지 않습니다.

## v0.17.7 필수 확인 (2026-12-02)
- [x] More 카드 3개 링크/대상/보안 속성/접근성 마크업 확인
- [x] More 320/390/768/1366px 인라인 DOM 렌더 확인 (실제 앱 브라우저 탐색은 환경에서 차단)
- [x] 오픈소스 고지 연결 / PWA 자산 / 버전 0.17.7 / 체크섬 확인
- [ ] 실제 iPhone/Android 인스타그램 프로필 링크 열기 점검
- [ ] 이미지·클릭 WAV 18개 저작권·상업적 사용 권한 증빙 확보
- [ ] 홍보 대상 프로필 및 문구 사전 승인 확인
