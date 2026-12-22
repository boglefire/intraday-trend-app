// 파일: next.config.mjs
/** @type {import('next').NextConfig} */
const files = ["./data/backfill/**"];
const nextConfig = {
  // 끝난 해의 시세 파일(data/backfill/bars.enc, 암호화)을 서버 함수에 함께 싣습니다.
  experimental: {
    outputFileTracingIncludes: { "/api/overview": files, "/api/series": files, "/api/backtest": files, "/api/bars": files },
  },
  // 예전 주소(첫 화면이 차트이던 때의 링크·즐겨찾기)
  async redirects() {
    return [
      { source: "/", has: [{ type: "query", key: "asset" }], destination: "/chart", permanent: false },
      { source: "/overview", destination: "/", permanent: false },
    ];
  },
};
export default nextConfig;
