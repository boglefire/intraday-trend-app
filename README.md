This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## 시세 데이터

선물 일별 시세는 공공데이터포털의 금융위원회_파생상품시세정보(data.go.kr)에서 받습니다.
날마다 만기가 가장 가까운 주간 일반 선물(근월물)을 골라 씁니다. 자료는 2020-01-02부터 있습니다.

실행하려면 환경 변수 `DATA_GO_KR_SERVICE_KEY`에 data.go.kr 일반 인증키(Decoding)를 넣으세요.
그 키에 "금융위원회_파생상품시세정보" 활용 신청이 승인되어 있어야 합니다.

### 저장된 시세 파일 (끝난 해)

끝난 해의 일봉(시·고·저·종)은 모든 종목을 `data/backfill/bars.enc` 한 파일에서 읽고, 그 뒤(올해)만 출처에서 받습니다.
저장소가 공개라 이 파일은 AES-256-GCM으로 암호화되어 있고, 키는 Vercel 환경 변수 `BACKFILL_KEY`(32바이트, base64)에만 있습니다.

- 원본: 관리자 PC의 `bars.parquet`(종목별 전체 기간). 국내 선물·지수 2020년 전은 예스트레이더 연결선물·한국투자증권 지수·KRX 보정분, 그 뒤는 data.go.kr, 해외는 Yahoo(비공식), 코인은 Binance·업비트입니다.
- 해마다 1월 10일 뒤에 한 번: `export_bars.py --from <작년>`으로 작년을 다시 받아 parquet에 넣고, `build_enc.py`로 이 파일을 다시 만들어 커밋합니다.
- 원시 시세 내보내기 주소 `/api/bars?asset=&year=`는 헤더 `x-export-key`에 `BACKFILL_KEY`의 SHA-256(hex)이 있어야 열립니다.
