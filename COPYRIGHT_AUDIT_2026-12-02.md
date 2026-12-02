# Beatronome v0.17.7 — 저작권·라이선스·플랫폼 정책 1차 점검

- 점검일: **2026-12-02**
- 점검 방식: ZIP에 포함된 실제 코드, HTML, CSS, WAV 18개, PNG 아이콘·아트워크, 고지 파일 및 공식 플랫폼 정책 확인.
- 범위 제한: **정적 소스 검사**입니다. 제작 증빙/권리 계약서·원음 출처·원본 이미지 생성 과정·배포 서버·로그인 계정·향후 유료화 운영방식은 확인하지 못했습니다. 법률 자문이나 적법성의 확정 판정이 아닙니다.

## 요약 판정

**코드에서 명백한 무단 음원 다운로드/YouTube 광고 우회/스크래핑 기능은 발견하지 못했습니다. 그렇다고 저작권 문제가 전혀 없다고 결론지을 수는 없습니다.**

| 점검 대상 | 결과 | 이유/조치 |
| --- | --- | --- |
| More 탭의 개발자·이한범·네프베이스 링크 | **낮음(조건부)** | 본인이 제공한 공개 Instagram HTTPS 프로필만 단순 링크합니다. 프로필 사진과 SNS 브랜드 로고를 복제하지 않았으며, 자체 SVG 아이콘을 사용했습니다. 다만 프로필·명칭을 홍보에 쓰는 데 대한 당사자의 동의, 특히 **'최고의'** 표현에 대한 확인을 권합니다. |
| YouTube 삽입 영상 | **정적 소스상 낮음/정책 지속 점검** | `backing.js`에서 공식 YouTube IFrame Player API 사용. 프로그램에서 동영상 파일을 별도로 다운로드·저장하거나 광고를 강제로 제거하는 코드는 발견하지 못했습니다. YouTube는 제3자 동영상의 권리를 앱에 양도하지 않으며, 광고 차단 및 재생 UI 방해는 개발자 정책 위반 소지가 있습니다. 임베드 플레이어의 표준 UI가 사용자에게 계속 보이는지도 실기기 확인 필요. |
| 로컬 MY FILE 음악 | **구조상 비교적 낮음** | 사용자 기기에서 직접 선택해 재생·속도/키 조절하는 구조. 앱이 상용 음원을 번들로 제공하거나 공개 재배포하는 경로는 확인되지 않았습니다. 단, 각 이용자가 소유 또는 이용 권한을 가진 파일을 사용해야 합니다. |
| 기본 클릭 WAV 18개 (`audio/basic/*.wav`) | **출처 미확인 — 확인 필요** | 6개 뱅크 × 강/약/일반 = 18개 파일이 앱에 포함됩니다. 제작자·합성 방식·사용허락 증빙은 ZIP에서 찾지 못했습니다. 직접 합성한 소리라면 생성 과정, 외부 샘플이었다면 원저작자 및 재배포 라이선스를 기록·보관해야 합니다. **이 점을 확인하기 전에는 모든 음원이 저작권상 안전하다고 판단하지 마세요.** |
| 피치 시프터 소스 | **고지 보존됨** | `pitch-shifter.js`에 Chris Wilson/Google의 Jungle 예제 파생물임을 표기, `THIRD_PARTY_NOTICES.txt`에 BSD 3-Clause 요지 및 저작권·면책조항이 포함되어 있습니다. 해당 고지는 삭제하지 말아야 합니다. |
| 앱 아트워크/아이콘 | **출처 미확인 — 확인 필요** | `app-artwork.png`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `favicon.png`의 원제작·사용허락 증빙은 ZIP에 없습니다. AI 생성/자체 디자인인 경우에도 원본 파일/제작기록 보관을 권합니다. |
| 음악이론·뮤지션 레퍼런스 | **표현 출처 확인 권장** | 음계·코드 등 음악이론 원리는 일반적 사실이지만, 특정 서적이나 사이트의 독창적인 설명문·표·편집·이미지를 복제하면 별도 이슈가 될 수 있습니다. 소스만으로 창작 경로까지 검증할 수 없습니다. |
| Instagram·YouTube 상표 | **이번 패치의 위험 축소** | 이번 홍보 카드는 비상표적 중립 SVG 사용. Meta의 공식 상표·로고를 앱 자체 브랜딩에 혼용하지 않습니다. 기존 YouTube 플레이어는 공식 정책 준수 유지 필요. |

## 우선 진행 권고

1. **즉시:** 기본 WAV 18개와 아트워크·앱 아이콘 5개에 대해 `제작자 / 제작일 / 생성 방식 / 소스 / 배포 허락 또는 라이선스`를 1페이지로 기록.
2. **게시 전:** 이한범 및 네프베이스 관계자에게 '최고의 베이시스트', '최고의 베이스 공방'이라는 홍보 문구와 프로필 연결에 대한 사전 확인. 해당 설명은 앱 제작자의 추천 표현이며 객관적 수상·순위 주장이 아님을 유의.
3. **유지:** `THIRD_PARTY_NOTICES.txt`의 BSD 고지 유지. 이번 버전은 더보기에서 사용자가 직접 확인할 수 있도록 링크를 제공함.
4. **운영:** YouTube 광고 제거, 공식 플레이어 제어 숨기기, 영상·음원의 분리/추출/캐싱은 도입하지 않기. 서비스 운영·후원·광고/스폰서십의 표시 위치가 변경될 경우 YouTube 정책 재점검.
5. **확장 시:** 회원가입/Cloud Sync의 개인정보 수집·보관 정책, 유료화 및 제3자 상표 사용은 저작권과 별도 항목으로 전문 검토.

## 참고한 공식 출처

- [YouTube IFrame Player API](https://developers.google.com/youtube/iframe_api_reference)
- [YouTube API Services Developer Policies](https://developers.google.com/youtube/terms/developer-policies)
- [YouTube Developer Policies Guide](https://developers.google.com/youtube/terms/developer-policies-guide)
- [YouTube Branding Guidelines](https://developers.google.com/youtube/terms/branding-guidelines)
- [Meta Developers — Logos and Trademarks](https://developers.facebook.com/docs/app-review/resources/logos/)
- [문화체육관광부 / 한국저작권위원회 — 저작권법상 부여된 권리](https://www.mcst.go.kr/site/s_policy/copyright/netizen/netizen04.jsp)
- [미국 저작권청 — Musicians and Copyright](https://www.copyright.gov/engage/musicians/)

> **중요:** 본 문서는 실제 소스와 공개 정책을 기반으로 한 기술·권리 위험 점검이며, 외부 음원/이미지의 진정한 권리자와 저작권 침해 여부를 확정한 법률 검토가 아닙니다.
