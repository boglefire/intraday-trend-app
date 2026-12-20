// 파일: src/app/layout.tsx

import type { Metadata } from "next";
import { Inter } from "next/font/google";

// v3든 v4든 이 import 구문은 필수입니다.
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  // 사이트 이름: 국내·해외 선물, 지수, 코인의 추세 국면(일중 추세 강도·효율비·모멘텀)을 보는 도구
  title: { default: "추세 국면 분석", template: "%s · 추세 국면 분석" },
  description: "국내·해외 선물, 지수, 코인의 일중 추세 강도(NITI)와 추세 국면을 차트로 보고 검증합니다.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // <html lang="ko"> 로 변경하면 웹 접근성에 더 좋습니다.
    <html lang="ko">
      <body className={inter.className}>{children}</body>
    </html>
  );
}
