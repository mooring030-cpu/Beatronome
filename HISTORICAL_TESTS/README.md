# Prior-version QA snapshots

These files assert frozen 0.16.x version numbers and file layouts. They are archived evidence, **not current QA**.
For v0.17.2 run `node QA_V0172_TESTS.js`, `node QA_V0172_REGRESSION.js`, `python QA_V0172_INTERACTION.py` and `python VERIFY_RELEASE.py` from the root.

- QA_V0171_TESTS.js 및 QA_V0172_*: 당시 버전 상수에 고정된 이전 버전 테스트 (현행 0.17.3에서는 실행하지 않음).

Note 2026-11-22: v0.17.1-v0.17.3 AI-specific test scripts are intentionally removed because the feature is retired in v0.17.4.

Note 2026-11-26: Current release QA is `QA_V0175_AUDIO_GUARD.js`, `QA_V0175_REGRESSION.js`, `QA_V0175_TESTS.js`, `QA_V0175_BROWSER_AUDIO.py`. Prior root `QA_V0174_*` scripts are frozen historical evidence and may assert v0.17.4.

Note 2026-11-30: v0.17.5 QA 스크립트 및 브라우저 테스트는 역사적 기록으로 이 폴더에 보존. 현재 릴리스는 `QA_V0176_*` 사용.
