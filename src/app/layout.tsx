// 파일: src/app/layout.tsx
import type { Metadata, Viewport } from "next";
import "./globals.css";
import AppHeader from "./components/AppHeader";

export const metadata: Metadata = {
  title: { default: "오늘 판단 · 시장 국면 판독", template: "%s · 시장 국면 판독" },
  description: "국내·해외 선물, 지수, 코인의 시장 국면을 섹터마다 검증을 통과한 지표로 읽고, 스윙·데이 판단과 검증 결과를 보여 줍니다.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#141920" }] };

// 저장해 둔 테마를 첫 그림 전에 적용합니다(반대 색으로 번쩍이지 않게).
const THEME = `try{var s=localStorage.getItem("color-scheme");if(s)document.querySelector('meta[name="color-scheme"]').content=s}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" suppressHydrationWarning />
        <script dangerouslySetInnerHTML={{ __html: THEME }} />
      </head>
      <body style={{ fontFamily: '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", system-ui, sans-serif' }}>
        <AppHeader />
        {children}
      </body>
    </html>
  );
}
