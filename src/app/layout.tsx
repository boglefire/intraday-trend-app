// 파일: src/app/layout.tsx

import type { Metadata } from "next";
import { Inter } from "next/font/google";

// v3든 v4든 이 import 구문은 필수입니다.
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  // 사이트 이름: 섹터마다 검증을 통과한 지표로 데이·스윙 트레이딩의 시장 국면을 읽는 도구(시장 국면 분석 2026-12-21)
  title: { default: "시장 국면 판독", template: "%s · 시장 국면 판독" },
  description: "국내·해외 선물, 지수, 코인의 시장 국면을 섹터마다 검증을 통과한 지표로 읽고, 데이·스윙 트레이딩 판단과 검증 결과를 보여 줍니다.",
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
