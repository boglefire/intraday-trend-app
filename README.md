# 시장 국면 판독

국내·해외 선물, 지수, 코인 45종의 시장 국면을 섹터마다 검증을 통과한 지표로 읽는 Next.js 앱입니다. 과거 통계이며 매매 권유가 아닙니다.

## 화면

| 주소 | 하는 일 |
|---|---|
| `/` | 오늘 판단: 한눈에 보기 표(`Board.tsx`, 모든 종목의 계약 수 배수·국면·잔고를 한 화면에). 아래는 접힘: 내 계약 수 계산(`src/lib/plan.ts`, 입력은 브라우저에만 저장), 주가지수 국면 지도(선물도 지수로 판단, `JUDGE_INDEX`. 표는 지수 이름으로 한 줄, 매매하는 선물은 그 아래에 표시), 최근 바뀐 판단, 잔고 반영, 전 종목 표(접힘) |
| `/chart` | 차트: 종가와 국면 배경, 지표 백분위, 변동성 비중(`volsize.ts`). `?asset=MES`로 바로 열기 |
| `/backtest` | 지표 검증: 결론과 근거(탭은 `#rules`, `#verdicts` 등으로 바로 열기) |

예전 주소 `/overview`와 `/?asset=`은 새 주소로 넘어갑니다.

## 자료가 흐르는 길

1. `src/lib/sources/*`: 출처별 일봉 받기. 끝난 해는 `data/backfill/bars.enc`(암호화)에서, 올해만 출처에서 받습니다.
2. `src/lib/session.ts`: **아직 끝나지 않은 날의 봉을 뺍니다.** 받는 순간의 현지 시각으로 거릅니다. 장중 봉이 들어오면 판단이 장 끝날 때까지 흔들립니다.
3. `src/lib/krx.ts`의 `getSeries`: 만기 갭 보정, 국면 지표(`regime.ts`), 손익 흉내.
4. `/api/overview`(`overview.ts`): 45종목의 마지막 날 판단을 한 번에. `/api/series`(`chartData.ts`): 차트 한 종목을 열 배열로. 기간은 `3y`·`all` 두 가지뿐이라 CDN에 오래 남고, 화면의 기간 바꾸기는 다시 받지 않습니다.
5. 규칙과 참고를 나누는 기준은 `regimeRules.ts`(`ruleCheck`, `swingIsRule`)와 `gates.ts`에 있습니다. 숫자는 `src/data/regime-results.json`(분석 저장소가 만든 집계값)에서만 읽습니다.

색은 `src/app/globals.css` 한 곳에서 밝은·어두운 테마 값을 함께 정합니다.

## 실행

```bash
npm install
npm run dev
npx tsx --test tests/*.test.ts
```

환경 변수: `SONBAL_URL`, `SONBAL_TOKEN`(해외·코인 시세), `DATA_GO_KR_SERVICE_KEY`(국내 시세, "금융위원회_파생상품시세정보"와 "지수시세정보" 활용 신청 필요), `BACKFILL_KEY`(저장된 시세 파일).

## 저장된 시세 파일

끝난 해의 일봉(시·고·저·종)은 모든 종목을 `data/backfill/bars.enc` 한 파일에서 읽습니다. 저장소가 공개라 AES-256-GCM으로 암호화되어 있고, 키는 Vercel 환경 변수 `BACKFILL_KEY`(32바이트, base64)에만 있습니다.

- 원본: 관리자 PC의 `bars.parquet`(종목별 전체 기간). 국내 선물·지수 2020년 전은 예스트레이더 연결선물·한국투자증권 지수·KRX 보정분, 그 뒤는 data.go.kr, 해외는 Yahoo(비공식), 코인은 Binance·업비트입니다.
- 해마다 1월 10일 뒤에 한 번: `export_bars.py --from <작년>`으로 작년을 다시 받아 parquet에 넣고, `build_enc.py`로 이 파일을 다시 만들어 커밋합니다.
- 원시 시세 내보내기 주소 `/api/bars?asset=&year=`는 헤더 `x-export-key`에 `BACKFILL_KEY`의 SHA-256(hex)이 있어야 열립니다.
- `BACKFILL_FILE`: 로컬에서 화면을 시험할 때 다른 파일을 쓰는 용도입니다.
