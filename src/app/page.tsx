"use client";

import { useEffect, useState } from "react";
import { PlannerForm } from "@/components/PlannerForm";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { TravelGuides } from "@/components/TravelGuides";
import { SiteHeader } from "@/components/SiteHeader";
import { decodeInputFromQuery } from "@/data/share";
import type { PlannerInput } from "@/data/schema";

export default function Home() {
  // 공유 URL(?region=...&days=...)로 진입 시 자동 생성 플래그
  const [autoInput, setAutoInput] = useState<PlannerInput | null>(null);
  const [autoSubmit, setAutoSubmit] = useState(false);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    const qs = window.location.search;
    if (qs) {
      const params = new URLSearchParams(qs);
      const decoded = decodeInputFromQuery(qs.slice(1));
      if (decoded) {
        setAutoInput(decoded);
        setAutoSubmit(params.get("auto") !== "0");
      }
    }
    setChecked(true);
  }, []);

  return (
    <div id="top" className="min-h-screen">
      <a
        href="#plan"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-ctl focus:bg-surface focus:px-4 focus:py-3 focus:font-semibold focus:text-ink focus:shadow-float"
      >
        코스 만들기로 건너뛰기
      </a>
      <SiteHeader />

      <main>
        {/* 코스 메이커 — 왼쪽 패널 + 오른쪽 지도. 소개 문장은 패널 맨 위에 둔다 */}
        <section id="plan" className="scroll-mt-[var(--header-h)]" aria-labelledby="intro-heading">
          {checked ? (
            <ErrorBoundary>
              <PlannerForm initialInput={autoInput} autoSubmit={autoSubmit} />
            </ErrorBoundary>
          ) : (
            // 하이드레이션 전 자리 — 폼이 뜨면서 아래 가이드가 밀려 내려가지 않게
            <div className="h-[calc(100dvh-var(--header-h))]" aria-hidden />
          )}
        </section>

        <div className="border-t border-line bg-bg">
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
              운영 시간·요금·이용 조건은 바뀔 수 있어요. 방문 전 각 장소의 공식 출처를 확인하세요. 지도 데이터 ©
              OpenStreetMap 기여자, 장소 데이터 카카오·한국관광공사.
            </p>
          </div>
          <nav aria-label="바닥 메뉴" className="-ml-2 flex flex-wrap text-[13px] font-medium text-ink-2">
            <a href="#plan" className="inline-flex min-h-[44px] items-center rounded-md px-2 hover:text-ink">
              코스 만들기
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
