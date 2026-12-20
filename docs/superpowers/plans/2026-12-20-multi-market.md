# 해외선물·코인 추가, Sonbal 연결, 연도별 저장, 상승·하락 막대 — 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 차트에 해외선물·코인 종목을 넣고, 시세를 Sonbal로 받아 연도별로 저장하며, 일일 NITI 막대를 상승·하락으로 나눈다.

**Architecture:** 종목 목록(symbols)이 종목마다 출처를 정하고, 출처 모듈이 한 해의 일봉(Bar[])을 돌려준다. 연도 캐시가 출처
호출을 감싸고, NITI 계산은 일봉만 받는 순수 함수다. 출처는 Sonbal 허브 `/mcp`의 도구를 부르며, Sonbal 토큰이 없으면
국내 선물만 지금처럼 data.go.kr을 직접 부른다.

**Tech Stack:** Next.js 14 (App Router), TypeScript, Recharts, date-fns, Vercel. 시험은 `node --test`(Node 26의 타입 제거).

**Spec:** `docs/superpowers/specs/2026-12-20-multi-market-design.md`

## Global Constraints

- 종목: 설계 문서 표 그대로. K200옵션 제외. MHI·FCA는 아래 "열린 문제" 참고.
- 일봉 하루 기준: Binance UTC 00:00, 업비트 KST 09:00, 나머지는 출처가 주는 거래일.
- 저장: 끝난 해는 다시 받지 않음, 올해는 3600초마다.
- 막대: 상승일(종가>시가) 0 위 빨강 `#ef4444`, 하락일 0 아래 파랑 `#3b82f6`, 크기 |종가−시가|÷ATR(20).
- MA·평균선: 방향 없는 강도(지금 계산 그대로).
- 환경 변수: `SONBAL_URL`(허브 `/mcp` 주소), `SONBAL_TOKEN`, 기존 `DATA_GO_KR_SERVICE_KEY`(토큰이 없을 때만 씀).
- 토큰과 키는 서버 코드에서만 읽는다. 응답·로그에 넣지 않는다.

## 열린 문제 (사용자 결정 필요, 계획은 진행)

- MHI: KIS 해외선물 일간이 HKEX는 오늘 하루만 준다(2026-12-20 확인). 대안 없으면 목록에서 뺀다.
- FCA: KIS가 "SGX 거래소 신청 계좌가 아닙니다"(EGW00553)로 거절. 계좌에 SGX 신청이 되면 KIS로, 아니면 뺀다.

## Review Focus

- 토큰 없음·허브 꺼짐: 저장된 해는 보이고, 못 받은 해는 차트 위에 "일부 기간을 받지 못함" 안내. 500으로 전체가 비면 안 된다.
- 출처가 빈 해를 줌(상장 전, 2020년 이전): 빈 배열로 처리, 오류 아님.
- 코인 하락일·상승일이 같은 값(종가=시가): 막대 0, 방향 0, 색 회색.
- KIS 월물 전환: 만기 다음 날 다음 월물로 넘어가고, 같은 날 두 월물 중 가까운 쪽만.
- 가격 문자열의 앞뒤 공백(KIS `"   8128"`): 숫자로 바꾸기 전에 trim.

---

### Task 1: 일봉 형식과 NITI 계산을 따로 떼기

**Files:**
- Create: `src/lib/bars.ts`, `src/lib/niti.ts`, `tests/niti.test.ts`
- Modify: `src/lib/krx.ts`(계산 부분을 niti.ts로 옮김), `package.json`(`"test": "node --test tests/"`)

**Interfaces:**
- Produces: `type Bar = { date: string /* yyyy-MM-dd */; open: number; high: number; low: number; close: number }`
- Produces: `computeNiti(bars: Bar[], atrPeriod: number, maPeriod: number): NitiPoint[]`
  `NitiPoint = { time: string; close: number; value: number | null; signed: number | null; ma: number | null }`
  (value = |C−O|/ATR, signed = (C−O)/ATR)
- Produces: `windowFrom(points: NitiPoint[], start: string): { points: NitiPoint[]; nitiMean: number | null }`

- [ ] 시험 작성: 하락일 signed < 0·value > 0, 종가=시가면 0, 첫 20일 value null, ma는 maPeriod개 모인 날부터, windowFrom이 start 이전을 자르고 평균을 보이는 기간으로.
- [ ] 실패 확인 → 구현(지금 krx.ts의 calculateNITI 계산 그대로 옮기고 signed 추가, 날짜 정렬·중복 제거 포함) → 통과 → 커밋.

### Task 2: 연도 캐시

**Files:** Create `src/lib/yearCache.ts`, `tests/yearCache.test.ts`

**Interfaces:**
- Produces: `loadRange(key: string, start: Date, end: Date, loadYear: (year: number) => Promise<Bar[]>, now?: Date): Promise<{ bars: Bar[]; failedYears: number[] }>`
  해마다 `unstable_cache(loadYear, [key, year], { revalidate: year < 올해 ? false : 3600 })`. 한 해가 실패하면 그 해만 failedYears에.
- [ ] 시험: 연도 나누기(2025-12-01~2026-02-01 → 2025, 2026), 실패한 해가 다른 해를 막지 않음, 범위 밖 날 자르기. (unstable_cache는 시험에서 주입 가능한 함수로 바꿔 끼움)
- [ ] 구현 → 통과 → 커밋.

