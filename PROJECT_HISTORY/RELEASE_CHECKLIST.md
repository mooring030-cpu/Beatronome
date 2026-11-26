# v0.17.5 배포 체크리스트

- [x] BPM 변경 시 중복 박 예약 원인 개선 및 Node 신규 7/7 검사
- [x] Chromium WebAudio 재생 중 BPM 16회 연속 변경 타임스탬프 점검
- [x] AI STEM MIXER HTML/JS/Worker/Backend 제거
- [x] 기존 MY FILE 음악 볼륨과 핵심 재생 UI 보존
- [x] PWA 새 버전/캐시 등록 반영, AI 파일 캐시 제거
- [x] JS·CSS·HTML·기본 WAV·파일 SHA256 검사
- [x] Node 및 Chromium UI·오디오 자동 QA
- [ ] GitHub 저장소에서 `stem-separation.js`, `stem-worker.js`, `fix-v0173.css`, `AI_BACKEND/` **수동 삭제**
- [ ] GitHub Pages 배포 후 v0.17.5 표시 확인
- [ ] iPhone/iPad에서 재생 중 BPM +/- 연속 조작 시 음량 급증 없음 청음
- [ ] iPhone/iPad에서 앱 종료/재시작 후 메트로놈/음악/볼륨 동작 확인
- [ ] 실제 YouTube 영상과 메트로놈 함께 재생/클릭만 끄기 확인
- [ ] 실 Supabase 2기기 동기화 테스트

※ 실기기/외부 서비스 확인 전에는 완전한 무결함 출시로 보고하지 않습니다.
