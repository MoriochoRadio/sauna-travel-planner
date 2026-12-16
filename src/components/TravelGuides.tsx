"use client";

import { useState } from "react";
import { travelGuides } from "@/data/guides";
import { verifiedPlaces } from "@/data/verified";
import { ChevronDownIcon } from "./Icons";

/**
 * 여행 가이드 — 코스 생성기와 별개로 "어떻게 쉬어야 하는지"를 문장으로 안내한다.
 * 읽는 글이라 본문은 15–16px, 한 줄 62자 안쪽으로 둔다.
 */
export function TravelGuides() {
  const [openSlug, setOpenSlug] = useState<string | null>(null);

  return (
    <section id="guides" className="scroll-mt-[calc(var(--header-h)+16px)]" aria-labelledby="guides-heading">
      <div>
          <h2 id="guides-heading" className="font-display text-[clamp(1.75rem,3.6vw,2.5rem)] font-bold leading-tight text-ink">
            여행 가이드
          </h2>
          <p className="mt-3 max-w-measure text-[16px] leading-[1.75] text-ink-2">
            좋은 온천 여행은 빈틈없는 일정이 아닙니다. 회복할 여백이 있는 일정을 만드는 방법을 정리했습니다.
          </p>
      </div>

      <ul className="mt-8 border-t border-ink">
        {travelGuides.map((guide) => {
          const open = openSlug === guide.slug;
          const panelId = `guide-${guide.slug}`;
          const places = guide.placeIds
            .map((id) => verifiedPlaces.find((place) => place.id === id))
            .filter((place): place is NonNullable<typeof place> => Boolean(place));

          return (
            <li key={guide.slug} className="border-b border-rule-strong">
              <h3>
                <button
                  type="button"
                  onClick={() => setOpenSlug(open ? null : guide.slug)}
                  aria-expanded={open}
                  aria-controls={panelId}
                  className="group flex min-h-[64px] w-full items-center justify-between gap-4 py-4 text-left"
                >
                  <span className="min-w-0">
                    <span className="block font-display text-[19px] font-bold leading-snug text-ink group-hover:text-issue md:text-[21px]">
                      {guide.title}
                    </span>
                    <span className="mt-1 block text-[13px] text-ink-2">
                      {guide.region} · {guide.readMinutes}분 읽기
                    </span>
                  </span>
                  <ChevronDownIcon
                    className={`h-6 w-6 shrink-0 text-issue transition-transform duration-200 ${open ? "rotate-180" : ""}`}
                  />
                </button>
              </h3>

              {open && (
                <div id={panelId} className="step-in pb-8 pt-1">
                  <div className="max-w-measure space-y-5 text-[16px] leading-[1.8] text-ink">
                    <p>{guide.intro}</p>

                    <div className="rounded bg-stock px-4 py-3.5">
                      <h4 className="text-[14px] font-bold text-ink-2">챙길 것</h4>
                      <ul className="mt-1.5 space-y-1 text-[15px]">
                        {guide.essentials.map((item) => (
                          <li key={item} className="flex gap-2">
                            <span aria-hidden className="mt-[0.7em] h-1.5 w-1.5 shrink-0 rounded-full bg-issue" />
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>

                    {guide.sections.map((section) => (
                      <div key={section.title}>
                        <h4 className="font-display text-[18px] font-bold text-ink">{section.title}</h4>
                        <p className="mt-1 text-ink-2">{section.body}</p>
                      </div>
                    ))}

                    {places.length > 0 && (
                      <div className="border-t border-rule pt-4">
                        <h4 className="text-[14px] font-bold text-ink-2">이 가이드가 참고한 장소</h4>
                        <ul className="mt-1.5 space-y-1.5 text-[15px]">
                          {places.map((place) => (
                            <li key={place.id}>
                              <b className="font-semibold">{place.name}</b>
                              <span className="text-ink-2"> · {place.city}</span>
                              {place.verification && (
                                <span className="text-ink-2">
                                  {" — "}
                                  <a
                                    href={place.verification.officialUrl ?? place.verification.sourceUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="font-semibold text-issue underline decoration-issue/40 underline-offset-[3px] hover:decoration-issue"
                                  >
                                    {place.verification.sourceLabel}
                                  </a>{" "}
                                  <span className="tnum">({place.verification.verifiedAt} 기준)</span>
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
