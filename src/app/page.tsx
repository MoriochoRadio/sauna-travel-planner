import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Planner } from "@/components/Planner";
import { SiteHeader } from "@/components/SiteHeader";
import { TravelGuides } from "@/components/TravelGuides";
import { packPlaces } from "@/data/client";
import { sitePlaces } from "@/data/seed";

const places = packPlaces(sitePlaces);

export default function Home() {
  return (
    <div id="top" className="min-h-screen">
      <a
        href="#plan"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-ctl focus:bg-surface focus:px-4 focus:py-3 focus:font-semibold focus:text-ink focus:shadow-float"
      >
        코스 고르기로 건너뛰기
      </a>
      <SiteHeader />

      <main>
        <section id="plan" className="scroll-mt-[var(--header-h)]" aria-label="코스 고르기">
          <ErrorBoundary>
            <Planner places={places} />
          </ErrorBoundary>
        </section>

        <div className="lazy-row border-t border-line bg-bg">
          <ErrorBoundary>
            <TravelGuides />
          </ErrorBoundary>
        </div>
      </main>

      <footer className="border-t border-line bg-bg">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-5 py-8 sm:flex-row sm:items-start sm:justify-between sm:px-6">
          <div className="max-w-md">
            <p className="text-[14px] font-semibold text-ink">사우나 여행 코스 메이커</p>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-3">
              여는 시간과 요금은 달라질 수 있어요. 가기 전에 전화나 홈페이지로 확인하세요. 장소 정보와 사진은
              한국관광공사 TourAPI, 동네별 실시간 검색은 카카오, 지도는 © OpenStreetMap 기여자.
            </p>
          </div>
          <nav aria-label="바닥 메뉴" className="-ml-2 flex flex-wrap text-[13px] font-medium text-ink-2">
            <a href="#plan" className="inline-flex min-h-[44px] items-center rounded-md px-2 hover:text-ink">
              코스 고르기
            </a>
            <a href="#guides" className="inline-flex min-h-[44px] items-center rounded-md px-2 hover:text-ink">
              여행 가이드
            </a>
            <a
              href="https://github.com/MoriochoRadio/sauna-travel-planner"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center rounded-md px-2 hover:text-ink"
            >
              소스코드
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
