"use client";

import { useEffect, useRef } from "react";
import type { Course, Stop } from "./types";
import { getRegion } from "@/data/seed";
import type { Place } from "@/data/schema";
import {
  distanceKm,
  formatDistance,
  kakaoMapUrl,
  kakaoSearchUrl,
  naverMapUrl,
  stopKind,
  type StopKind,
} from "@/lib/places";
import type { MapPoint } from "./MapEmbed";
import { KIND_BG, KindIcon, KIND_TEXT, StopKindTag } from "./StopKindTag";
import { CheckIcon, DropIcon, ExternalIcon, PhoneIcon } from "./Icons";

const linkClass = "font-medium text-ink underline decoration-line-strong underline-offset-[3px] hover:decoration-ink";

export type ResolvedStop = Stop & { id: string; day: number; no: number; place?: Place; kind: StopKind };

/** 코스 응답의 각 줄에 장소 상세를 붙인다. 응답의 places(live+curated) 우선, 부족하면 정적 지역 데이터로 보강 */
export function resolveCourse(course: Course): ResolvedStop[][] {
  const byId = new Map<string, Place>();
  const byName = new Map<string, Place>();
  const add = (p: Place) => {
    byId.set(p.id, p);
    if (!byName.has(p.name)) byName.set(p.name, p);
  };
  (course.places ?? []).forEach(add);
  getRegion(course.region)?.places.forEach(add);
  return course.days.map((d) =>
    d.stops.map((s, i) => {
      const place = (s.placeId ? byId.get(s.placeId) : undefined) ?? byName.get(s.title);
      return { ...s, id: `d${d.day}-${i}`, day: d.day, no: i + 1, place, kind: stopKind(place, s.title, s.reason) };
    }),
  );
}

/** 지도 점 — 고른 날은 번호 핀 + 동선, 다른 날은 작고 흐린 점 */
export function coursePoints(days: ResolvedStop[][], activeDay: number): MapPoint[] {
  return days.flat().map((s) => ({
    id: s.id,
    label: String(s.no),
    name: s.title,
    kind: s.kind,
    lat: s.place?.lat,
    lng: s.place?.lng,
    sigungu: s.place?.sigungu,
    dim: s.day !== activeDay,
  }));
}

const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};
const DAY_START = 8 * 60;
const DAY_END = 24 * 60;

/**
 * 하루 흐름 막대 — 8시부터 자정까지, 각 장소가 차지하는 시간대를 종류 색으로.
 * 끝 시각은 다음 장소의 시작 시각, 마지막 장소는 권장 체류 시간(숙소는 자정까지).
 * 탕이 하루 중 언제 한 번 들어가는지가 한눈에 보인다.
 */
function DayRhythm({ stops }: { stops: ResolvedStop[] }) {
  const span = DAY_END - DAY_START;
  const segs = stops.map((s, i) => {
    const start = Math.max(DAY_START, toMin(s.time));
    const next = stops[i + 1];
    const end = next
      ? toMin(next.time)
      : s.kind === "stay"
        ? DAY_END
        : Math.min(DAY_END, start + (s.place?.avgDurationMin ?? 90));
    return {
      s,
      left: ((start - DAY_START) / span) * 100,
      width: Math.max(1, ((Math.max(end, start + 15) - start) / span) * 100),
    };
  });
  return (
    <div aria-hidden className="mt-3">
      <div className="relative h-2 overflow-hidden rounded-full bg-sunken">
        {segs.map(({ s, left, width }) => (
          <span
            key={s.id}
            className={`absolute inset-y-0 border-r-2 border-surface ${KIND_BG[s.kind]}`}
            style={{ left: `${left}%`, width: `${width}%` }}
          />
        ))}
      </div>
      <div className="tnum relative mt-1 h-4 text-[11px] text-ink-3">
        {[9, 12, 15, 18, 21].map((h) => (
          <span
            key={h}
            className="absolute -translate-x-1/2"
            style={{ left: `${((h * 60 - DAY_START) / span) * 100}%` }}
          >
            {h}시
          </span>
        ))}
      </div>
    </div>
  );
}

