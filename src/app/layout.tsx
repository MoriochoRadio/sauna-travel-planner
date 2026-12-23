import type { Metadata, Viewport } from "next";
import "./globals.css";

const siteUrl = "https://sauna-travel-planner.vercel.app";
const description =
  "온천·찜질방 하나를 고르면 가까운 식당과 볼거리, 숙소를 이어 하루 코스와 지도로 보여 줍니다";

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
    images: [{ url: "/onsen-guide-hero.webp", width: 1920, height: 1080, alt: "김이 오르는 노천 온천" }],
  },
  twitter: { card: "summary_large_image", title: "사우나 여행 코스 메이커", description },
};

export const viewport: Viewport = {
  themeColor: "#FFFFFF",
  // 아래에 붙는 단계 버튼 줄이 홈 표시줄에 가리지 않게(env(safe-area-inset-bottom))
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        {/* 코스 주소로 들어온 사람에게 목록이 번쩍 보이지 않게, 그리기 전에 표시해 둔다 (globals.css) */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var q=new URLSearchParams(location.search);if(q.get('region')&&q.get('days')&&q.get('auto')!=='0')document.documentElement.dataset.course='1'}catch(e){}",
          }}
        />
        {/* 본문 글꼴 Pretendard — 쓰는 글자 조각만 받는 동적 서브셋(jsDelivr). 실패하면 시스템 한글 글꼴 */}
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="" />
        <link
          rel="stylesheet"
          crossOrigin=""
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
