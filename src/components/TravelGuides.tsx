"use client";

import { useState } from "react";
import { travelGuides } from "@/data/guides";
import { CheckIcon, ChevronDownIcon, ChevronRightIcon } from "./Icons";

/**
 * 여행 가이드 — 코스에는 안 적히는, 가기 전에 알아 두면 좋은 이야기.
 * 읽는 글이라 본문은 16px, 한 줄 40rem 안쪽으로 둔다.
 */
export function TravelGuides() {
  const [openSlug, setOpenSlug] = useState<string | null>(null);

  return (
    <section
      id="guides"
      className="mx-auto grid w-full max-w-5xl scroll-mt-[var(--header-h)] gap-6 px-5 py-12 sm:px-6 md:py-16 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-12"
      aria-labelledby="guides-heading"
    >
      <div>
        <h2 id="guides-heading" className="text-[22px] font-bold tracking-[-0.02em] text-ink">
          여행 가이드
        </h2>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-2">
          가기 전에 읽어 두면 좋은 준비 이야기예요.
        </p>
      </div>

      <ul className="overflow-hidden rounded-card border border-line bg-surface">
        {travelGuides.map((guide) => {
          const open = openSlug === guide.slug;
          const panelId = `guide-${guide.slug}`;
          return (
            <li key={guide.slug} className="border-b border-line last:border-b-0">
              <h3>
                <button
                  type="button"
                  onClick={() => setOpenSlug(open ? null : guide.slug)}
                  aria-expanded={open}
                  aria-controls={panelId}
                  className="group flex min-h-[72px] w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors duration-150 hover:bg-sunken/60 sm:px-6"
                >
                  <span className="min-w-0">
                    <span className="block text-[17px] font-semibold leading-snug text-ink">{guide.title}</span>
                    <span className="tnum mt-1 block text-[13px] text-ink-3">
                      {guide.region}, {guide.readMinutes}분 분량
                    </span>
                  </span>
                  <ChevronDownIcon
                    className={`h-5 w-5 shrink-0 text-ink-3 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
                  />
                </button>
              </h3>

              {open && (
                <div id={panelId} className="enter px-5 pb-8 sm:px-6">
                  <div className="max-w-measure space-y-6 text-[16px] leading-[1.75] text-ink">
                    <p>{guide.intro}</p>

                    <div className="rounded-ctl bg-sunken px-4 py-3.5">
                      <h4 className="text-[14px] font-semibold text-ink">챙길 것</h4>
                      <ul className="mt-1.5 space-y-1 text-[15px] text-ink-2">
                        {guide.essentials.map((item) => (
                          <li key={item} className="flex gap-2">
                            <CheckIcon className="mt-[5px] h-4 w-4 shrink-0 text-sight" />
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>

                    {guide.sections.map((section) => (
                      <div key={section.title}>
                        <h4 className="text-[17px] font-semibold text-ink">{section.title}</h4>
                        <p className="mt-1 text-ink-2">{section.body}</p>
                      </div>
                    ))}

                    <p>
                      <a
                        href={guide.course.href}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-ctl bg-sunken px-4 text-[15px] font-semibold text-ink transition-colors duration-150 hover:bg-line"
                      >
                        {guide.course.label}
                        <ChevronRightIcon className="h-4 w-4 text-ink-3" />
                      </a>
                    </p>

                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
