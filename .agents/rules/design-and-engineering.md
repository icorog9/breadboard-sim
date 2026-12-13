# Workspace Design & Engineering Rules — Modern Breadboard & Analog Lab Simulator

## 1. Zero-Fake Policy (허위 동작 절대 금지)
- 시뮬레이션 엔진(`ngspice-wasm`) 결과와 연결되지 않은 가짜 전압·전류·파형·주파수·소비전력 수치를 절대 하드코딩하거나 랜덤 생성하지 않는다.
- 미구현된 기능(시뮬레이션 실행 결과, 계측기 측정값, 미연동 부품 동작 등)은 UI에서 반드시 `Not Implemented` 또는 `Preview` 배지로 명확히 표시한다.
- 모든 소자 모델 파라미터(`2N3904`, `2N3906`, `2N3053`, `2N5458`, `LM741C` 등)는 실제 데이터시트 기반의 검증된 SPICE 카드만 사용한다.

## 2. Design System & Visual Tokens (Light Mode 기본)
- **철학**: Clean Minimalism, Modern Fintech-inspired UI (Toss), Canvas-first Workspace (Figma), Intuitive Breadboard UX (Tinkercad), Precision Component Interaction (Wokwi).
- **컬러 팔레트**:
  - `--bg-main`: `#FFFFFF`
  - `--bg-secondary`: `#F5F6F8`
  - `--color-primary`: `#3182F6` (Run 버튼, 활성 선택 상태, 동일 Net 하이라이트)
  - `--text-primary`: `#191F28`
  - `--text-secondary`: `#8B95A1`
  - `--border-subtle`: `#E5E8EB` (1px 얇은 경계선으로 패널 구분)
  - `--color-success`: `#00B894` (정상 연결, 활성 상태)
  - `--color-warning`: `#F5A623` (정격 전력 초과, 클리핑 경고)
  - `--color-error`: `#E5484D` (단락, 오픈 회로, 역극성, 전원 미연결)
  - **오실로스코프 화면 예외**: 파형 그리드 영역 내부에 한해 `#11161F` 다크 스크린 + CH1 `#FFD43B` + CH2 `#20C997` 허용.
- **타이포그래피 & 오프라인 폴백**:
  - 기본 폰트 스택: `'Pretendard Variable', 'Pretendard', 'Inter', -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', system-ui, sans-serif`
  - 계측기 수치·좌표·파라미터 입력에는 반드시 `font-variant-numeric: tabular-nums` 적용.
  - 오프라인 Android APK 및 네트워크 단절 환경에서도 시스템 폰트 폴백으로 레이아웃이 무너지지 않아야 한다.
- **형태 & 아이콘**:
  - Border Radius: 버튼 및 패널 `8px ~ 12px` (`--radius-md: 8px`, `--radius-lg: 12px`)
  - 아이콘: `lucide-react` Outline 스타일 일관 적용
  - Safe Area: 모든 최상위 레이아웃에 `env(safe-area-inset-top/right/bottom/left)` 반영.
- **금지 요소**:
  - 지나치게 어두운 전체 UI 배경, 과도한 Glassmorphism/Gradient, 불필요한 카드 중첩, 게임 같은 장식, 실제 830/400홀 브레드보드와 다른 임의의 홀 배치, 과도한 모달 팝업.

## 3. Architecture & Offline/3D Extensibility Principles
- **렌더링-데이터 분리 (3D 뷰어 확장성)**:
  - `useCircuitStore`의 보드·부품 좌표, 회전(`rotation`), 핀 매핑, 와이어 경로(`waypoints`), 프로브 연결 스키마는 순수 데이터(JSON 직렬화 가능)로 유지하며 SVG/Canvas/DOM 등 2D 렌더링 세부사항과 완전히 분리한다.
- **오프라인 로컬 자산 원칙 (Android APK / PWA 대비)**:
  - Phase 3의 `eecircuit-engine`(ngspice WASM) Worker/WASM 자산은 CDN에 의존하지 않고 Vite 프로덕션 빌드(`dist/`) 내 로컬 번들 자산으로 정상 로드되어야 한다.
  - 외부 CDN 폰트 로드 실패 시에도 시스템 폰트 폴백만으로 완벽한 가독성과 레이아웃을 유지한다.

## 4. 5-Viewport Responsive Verification (매 Phase 필수)
각 Phase 완료 시 반드시 Browser Subagent로 아래 5개 뷰포트에서 레이아웃 깨짐(가로 오버플로우, 겹침, 터치 영역 손실)과 콘솔 에러 0건을 직접 검증한다:
1. **Desktop**: `1440 × 900`
2. **Tablet Landscape**: `1180 × 820`
3. **Tablet Portrait**: `820 × 1180`
4. **Mobile Landscape**: `844 × 390`
5. **Mobile Portrait**: `390 × 844`
