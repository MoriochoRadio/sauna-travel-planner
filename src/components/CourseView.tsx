"use client";

import type { Course } from "./types";
import { getRegion } from "@/data/seed";
import { REGION_LABELS } from "@/data/schema";
import type { Place } from "@/data/schema";
import { kakaoMapUrl, kakaoSearchUrl, naverMapUrl, stopKind } from "@/lib/places";
import { KindIcon, StopKindTag, KIND_TEXT } from "./StopKindTag";
import { CheckIcon, DropIcon, ExternalIcon, PhoneIcon, PinIcon, RefreshIcon } from "./Icons";

const linkClass =
  "font-semibold text-issue underline decoration-issue/40 underline-offset-[3px] hover:decoration-issue";

/**
 * 생성된 코스 — 하루가 표 한 장. 시각 열은 시간표처럼 고정 폭이고,
 * 탕(사우나·온천) 줄은 열탕색으로 시각이 찍힌다.
 */
export function CourseView({
  course,
  onRetry,
  loading,
}: {
  course: Course;
  onRetry: () => void;
  loading: boolean;
}) {
  // 장소 상세 매핑: 응답에 실린 places(live+curated 병합) 우선, 부족하면 정적 region으로 보강
  const placeById = new Map<string, Place>();
  const placeByName = new Map<string, Place>();
  const addPlace = (p: Place) => {
    placeById.set(p.id, p);
    if (!placeByName.has(p.name)) placeByName.set(p.name, p);
  };
  (course.places ?? []).forEach(addPlace);
  const regionData = getRegion(course.region as any);
  regionData?.places.forEach(addPlace);

  const resolvePlace = (s: { placeId?: string; title: string }): Place | undefined =>
    (s.placeId ? placeById.get(s.placeId) : undefined) ?? placeByName.get(s.title);

  const regionLabel = REGION_LABELS[course.region as keyof typeof REGION_LABELS] ?? course.region;

  return (
    <section aria-labelledby="course-title" className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h3
            id="course-title"
            className="font-display text-[clamp(1.75rem,4vw,2.25rem)] font-bold leading-tight tracking-[-0.01em] text-ink"
          >
            {regionLabel} · {course.days.length}일 코스
          </h3>
        </div>
        <button type="button" className="btn-quiet" onClick={onRetry} disabled={loading}>
          <RefreshIcon className="h-4 w-4" />
          다시 만들기
        </button>
      </header>

      <div className="max-w-measure space-y-1.5">
        <p className="text-[16px] leading-[1.75] text-ink">{course.summary}</p>
        <p className="text-[13px] text-ink-2">
          {course.curated ? (
            <span className="mr-1 inline-flex items-center gap-1 font-bold text-sight">
              <CheckIcon className="h-3.5 w-3.5" />
              검증한 장소로 직접 짠 추천 코스입니다.
            </span>
          ) : (
            "입력한 지역·기간·취향에 맞춰 자동 구성한 코스입니다. "
          )}
          시각은 권장 순서이며 이동 시간은 따로 계산하지 않았어요.
        </p>
      </div>

      <div className="space-y-5">
        {course.days.map((d, di) => (
          <article
            key={d.day}
            className="ticket ticket-issue overflow-hidden"
            style={{ animationDelay: `${di * 140}ms` }}
            aria-labelledby={`day-${d.day}`}
          >
            <div className="on-issue flex items-baseline gap-3 bg-issue px-4 py-3 text-white sm:px-5">
              <span className="tnum shrink-0 font-num text-[28px] font-bold leading-none">
                {d.day}
                <span className="ml-0.5 font-sans text-[14px] font-bold">일차</span>
              </span>
              <h4 id={`day-${d.day}`} className="min-w-0 font-display text-[19px] font-bold leading-snug">
                {d.theme}
              </h4>
            </div>

            <ol className="divide-y divide-rule">
              {d.stops.map((s, i) => {
                const place = resolvePlace(s);
                const kind = stopKind(place, s.title, s.reason);
                return (
                  <li
                    key={i}
                    className="grid grid-cols-[52px_minmax(0,1fr)] gap-x-3 px-4 py-4 sm:grid-cols-[68px_minmax(0,1fr)] sm:px-5"
                  >
                    <span
                      className={`tnum pt-0.5 font-num text-[22px] font-bold leading-none sm:text-[26px] ${KIND_TEXT[kind]}`}
                    >
                      {s.time}
                    </span>
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <StopKindTag kind={kind} place={place} />
                        <a
                          href={place ? kakaoMapUrl(place) : kakaoSearchUrl(s.title)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="relative text-[17px] font-bold leading-snug text-ink after:absolute after:-inset-y-3 after:inset-x-0 after:content-[''] underline decoration-rule-strong underline-offset-[4px] hover:decoration-issue"
                        >
                          {s.title}
                        </a>
                        {typeof place?.rating === "number" && (
                          <span
                            className="tnum text-[13px] font-semibold text-ink-2"
                            title="가격대·온천 보유·태그·정보 완성도로 계산한 자체 지표 (리뷰 평점이 아님)"
                          >
                            추천지수 {place.rating.toFixed(1)}
                          </span>
                        )}
                      </div>

                      <p className="text-[15px] leading-relaxed text-ink">{s.reason}</p>

                      {s.tip && (
                        <p className="flex items-start gap-1.5 text-[14px] leading-relaxed text-ink-2">
                          <DropIcon className="mt-[3px] h-4 w-4 shrink-0 text-issue" />
                          {s.tip}
                        </p>
                      )}

                      {place && (place.hasOnsen || place.hasSauna) && place.type === "lodging" && (
                        <p className="flex flex-wrap gap-1.5">
                          {place.hasOnsen && <span className="tag-plain">온천 보유</span>}
                          {place.hasSauna && <span className="tag-plain">사우나 보유</span>}
                        </p>
                      )}

                      {place?.address && (
                        <p className="flex items-start gap-1.5 text-[13px] text-ink-2">
                          <PinIcon className="mt-[2px] h-3.5 w-3.5 shrink-0" />
                          {place.address}
                        </p>
                      )}

                      {place && (
                        <div className="flex flex-wrap gap-2 pt-0.5">
                          <a href={kakaoMapUrl(place)} target="_blank" rel="noopener noreferrer" className="chip-link">
                            카카오맵 <ExternalIcon className="h-3.5 w-3.5" />
                          </a>
                          <a href={naverMapUrl(place)} target="_blank" rel="noopener noreferrer" className="chip-link">
                            네이버맵 <ExternalIcon className="h-3.5 w-3.5" />
                          </a>
                          {place.tel && (
                            <a href={`tel:${place.tel.replace(/[^0-9+]/g, "")}`} className="chip-link tnum">
                              <PhoneIcon className="h-3.5 w-3.5" />
                              {place.tel}
                            </a>
                          )}
                        </div>
                      )}

                      {/* 공식 출처를 직접 확인한 장소는 검증 상태와 확인 날짜를 함께 보여준다.
                          운영 시간·요금은 자주 바뀌므로 여기서 단정하지 않고 출처로 넘긴다. */}
                      {place?.verification && (
                        <div className="rounded border border-rule bg-ground/70 px-3 py-2.5 text-[13px] leading-relaxed text-ink-2">
                          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            {place.verification.status === "official" ? (
                              <span className="tag-sight">
                                <CheckIcon className="h-3.5 w-3.5" />
                                공식 확인
                              </span>
                            ) : (
                              <span className="tag-plain">확인 중</span>
                            )}
                            <span className="tnum">{place.verification.verifiedAt} 기준</span>
                            <a
                              href={place.verification.officialUrl ?? place.verification.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={linkClass}
                            >
                              {place.verification.sourceLabel}
                            </a>
                          </p>
                          {place.verification.operatingNote && (
                            <p className="mt-1">{place.verification.operatingNote}</p>
                          )}
                        </div>
                      )}

                      {place?.usageTip && (
                        <p className="text-[14px] leading-relaxed text-ink-2">{place.usageTip}</p>
                      )}

                      {place?.neighborhood && place.neighborhood.length > 0 && (
                        <ul className="space-y-1 text-[14px] leading-relaxed text-ink-2">
                          {place.neighborhood.map((n) => (
                            <li key={n.title} className="flex items-start gap-1.5">
                              <span className="mt-[3px] shrink-0">
                                <NeighborIcon kind={n.type === "food" ? "meal" : "sight"} />
                              </span>
                              <span>
                                <b className="font-semibold text-ink">{n.title}</b> — {n.description}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {place?.science && (
                        <details className="group text-[14px]">
                          <summary className="inline-flex min-h-[44px] cursor-pointer items-center font-semibold text-issue sm:min-h-[32px]">
                            온열 연구 참고: {place.science.title}
                          </summary>
                          <p className="mt-1 leading-relaxed text-ink-2">
                            <span className="font-semibold text-ink">{place.science.studyType}</span> ·{" "}
                            {place.science.summary}{" "}
                            <a
                              href={place.science.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={linkClass}
                            >
                              {place.science.sourceLabel}
                            </a>
                          </p>
                        </details>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>

            {/* 표 끝의 절취선 꼬리표 — 일차와 곳 수, 마지막 날에는 코스 전체 예상 비용 */}
            <div className="perf flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3.5 sm:px-5">
              <span className="tnum font-num text-[17px] font-bold text-ink-2">
                {d.day}일차 · {d.stops.length}곳
              </span>
              {di === course.days.length - 1 && (
                <span className="flex items-baseline gap-2">
                  <span className="text-[14px] font-bold text-ink-2">예상 비용</span>
                  <span className="tnum font-num text-[28px] font-bold leading-none text-ink">
                    약 {course.estCostKrw.toLocaleString()}
                    <span className="ml-0.5 font-sans text-[15px]">원</span>
                  </span>
                </span>
              )}
            </div>
          </article>
        ))}
      </div>

    </section>
  );
}

function NeighborIcon({ kind }: { kind: "meal" | "sight" }) {
  return (
    <span className={KIND_TEXT[kind]} role="img" aria-label={kind === "meal" ? "주변 맛집" : "주변 볼거리"}>
      <KindIcon kind={kind} className="h-4 w-4" />
    </span>
  );
}
