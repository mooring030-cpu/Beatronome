# Beatronome v0.17.9 — 폰트 저작권 및 UI 타이포그래피 점검

- 기준일: 2026-12-02
- 범위: v0.17.8의 실제 `index.html`, 런타임 `beatronome.bundle.css`와 원본 CSS 및 0.17.9 수정사항
- 성격: 기술 및 공개 라이선스에 대한 점검. 법률 의견서나 모든 저작물의 적법성 확정은 아님.

## 기존 앱 글꼴 사용 확인

- 기본 CSS에서 `Inter`(폰트 파일 미제공), 운영체제 `-apple-system`, `Segoe UI`, `Georgia`, 화면 테마에서 `DM Serif Display`(폰트 파일 미제공) 등이 패밀리명으로 지정돼 있었습니다.
- v0.17.8 배포 ZIP에는 `woff`, `woff2`, `ttf`, `otf` 등의 폰트 바이너리가 없으며, Google Fonts/CDN 폰트를 별도로 다운로드하는 연결도 없었습니다. 즉, 실제 대부분의 환경에서는 OS 제공 기본 글꼴로 폴백되는 구조였습니다.
- CSS에서 OS에 설치된 글꼴의 이름을 참조하는 것 자체는 글꼴 바이너리의 재배포와 다릅니다. 다만 설치 경위, 브랜드용 그래픽·WAV 음원 등 **폰트 이외** 권리까지 검증된 것은 아닙니다.

## v0.17.9 변경

- 사용자 화면 이름 `anthonic` → **`Anthonic`**으로 변경. Instagram 계정명과 URL `@anthonic0123`은 그대로 유지.
- 앱의 기본 본문·메뉴·입력·버튼·화면 제목 등에서 **Pretendard Variable 1.3.9**를 우선 사용하는 통일된 폰트 스택으로 변경.
- 공식 배포 경로의 동적 서브셋 웹폰트 CSS를 참조하도록 구성. 폰트 파일은 배포 ZIP에 넣지 않았습니다. 네트워크가 없거나 CDN이 차단된 경우 시스템 글꼴로 자연스럽게 대체됩니다.
- 표준 Pretendard와 시스템 폴백이 없는 것을 막는 것이 아니라, **사용 가능한 경우 Pretendard를 우선** 표시하는 방식입니다.
- 9~11px이던 부가설명·역할명·훈련 라벨 등은 주로 **11~13px**로 소폭 확대. 큰 BPM 숫자·기존 조작 배치·오디오와 사용자 저장 구조는 유지.

## 상업 사용 라이선스 검증

- 폰트: Pretendard Variable (Kil Hyung-jin, 기여자)
- 라이선스: **SIL Open Font License 1.1 (OFL-1.1)** — 상업적 사용, 웹사이트 및 앱 임베딩 가능. 단, 글꼴 자체의 단독 판매는 금지되며 수정·재배포 시 명칭 및 고지 의무가 적용됩니다.
- 공식 소스: https://github.com/orioncactus/pretendard
- 라이선스 원문: https://github.com/orioncactus/pretendard/blob/main/LICENSE
- 사용 CDN CSS(버전 고정): https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css
- `THIRD_PARTY_NOTICES.txt`에 저작권, 라이선스, 출처 고지를 추가하였습니다.
- **주의:** 상업 사용이 허용된다고 저작권 자체가 사라지는 것은 아닙니다. 폰트 제작자에게 저작권이 있으며 OFL 조건을 따라야 합니다.

## 검증 범위의 한계

- 실제 iPhone·iPad 및 PC에서 CDN 웹폰트 파일이 정상적으로 다운로드되는지는 이번 테스트 환경에서 확인하지 못했습니다. Chromium DOM/레이아웃 QA는 **오프라인 시스템 폴백**으로 검증했습니다.
- 따라서 실제 온라인에서는 한글 글립·자간이 시스템 폴백과 다를 수 있어 배포 후 한 번 확인이 필요합니다.
- 앱 기본 클릭 WAV 18개, 앱 로고·아트워크 원본 권리 증빙 미확인은 기존 `COPYRIGHT_AUDIT_2026-12-02.md`와 동일하게 남습니다.