function StopItem({
  s,
  next,
  selected,
  onLocate,
}: {
  s: ResolvedStop;
  next?: ResolvedStop;
  selected: boolean;
  onLocate: (id: string) => void;
}) {
  const place = s.place;
  const located = typeof place?.lat === "number" && typeof place?.lng === "number";
  const nextLocated = typeof next?.place?.lat === "number" && typeof next?.place?.lng === "number";
  const gap =
    located && nextLocated
      ? formatDistance(distanceKm(place as { lat: number; lng: number }, next!.place as { lat: number; lng: number }))
      : null;

  const marker = (
    <span
      className={`tnum grid h-7 w-7 place-items-center rounded-full text-[12px] font-bold text-white ring-4 ring-surface ${KIND_BG[s.kind]}`}
    >
      {s.no}
    </span>
  );

  return (
    <li
      id={`stop-${s.id}`}
      className="relative grid scroll-mt-[calc(var(--header-h)+80px)] grid-cols-[44px_28px_minmax(0,1fr)] gap-x-3"
    >
      {/* 세로 동선 — 다음 장소까지 이어진다 */}
      {next && <span aria-hidden className="absolute bottom-0 left-[calc(44px+12px+13px)] top-7 w-0.5 bg-line" />}

      <span className="tnum pt-1 text-right text-[14px] font-semibold text-ink">{s.time}</span>

      <span className="relative z-[1] pt-0.5">
        {located ? (
          <button
            type="button"
            onClick={() => onLocate(s.id)}
            aria-label={`${s.no}번 ${s.title} 지도에서 보기`}
            className="relative rounded-full after:absolute after:-inset-2 after:content-['']"
          >
            {marker}
          </button>
        ) : (
          marker
        )}
      </span>

      <div
        className={`min-w-0 rounded-card pb-6 transition-colors duration-150 ${selected ? "-mx-3 bg-sunken px-3 pt-2" : "pt-0.5"}`}
      >
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <a
            href={place ? kakaoMapUrl(place) : kakaoSearchUrl(s.title)}
            target="_blank"
            rel="noopener noreferrer"
            className="relative text-[16px] font-semibold leading-snug text-ink after:absolute after:-inset-y-3 after:inset-x-0 after:content-[''] hover:underline hover:underline-offset-4"
          >
            {s.title}
          </a>
        </div>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-ink-3">
          <StopKindTag kind={s.kind} place={place} />
          {typeof place?.rating === "number" && (
            <span className="tnum" title="가격대·온천 보유·태그·정보 완성도로 계산한 자체 지표 (리뷰 평점이 아님)">
              추천지수 {place.rating.toFixed(1)}
            </span>
          )}
          {place && place.type === "lodging" && place.hasOnsen && <span className="meta-tag">온천 보유</span>}
          {place && place.type === "lodging" && place.hasSauna && <span className="meta-tag">사우나 보유</span>}
        </p>

        <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{s.reason}</p>

        {s.tip && (
          <p className="mt-2 flex items-start gap-1.5 text-[14px] leading-relaxed text-ink-2">
            <DropIcon className="mt-[3px] h-4 w-4 shrink-0 text-sight" />
            {s.tip}
          </p>
        )}

        {place?.address && <p className="mt-2 text-[13px] text-ink-3">{place.address}</p>}

        {place && (
          <div className="-ml-2 mt-1 flex flex-wrap items-center">
            <a href={kakaoMapUrl(place)} target="_blank" rel="noopener noreferrer" className="action-link">
              카카오맵 <ExternalIcon className="h-3.5 w-3.5 text-ink-3" />
            </a>
            <a href={naverMapUrl(place)} target="_blank" rel="noopener noreferrer" className="action-link">
              네이버맵 <ExternalIcon className="h-3.5 w-3.5 text-ink-3" />
            </a>
            {place.tel && (
              <a href={`tel:${place.tel.replace(/[^0-9+]/g, "")}`} className="action-link tnum">
                <PhoneIcon className="h-3.5 w-3.5 text-ink-3" />
                {place.tel}
              </a>
            )}
          </div>
        )}

        {/* 공식 출처를 직접 확인한 장소는 검증 상태와 확인 날짜를 함께 보여준다.
            운영 시간·요금은 자주 바뀌므로 여기서 단정하지 않고 출처로 넘긴다. */}
        {place?.verification && (
          <div className="mt-3 rounded-ctl border border-line px-3.5 py-3 text-[13px] leading-relaxed text-ink-2">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {place.verification.status === "official" ? (
                <span className="inline-flex items-center gap-1 font-semibold text-sight">
                  <CheckIcon className="h-3.5 w-3.5" />
                  공식 확인
                </span>
              ) : (
                <span className="font-semibold text-ink-2">확인 중</span>
              )}
              <span className="tnum text-ink-3">{place.verification.verifiedAt} 기준</span>
              <a
                href={place.verification.officialUrl ?? place.verification.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                {place.verification.sourceLabel}
              </a>
            </p>
            {place.verification.operatingNote && <p className="mt-1">{place.verification.operatingNote}</p>}
          </div>
        )}

        {place?.usageTip && <p className="mt-3 text-[14px] leading-relaxed text-ink-2">{place.usageTip}</p>}

        {place?.neighborhood && place.neighborhood.length > 0 && (
          <div className="mt-3">
            <p className="text-[13px] font-semibold text-ink-2">주변에서 함께 가기</p>
            <ul className="mt-1 space-y-1 text-[14px] leading-relaxed text-ink-2">
              {place.neighborhood.map((n) => {
                const k = n.type === "food" ? "meal" : "sight";
                return (
                  <li key={n.title} className="flex items-start gap-2">
                    <span
                      className={`mt-[3px] shrink-0 ${KIND_TEXT[k]}`}
                      role="img"
                      aria-label={k === "meal" ? "주변 맛집" : "주변 볼거리"}
                    >
                      <KindIcon kind={k} className="h-4 w-4" />
                    </span>
                    <span>
                      <span className="font-medium text-ink">{n.title}</span> {n.description}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {place?.science && (
          <details className="mt-2 text-[14px]">
            <summary className="inline-flex min-h-[44px] cursor-pointer items-center font-medium text-ink-2 hover:text-ink sm:min-h-[32px]">
              온열 연구 참고: {place.science.title}
            </summary>
            <p className="mt-1 leading-relaxed text-ink-2">
              <span className="font-medium text-ink">{place.science.studyType}</span>. {place.science.summary}{" "}
              <a href={place.science.sourceUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
                {place.science.sourceLabel}
              </a>
            </p>
          </details>
        )}

        {gap && <p className="tnum mt-4 text-[12px] text-ink-3">다음 장소까지 직선 {gap}</p>}
      </div>
    </li>
  );
}

/**
 * 완성된 코스의 일정 — 날짜마다 제목·하루 흐름 막대, 그 아래 시각·번호·장소가 세로 동선으로 이어진다.
 * 번호와 색은 지도 핀과 같다. 화면에 들어온 날짜를 onActiveDay로 알려 지도가 그날 동선을 보여 준다.
 */
export function CourseDays({
  days,
  course,
  selectedId,
  onLocate,
  onActiveDay,
}: {
  days: ResolvedStop[][];
  course: Course;
  selectedId?: string;
  onLocate: (id: string) => void;
  onActiveDay: (day: number) => void;
}) {
  const refs = useRef<(HTMLElement | null)[]>([]);
  const onActiveRef = useRef(onActiveDay);
  onActiveRef.current = onActiveDay;

  // 스크롤해서 화면 위쪽에 들어온 날짜를 지도에 알린다
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        const top = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) onActiveRef.current(Number((top.target as HTMLElement).dataset.day));
      },
      { rootMargin: "-120px 0px -55% 0px" },
    );
    refs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, [days.length]);

  return (
    <div className="pb-8">
      {course.days.map((d, di) => (
        <section
          key={d.day}
          ref={(el) => {
            refs.current[di] = el;
          }}
          data-day={d.day}
          id={`day-${d.day}`}
          aria-labelledby={`day-${d.day}-title`}
          className="scroll-mt-[var(--header-h)] border-t border-line first:border-t-0"
        >
          <header className="bg-surface px-5 pb-4 pt-6 sm:px-6">
            <h3 id={`day-${d.day}-title`} className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <span className="text-[18px] font-bold text-ink">{d.day}일차</span>
              <span className="text-[15px] font-medium text-ink-2">{d.theme}</span>
            </h3>
            <DayRhythm stops={days[di]} />
          </header>
          <ol className="px-5 sm:px-6">
            {days[di].map((s, i) => (
              <StopItem key={s.id} s={s} next={days[di][i + 1]} selected={s.id === selectedId} onLocate={onLocate} />
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
