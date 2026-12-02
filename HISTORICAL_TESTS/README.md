# Historical QA harnesses

- v0.17.9 브라우저/Node 시험 코드 `QA_V0179_BROWSER.py`, `QA_V0179_TESTS.js`, `QA_V0179_REGRESSION.js`는 이번 버전에서 과거 기록으로 이전했습니다.
- **현재 v0.17.10** 실행 소스 검증: 루트 `QA_V01710_BROWSER.py`, `QA_V01710_TESTS.js`, `QA_V01710_REGRESSION.js`, `QA_V01710_MENU_TESTS.js`, `VERIFY_RELEASE.py`.
- 이전 버전의 버전 문자열 단언은 최신 빌드 QA 합격 근거로 사용하지 않습니다.

---

# Historical QA harnesses

Version-specific QA files live here because their string-matching version assertions are valid only for the older source they were written for. `QA_V0178_BROWSER.py`, `QA_V0178_TESTS.js`, `QA_V0178_REGRESSION.js` have been archived here as of v0.17.9. Use the root `QA_V0179_*` scripts for the current build. Previous 0.17.x tests and reports remain historical evidence; do not run old version assertions as current release tests.
# 이전 버전 테스트 기록

이 폴더의 테스트는 과거 버전에서 생성된 자료이며 현행 앱의 합격 판정에 사용하지 않습니다.

- v0.17.7: `QA_V0177_TESTS.js`, `QA_V0177_REGRESSION.js`, `QA_V0177_BROWSER.py` 보존. 구버전 문자열과 디렉터리 구성을 전제로 하므로 루트에서 실행하지 않습니다.
- v0.17.6 이하: 각 버전 당시의 동작 증거로만 보관합니다.

**v0.17.8 현행 QA:** 루트 `QA_V0178_TESTS.js`, `QA_V0178_REGRESSION.js`, `QA_V0178_BROWSER.py`, `QA_V0178_AUDIO_SMOKE.py`, `QA_V0178_PERSISTENCE.py`, `VERIFY_RELEASE.py`.
