// 파일: next.config.mjs

/** @type {import('next').NextConfig} */
const nextConfig = {
  // 국내 선물·지수의 2020년 전 자료(암호화 파일)를 서버 함수에 함께 싣습니다.
  experimental: {
    outputFileTracingIncludes: {
      "/api/krx": ["./data/backfill/**"],
      "/api/backtest": ["./data/backfill/**"],
    },
  },
};

export default nextConfig;