### Task 3: Sonbal 클라이언트

**Files:** Create `src/lib/sonbal.ts`, `tests/sonbal.test.ts`

**Interfaces:**
- Produces: `callTool(name: string, args: Record<string, unknown>): Promise<unknown /* 봉투의 data */>`
  `SONBAL_URL`로 JSON-RPC `initialize` → `notifications/initialized` → `tools/call`. 헤더 `Authorization: Bearer`,
  `Accept: application/json, text/event-stream`, 받은 `Mcp-Session-Id`를 이어 씀. 응답이 SSE면 마지막 `data:`의 JSON.
  결과 `content[0].text`의 봉투가 `ok:false`면 `SonbalError(cause, error)`.
- Produces: `hasSonbal(): boolean`
- [ ] 시험: JSON 응답, SSE 응답, ok:false 봉투, HTTP 401(토큰 문제 안내), 토큰이 오류 메시지에 안 들어감(가짜 fetch).
- [ ] 구현 → 통과 → 커밋. 실제 허브 확인은 Task 7.

### Task 4: 출처 모듈

**Files:** Create `src/lib/sources/{datagokr,yahoo,binance,upbit,kis}.ts`, `tests/sources.test.ts`, `tests/fixtures/*.json`(실제 응답을 Sonbal로 받아 저장)

**Interfaces:**
- Produces: 각 모듈 `loadYear(symbol: SymbolSpec, year: number): Promise<Bar[]>`
- datagokr: 지금 krx.ts의 근월물 고르기 그대로. Sonbal 있으면 `datagokr_derivative_price`(start/end/like/rows 10000/all), 없으면 직접.
- yahoo: `yahoo_chart` {symbol, period1, period2, interval:"1d"}; timestamp + meta.gmtoffset으로 거래소 날짜.
- binance: `get` binance `/fapi/v1/klines` {symbol, interval:"1d", startTime, endTime, limit:1500}; 날짜는 openTime UTC.
- upbit: `upbit_candles`(일봉, KRW-BTC 등) 200개씩 `to`로 뒤로; 날짜는 candle_date_time_kst.
- kis: 월물 코드 `<상품><월 글자><yy>`(F G H J K M N Q U V X Z), 상품별 월물 주기(GXM·OMK 분기 H/M/U/Z, VN 매월).
  그 해와 만기가 걸친 월물마다 `get` kis daily-ccnl(tr_id HHDFC55020100, QRY_TP Q, QRY_CNT 120, INDEX_KEY로 이어 받기),
  날마다 거래가 있는 가장 가까운 월물. 가격은 trim 후 숫자.
- [ ] 시험: 저장한 실제 응답으로 각 모듈이 Bar[]를 맞게 만드는지(날짜, OHLC, 근월물 전환), 빈 응답이면 [].
- [ ] 구현 → 통과 → 커밋.

### Task 5: 종목 목록과 API

**Files:** Create `src/lib/symbols.ts`; Modify `src/app/api/krx/route.ts`, `src/lib/krx.ts`(getMarketDataAndNiti가 symbols·yearCache·niti를 씀)

**Interfaces:**
- Produces: `SYMBOLS: SymbolSpec[]`, `SymbolSpec = { id: string; label: string; group: "국내 선물" | "해외 선물" | "코인"; source: "datagokr" | "yahoo" | "binance" | "upbit" | "kis"; code: string; ... }`
  기존 id(코스피200 등)는 그대로 둬서 저장된 화면 설정이 깨지지 않게.
- API 응답: `{ points: NitiPoint[]; nitiMean: number | null; failedYears: number[]; source: string }`. (페이지도 함께 바꿈)
- [ ] 시험: 모르는 id 400, 토큰 없을 때 Sonbal 종목은 "SONBAL_TOKEN이 없음" 오류, 국내는 계속 됨.
- [ ] 구현 → 빌드 → 커밋.

### Task 6: 화면

**Files:** Modify `src/app/page.tsx`(종목 고르기를 묶음별 `<optgroup>`, 응답 형식, failedYears 안내), `src/app/components/NitiChart.tsx`

- [ ] 막대 dataKey를 signed로, `Cell`로 색(상승 빨강, 하락 파랑, 0 회색), 0 기준선, 막대 축은 ±같은 폭.
- [ ] 범례 이름 "일일 NITI(▲상승 ▼하락)", 지표 설명 문구에 상승·하락 색 추가.
- [ ] 빌드, 로컬에서 국내 종목으로 화면 확인, 커밋.

### Task 7: 배포와 확인 (Sonbal 토큰 발급 뒤)

- [ ] 사용자가 Vercel에 `SONBAL_URL`, `SONBAL_TOKEN` 입력 → 다시 배포.
- [ ] 운영에서 종목마다 1년치 조회: 일수, 마지막 날, 빈 값 수, 걸린 시간. 같은 조회를 두 번 해 두 번째가 빨라지는지.
- [ ] 허브가 Vercel 요청을 받는지(Cloudflare 차단 여부). 막히면 Sonbal 세션에 알림.
- [ ] 국내 종목이 Sonbal로 받는 것을 확인한 뒤 `DATA_GO_KR_SERVICE_KEY`를 빼도 되는지 사용자에게 알림.
