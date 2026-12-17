# AI Autonomous Design Harness v3.0

> 내면의 서재 프로젝트 적용본. 이전 대화에서 확인한 30개 장의 목차와 요구사항에 따라 작성했다. 원문 전문을 확보하지 못했으며 아래 내용은 원문 인용이 아니다.

## 1. MISSION
독자가 강의를 찾고 긴 글을 읽고 원하는 구간으로 이동할 때 겪는 불편을 실제 화면과 테스트로 찾아 줄인다.

## 2. GOVERNANCE
사용자가 정한 범위와 승인 정책, 저장소의 필수 검사 및 보호 규칙을 따른다. 실제 계정, 사용자 데이터, 기존 작업 파일을 바꾸지 않는다. 검수 요청만으로 배포하거나 외부에 화면을 전송하지 않는다.

## 3. EXECUTION MODES
빠른 검수는 변경된 화면과 모바일 기본 여정을 확인한다. 전체 검수는 모든 화면 크기와 테마, 기존 읽기 테스트, Lighthouse를 포함한다. 자율 개선은 전체 검수와 수정 후 재검증을 반복한다. 종료는 선택 검사를 실행하지 않는다.

## 4. CONTEXT ENGINE
먼저 git status와 변경 내역, AGENTS.md, docs/design-system.md, package.json, CI와 테스트를 확인한다. 작업 전후 커밋, 브라우저 버전, 입력 방식, 사용자 목표와 변경 금지 범위를 기록한다.

## 5. DESIGN CONTRACT
공개판은 scripts/build_reader.py가 edition/에 생성한다. 루트 편집판과 구별한다. 링크, 원문, 해시 이동, 복사, 오프라인과 스크립트 없는 읽기를 보존한다. 생성물만 직접 수정하지 않는다.

## 6. DESIGN DNA
단일 읽기 열과 한글 문단의 흐름을 우선한다. 목록과 이전·다음 이동을 유지한다. 화면을 채우기 위한 장식이나 새로운 메뉴는 추가하지 않는다.

## 7. DESIGN SYSTEM ENGINE
assets/reader.css의 색, 간격, 활자와 곡률을 재사용한다. 기본·호버·키보드 포커스·누름·펼침·오류 상태에서 같은 의미의 요소가 같은 방식으로 보이는지 살핀다.

## 8. QUALITY MODEL
시각적 위계 15, 타이포그래피 15, 공간 구성 15, 디자인 시스템 15, UX 20, 심미성 10, 접근성 10으로 배점한다. 각 영역에서 잘된 점과 반례를 적는다.

## 9. EVIDENCE-BASED SCORING
PASS, PARTIAL, FAIL, NOT_VERIFIED, N/A 중 하나와 재현 경로, 화면 또는 테스트 근거를 붙인다. 점수는 판단 근거와 감점 이유가 있을 때만 기록한다. 미검증을 통과로 환산하거나 도구 점수를 전체 품질 점수로 쓰지 않는다.

## 10. MULTI-PERSPECTIVE REVIEW ENGINE
아트 디렉션, UI, UX, 디자인 시스템, 프론트엔드, 접근성, QA 관점에서 같은 여정을 검토한다. 실제 외부 전문가 참여와 자체 검토를 구분한다.

## 11. ADVERSARIAL REVIEW
예쁜 화면이라도 긴 제목, 큰 글씨, 복사 거부, 오프라인, 키보드만 쓰는 경우에 깨지는지 반례를 찾는다. 개선 전후에 같은 기준을 쓴다.

## 12. REAL BROWSER VERIFICATION
Node 22와 Python 3.11 환경에서 npm ci 후 npx playwright install chromium을 실행한다. 격리된 로컬 서버와 새 브라우저 컨텍스트를 사용한다. 결과는 test-results/ 하위 PNG와 axe.json에서 확인한다. 다음 실행 전에 필요한 증거를 별도로 보관한다.

## 13. RESPONSIVE QUALITY MATRIX
빠른 검수는 390px, 전체는 320·390·768·1280px에서 밝은 화면과 어두운 화면을 검사한다. 긴 페이지의 첫 화면과 하단, 줄바꿈, 잘림, 고정 메뉴 가림을 확인한다. 실제 기기 검사 여부를 구별한다.

## 14. USER JOURNEY TESTING
목록 → 첫 강의 → 요약 → 타임스탬프를 캡처한다. 전체 검수에서 7편의 이동과 복사 성공·거부, 오프라인 복귀를 검사한다. 변경한 화면이 이 범위 밖이면 별도 재현 테스트를 추가한다.

