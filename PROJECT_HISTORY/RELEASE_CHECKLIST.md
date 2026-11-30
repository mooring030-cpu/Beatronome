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
