"use client";

import { useState } from "react";
import { travelGuides } from "@/data/guides";
import { verifiedPlaces } from "@/data/verified";
import { CheckIcon, ChevronDownIcon } from "./Icons";

/**
 * 여행 가이드 — 코스 생성기와 별개로 "어떻게 쉬어야 하는지"를 문장으로 안내한다.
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
          좋은 온천 여행은 빈틈없는 일정이 아니에요. 회복할 여백이 있는 일정을 만드는 방법을 정리했어요.
        </p>
      </div>

      <ul className="overflow-hidden rounded-card border border-line bg-surface">
        {travelGuides.map((guide) => {
          const open = openSlug === guide.slug;
          const panelId = `guide-${guide.slug}`;
          const places = guide.placeIds
            .map((id) => verifiedPlaces.find((place) => place.id === id))
            .filter((place): place is NonNullable<typeof place> => Boolean(place));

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

                    {places.length > 0 && (
                      <div className="border-t border-line pt-4">
                        <h4 className="text-[14px] font-semibold text-ink">이 가이드가 참고한 장소</h4>
                        <ul className="mt-1.5 space-y-1.5 text-[15px]">
                          {places.map((place) => (
                            <li key={place.id}>
                              <span className="font-medium">{place.name}</span>
                              <span className="text-ink-3"> {place.city}</span>
                              {place.verification && (
                                <span className="block text-[14px] text-ink-2">
                                  <a
                                    href={place.verification.officialUrl ?? place.verification.sourceUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="font-medium text-ink underline decoration-line-strong underline-offset-[3px] hover:decoration-ink"
                                  >
                                    {place.verification.sourceLabel}
                                  </a>{" "}
                                  <span className="tnum text-ink-3">({place.verification.verifiedAt} 기준)</span>
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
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