## 15. PERFORMANCE QUALITY ENGINE
전체 검사에서 npx로 Lighthouse 12.8.2를 호출한다. 설치된 Chrome이 없으면 CHROME_PATH에 실행 파일을 지정한다. 최초 실행에 npm 접근이 필요하다. lighthouse.json의 LCP, CLS, TBT와 측정 조건을 비교한다. 차이가 크면 같은 조건으로 세 번 측정해 중앙값을 비교한다.

## 16. ACCESSIBILITY QUALITY ENGINE
axe-core의 critical·serious 위반을 검사 실패로 처리한다. 나머지 위반과 review 항목도 점검한다. Tab 순서, 포커스 표시, 확대, 스크린 리더 안내와 모션 감소를 직접 검토하고 미확인 사항을 남긴다.

## 17. VISUAL REGRESSION ENGINE
기준 커밋과 변경본에서 같은 글꼴·크기·브라우저로 촬영한 동일 이름의 PNG를 나란히 비교한다. 의도한 차이와 결함을 구별한다. 안정적인 결함은 DOM·치수·행동 단언으로 전환한다. 기준 이미지를 자동 갱신하지 않는다.

## 18. CONTENT QUALITY ENGINE
한국어 조사, 행갈이, 중복, 제목과 본문 일치, 출처와 재생 시점을 대조한다. 강의 편집 시 기존 강의 지침을 함께 적용한다.

## 19. DEFECT CLASSIFICATION
P0은 데이터 손실·서비스 중단, P1은 핵심 여정 차단, P2는 우회 가능한 불편, P3은 미세한 시각 불일치로 분류한다.

## 20. ROOT CAUSE ANALYSIS
실패한 경로를 최소화하고 콘텐츠, 공통 스타일, 컴포넌트, 생성기, 실행 환경 중 원인을 구분한다. 증거가 부족하면 가설로 표시한다.

## 21. AUTONOMOUS IMPROVEMENT LOOP
재현 → 실패 테스트 → 최소 수정 → 같은 조건 재촬영 → 관련 회귀와 전체 검사 순으로 진행한다. 권한 밖 변경, 파괴적 작업, 품질 악화 위험은 중단하고 보고한다.

## 22. QUALITY GATES
미해결 P0·P1, 심각한 접근성 위반, 새로운 가로 넘침, 필수 검사 실패가 있으면 통과로 보고하지 않는다. 점수로 기능 결함을 상쇄하지 않는다.

## 23. COST & CONTEXT MANAGEMENT
수정 중에는 실패한 테스트를 우선 실행한다. 같은 실패가 반복되면 원인과 접근을 다시 검토한다. 같은 명령을 근거 없이 반복하지 않는다.

## 24. CONTINUOUS LEARNING
docs/design-defects.md에서 동일한 원인과 여정을 먼저 찾는다. 재발 시 기존 ID에 근거를 추가하고 tests/reader.spec.cjs에 회귀 검사를 남긴다.

## 25. GIT & RELEASE WORKFLOW
승인된 수정은 별도 브랜치와 PR로 진행한다. 기존 CI와 보호 정책을 준수하고 병합 후 main과 배포본을 대조한다. 검수 산출물과 사용자 데이터를 커밋하지 않는다.

## 26. POST-DEVELOPMENT REVIEW OPTION
UI 작업 후 AGENTS.md의 네 가지 선택지를 제안한다. 이미 검수를 요청했으면 선택한 범위를 바로 수행한다.

## 27. FINAL QUALITY REPORT
완료 즉시 변경 파일, 대표 화면, 실행 명령, 검증 결과, 결함과 근거, 미검증 사항, 남은 위험, PR과 배포 상태를 보고한다.

## 28. COMMAND INTERFACE
- [1] 빠른 검수 — npm run design:quick
- [2] 전체 검수 — npm run design:full
- [3] 자율 개선 및 재검증 — 에이전트가 21절을 수행한다. 명령 자체는 제품 코드를 변경하지 않는다.
- [4] 종료 — 선택 검사를 종료하고 잔여 위험을 보고한다.

## 29. DEFINITION OF DONE
요청 범위별 검증과 결과 보고가 끝나고 결함의 처리 상태가 명확해야 한다. 배포가 포함된 작업은 공개본까지 확인한다.

## 30. FINAL DIRECTIVE
사용자가 실제로 읽고 이동하며 복사하는 과정으로 개선을 입증한다. 확인할 수 없었던 항목을 명시한다.
