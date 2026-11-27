# StellarHub 분석 데모

- 백엔드 없는 브라우저 화면 데모. 위성 영상 · 분석 결과는 규칙으로 생성한 가짜 데이터
- 설계 문서: 상위 폴더 `HANDOFF.md` / 데이터 규칙: `../mock-data.md` / 임시 기본값: `../defaults.md`
- 스택: Vite · React · TypeScript · MapLibre · Tailwind CSS v4 · shadcn/ui (Radix)

## 실행

```bash
npm install
npm run dev      # 개발 서버
npm run build    # 배포용 빌드 (dist/)
npm run check    # 자동 검사: 데이터 시나리오 · AOI 규칙 · 색 직접 사용 금지
npm run lint
```

개발 서버 콘솔의 `window.sh`(store 모듈)로 화면 상태 직접 지정:

```js
sh.applyAoi('gangnam')   // 데이터 선택 화면
sh.openWorkspace()       // 분석 화면
```

## 흐름

- 버튼 → `store.ts` 상태 변경 → 화면 전체 다시 그림. 영상 · 통계는 `data/`에서 필요할 때 생성
- 패널 간 직접 통신 없음. 모두 `store` 하나만 참조
- 화면 3개 (`store`의 `screen`): `main`(AOI 선택) → `data`(데이터 소스 선택) → `workspace`(분석)

## 폴더

```
src/
├─ main.tsx · App.tsx   시작점, 전체 조립, 단축키
├─ store.ts             상태와 상태를 바꾸는 함수 전부
├─ layout.ts            패널 위치·크기 계산 (여백 16, 간격 12, 좌 280, 우 320)
├─ data/                가짜 데이터
│  ├─ catalog.ts        손으로 적은 표: 소스 · 분석 종류 · 기본 AOI · 지명
│  ├─ mock.ts           영상 목록 · 래스터 · 통계 생성 (같은 입력이면 같은 결과)
│  ├─ util.ts           난수 · 날짜 · 면적 · 표기
│  └─ check.ts          시나리오 검사
├─ map/
│  ├─ MapView.tsx       지도와 그 위 오버레이 (AOI · 측정 · 비교 라벨 · 확대 버튼)
│  └─ render.ts         래스터 → 캔버스
├─ panels/              화면 위 카드 · 바
│  ├─ TopBar.tsx        로고 · 계정 · AOI 캡슐 · 검색
│  ├─ AoiBar.tsx        하단 지도 도구 바
│  ├─ DataPanels.tsx    좌측 열 (선택 소스 · 데이터 목록 · 필터) + 미리보기 바
│  ├─ RightColumn.tsx   우측 열 (상세 · 결과 · 분석/레이어/지도 설정) + 범례
│  ├─ Results.tsx       분석 결과 (통계 · 그래프 · 비교 표)
│  ├─ TimeBar.tsx       시간 띠 (이동 · 재생 · 기간 · 시점 비교)
│  ├─ Calendar.tsx      날짜 범위 선택
│  └─ Dialogs.tsx       삭제 확인 · 설정 · 단축키 목록
├─ ui.tsx               공용 부품: Btn · Card · Capsule · Menu · Toggle · Slider · Tip …
├─ components/ui/       shadcn 부품 (Button · Popover · Dialog · Tooltip · Switch · Slider · ToggleGroup)
├─ lib/utils.ts         cn() — 클래스 합치기
├─ tokens.css           디자인 값 전부
└─ styles.css           전역 기본값 + 클래스로 못 쓰는 스타일
```

## 스타일 규칙

- 색 · 글자 크기 · 둥글기 · 애니메이션 값: `src/tokens.css`에만. 값 변경 시 전체 반영
- 컴포넌트는 토큰 클래스만 사용 (`bg-muted`, `text-sub`, `border-border-strong`, `rounded-3xl` …). Tailwind 기본 팔레트(`red-500` 등) 꺼 둠
- TS/TSX에 `#hex` · `rgb()` 사용 시 `npm run check` 실패 (`check-tokens.ts`). 예외: `map/render.ts` 래스터 색 띠
- 패널 좌표 등 계산 값: `layout.ts`에서 숫자로 관리
- 새 shadcn 부품: `npx shadcn@latest add <이름>` 후 `tokens.css` 토큰으로 스타일 조정

## 어디를 고치나

| 바꾸고 싶은 것 | 파일 |
|---|---|
| 색 · 글자 · 둥글기 | `src/tokens.css` |
| 버튼 · 메뉴 모양 전체 | `src/components/ui/button.tsx`, `src/ui.tsx` |
| 패널 너비 · 간격 | `src/layout.ts` |
| 소스 · 분석 종류 · 기본 AOI | `src/data/catalog.ts` |
| 가짜 영상 생성 규칙 | `src/data/mock.ts` |
| 버튼을 눌렀을 때의 동작 | `src/store.ts` |
| 카드 내용 · 배치 | `src/panels/*.tsx` |
| 지도 위 그림 | `src/map/MapView.tsx` |
| 단축키 | `src/App.tsx` |
