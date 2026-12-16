import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Sunflower } from "next/font/google";
import "./globals.css";

// 제목 — 승차권 인쇄체처럼 폭이 좁은 고딕. 한글 글꼴은 유니코드 범위별 조각이 많아
// 미리 받지 않고(next/font가 서브셋 없는 글꼴은 preload하지 않는다) 필요한 조각만 받는다. 빌드 시 자체 호스팅된다.
const display = Sunflower({
  weight: ["500", "700"],
  display: "swap",
  variable: "--font-display",
  fallback: ["Apple SD Gothic Neo", "Malgun Gothic", "sans-serif"],
});

// 시각·금액 숫자 — 시간표의 좁은 숫자
const numerals = Barlow_Condensed({
  weight: ["600", "700"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-num",
});

const siteUrl = "https://sauna-travel-planner.vercel.app";
const description =
  "한국 사우나·찜질방·온천을 축으로 맛집과 볼거리, 숙소를 엮은 맞춤 여행 코스 생성기";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "사우나 여행 코스 메이커",
  description,
  // 링크를 공유해도 미리보기가 뜨지 않아 og·twitter 카드를 함께 둔다.
  openGraph: {
    type: "website",
    siteName: "사우나 여행 코스 메이커",
    title: "사우나 여행 코스 메이커",
    description,
    url: siteUrl,
    locale: "ko_KR",
    images: [{ url: "/onsen-guide-hero.webp", width: 1920, height: 1080, alt: "" }],
  },
  twitter: { card: "summary_large_image", title: "사우나 여행 코스 메이커", description },
};

export const viewport: Viewport = {
  // 머리 띠(발권 청색)와 브라우저 크롬 색을 맞춘다
  themeColor: "#1F4DB3",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={`${display.variable} ${numerals.variable}`}>
      <body>{children}</body>
    </html>
  );
}
