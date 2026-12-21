// 파일: next.config.mjs

/** @type {import('next').NextConfig} */
const nextConfig = {
  // 끝난 해의 시세 파일(data/backfill/bars.enc, 암호화)을 서버 함수에 함께 싣습니다.
  experimental: {
    outputFileTracingIncludes: {
      "/api/krx": ["./data/backfill/**"],
      "/api/backtest": ["./data/backfill/**"],
      "/api/bars": ["./data/backfill/**"],
    },
  },
};

export default nextConfig;
