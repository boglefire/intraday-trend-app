// CDN만 답을 담아 두고(오래된 답을 먼저 주고 뒤에서 새로 계산), 브라우저는 늘 CDN에 다시 물어봅니다.
// 한 헤더(Cache-Control)에 함께 쓰면 브라우저도 하루 묵은 답을 먼저 보여 줄 수 있습니다.
export const cdnCache = (seconds: number): Record<string, string> => ({
  "Cache-Control": "public, max-age=0, must-revalidate",
  "Vercel-CDN-Cache-Control": `public, s-maxage=${seconds}, stale-while-revalidate=86400`,
});
