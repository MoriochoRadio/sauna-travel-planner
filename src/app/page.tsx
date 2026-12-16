"use client";

import { useEffect, useState } from "react";
import { PlannerForm } from "@/components/PlannerForm";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { TravelGuides } from "@/components/TravelGuides";
import { Intro } from "@/components/Intro";
import { SiteHeader } from "@/components/SiteHeader";
import { HotSpringIcon } from "@/components/Icons";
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

  // 공유 링크로 들어온 사람은 코스를 보러 온 것이므로 소개를 지나 바로 코스 영역으로 내려보낸다.
  useEffect(() => {
    if (!checked || !autoInput) return;
    document.getElementById("plan")?.scrollIntoView({ block: "start" });
  }, [checked, autoInput]);

  return (
    <div id="top" className="min-h-screen">
      <a
        href="#plan"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-stock focus:px-4 focus:py-3 focus:font-bold focus:text-issue"
      >
        코스 만들기로 건너뛰기
      </a>
      <SiteHeader />

      <main>
        <Intro />

        {/* ── 코스 메이커 ── */}
        <section id="plan" className="scroll-mt-[var(--header-h)] py-12 md:py-16" aria-labelledby="plan-heading">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="mb-6 max-w-measure">
              <h2 id="plan-heading" className="font-display text-[clamp(1.75rem,3.6vw,2.5rem)] font-bold leading-tight text-ink">
                코스 만들기
              </h2>
              <p className="mt-3 text-[16px] leading-[1.75] text-ink-2">
                전국 17개 시도와 경주 온천지구, 230개 시군구에서 사우나와 온천을 찾고, 실시간 장소 데이터와 검증한
                큐레이션으로 시간대별 동선을 만들어 드립니다.
              </p>
            </div>

            {checked ? (
              <ErrorBoundary>
                <PlannerForm initialInput={autoInput} autoSubmit={autoSubmit} />
              </ErrorBoundary>
            ) : (
              // 하이드레이션 전 자리 — 폼이 뜨면서 아래 가이드가 밀려 내려가지 않게
              <div className="ticket h-[640px]" aria-hidden />
            )}
          </div>
        </section>

        {/* ── 여행 가이드 ── */}
        <div className="border-t border-rule bg-ground py-12 md:py-16">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
            <ErrorBoundary>
              <TravelGuides />
            </ErrorBoundary>
          </div>
        </div>
      </main>

      <footer className="bg-ink text-white">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-start justify-between gap-8">
            <div>
              <p className="flex items-center gap-2.5 font-display text-[18px] font-bold">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-white text-heat">
                  <HotSpringIcon className="h-[18px] w-[18px]" />
                </span>
                사우나 여행 코스 메이커
              </p>
              <p className="mt-3 max-w-md text-[14px] leading-relaxed text-white/80">
                지역·기간·취향을 입력하면 하루 코스가 완성됩니다. 실시간 카카오 장소 데이터와 검증한 큐레이션을 함께
                씁니다.
              </p>
            </div>
            <nav aria-label="바닥 메뉴" className="flex flex-wrap gap-x-6 text-[14px] font-bold text-white/90">
              <a href="#plan" className="inline-flex min-h-[44px] items-center hover:text-white hover:underline">
                코스 만들기
              </a>
              <a href="#guides" className="inline-flex min-h-[44px] items-center hover:text-white hover:underline">
                여행 가이드
              </a>
              <a
                href="https://github.com/MoriochoRadio/sauna-travel-planner"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center hover:text-white hover:underline"
              >
                소스코드
              </a>
            </nav>
          </div>
          <p className="mt-8 border-t border-white/20 pt-5 text-[13px] leading-relaxed text-white/75">
            운영 시간·요금·이용 조건은 변동될 수 있습니다. 방문 전 각 장소의 공식 출처를 확인하세요.
          </p>
        </div>
      </footer>
    </div>
  );
}
