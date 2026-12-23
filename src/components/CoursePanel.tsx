"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { alternatives, slotVisit, type Slot } from "@/ai/fallback";
import type { CourseResult } from "@/ai/course.schema";
import type { Place, PlannerInput } from "@/data/schema";
import { addDays, closedText, formatDate, isDayOff, sunset } from "@/lib/calendar";
import {
  formatDistance,
  kakaoMapUrl,
  kakaoRouteUrl,
  kakaoSearchUrl,
  naverMapUrl,
} from "@/lib/places";
import { legBetween, legText, minutesText, totalTravel } from "@/lib/travel";
import { feeLabel, hoursLabel, hoursOn, spanText, toCheck } from "@/lib/visit";
import { courseTitle, type ResolvedStop } from "./course-model";
import { DATE_FIELD, DaysControl } from "./FilterBar";
import { ArrowLeftIcon, BookmarkIcon, ChevronDownIcon, CloseIcon, ShareIcon, SwapIcon } from "./Icons";
import { KIND_BG, StopKindTag } from "./StopKindTag";
import type { Details } from "./use-details";

const linkClass = "action-link -ml-2 underline decoration-line-strong underline-offset-[3px]";

function Fact({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-2">
      <dt className="text-ink-3">{name}</dt>
      <dd className="tnum min-w-0 text-ink">{children}</dd>
    </div>
  );
}

/** 해석한 값을 먼저, 그 아래 관광공사 원문을 그대로 */
function Official({ value, raw }: { value?: string; raw?: string }) {
  return (
    <>
      {value && <span className="block">{value}</span>}
      {raw ? <span className={`block whitespace-pre-line break-words ${value ? "text-[13px] text-ink-3" : ""}`}>{raw}</span> : !value && <span className="text-ink-3">적혀 있지 않아요</span>}
    </>
  );
}

const flat = (s: string) => s.replace(/\s/g, "");

function StopDetail({ stop, details }: { stop: ResolvedStop; details: Details }) {
  const place = stop.place!;
  const p: Place = { ...place, ...details.of(place.id) };
  const route = kakaoRouteUrl(p);
  const known = p.source !== "kakao";
  const stay = stop.kind === "stay";
  const hours = p.hours && hoursLabel(p.hours);
  const fee = p.fee && feeLabel(p.fee);
  // 원문이 해석한 값과 같은 말이면 두 번 적지 않는다
  const raw = (text: string | undefined, value: string | undefined) => (text && value && flat(text) === flat(value) ? undefined : text);
  return (
    <div className="space-y-2.5 pb-4 text-[14px] leading-relaxed">
      <p className="text-ink-2">{p.about ?? stop.reason}</p>
      {details.status === "loading" && known && <p className="text-[13px] text-ink-3">자세한 정보를 받는 중이에요.</p>}
      {details.status === "error" && known && (
        <p role="alert" className="text-ink-2">
          자세한 정보를 받지 못했어요.{" "}
          <button type="button" className={linkClass} onClick={details.retry}>
            다시 받기
          </button>
        </p>
      )}
      {(details.status === "ready" || !known) && (
        <dl className="space-y-1">
          {!stay && known && (
            <Fact name="여는 시간">
              <Official value={hours && (p.hours?.of ? `${p.hours.of} ${hours}` : hours)} raw={raw(p.hoursText, hours)} />
            </Fact>
          )}
          {!stay && known && (
            <Fact name="쉬는 날">
              <Official value={p.closed && closedText(p.closed)} raw={raw(p.closedText, p.closed && closedText(p.closed))} />
            </Fact>
          )}
          {stop.kind === "bath" && known && (
            <Fact name="입장료">
              <Official value={fee && `${p.fee?.of ?? "어른"} ${fee}`} raw={p.feeText} />
            </Fact>
          )}
          {p.address && <Fact name="주소">{p.address}</Fact>}
        </dl>
      )}
      {p.photo && (
        <figure>
          {/* 변경 금지(Type3) 사진이 있어 자르거나 다시 압축하지 않는다 — next/image를 쓰지 않는 까닭 */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.photo.src} alt={`${p.name} 사진`} loading="lazy" decoding="async" className="h-52 w-full rounded-ctl bg-sunken object-contain" />
          <figcaption className="mt-1 text-[13px] text-ink-3">
            사진 한국관광공사 ({p.photo.license === "Type3" ? "출처 표시, 변경 금지" : "출처 표시"})
          </figcaption>
        </figure>
      )}
      {stop.tip && <p className="text-ink-2">{stop.tip}</p>}
      <div className="flex flex-wrap gap-x-3">
        <a className={linkClass} href={kakaoMapUrl(p)} target="_blank" rel="noopener noreferrer">
          카카오맵
        </a>
        {route && (
          <a className={linkClass} href={route} target="_blank" rel="noopener noreferrer">
            길찾기
          </a>
        )}
        <a className={linkClass} href={naverMapUrl(p)} target="_blank" rel="noopener noreferrer">
          네이버 지도
        </a>
        {p.tel && (
          <a className={linkClass} href={`tel:${p.tel.replace(/[^\d+]/g, "")}`}>
            {p.tel}
          </a>
        )}
        {p.homepage && (
          <a className={linkClass} href={p.homepage} target="_blank" rel="noopener noreferrer">
            홈페이지
          </a>
        )}
      </div>
      {known && details.status === "ready" && (
        <p className="text-[13px] text-ink-3">
          한국관광공사 TourAPI 정보예요{p.updated ? ` (${p.updated.replaceAll("-", ".")} 수정)` : ""}. 바뀔 수 있으니 가기 전에 확인해 보세요.
        </p>
      )}
    </div>
  );
}

/** 그날 갈 수 있는지 — 확인된 것만 말하고, 모르면 모른다고 적는다 */
function StopStatus({ stop, date }: { stop: ResolvedStop; date?: string }) {
  const p = stop.place;
  if (!p || !stop.slot || stop.slot === "stay") return null;
  const visit = slotVisit(stop.slot, p, date);
  const alert =
    visit === "closed"
      ? "이날은 쉬는 날이에요. 날짜나 장소를 바꿔 주세요."
      : visit === "maybeClosed"
        ? `이날 쉴 수 있어요. 쉬는 날: ${p.closedText?.replace(/\s+/g, " ")}`
        : visit === "notOpen"
          ? "이 시각에는 열지 않아요. 날짜나 장소를 바꿔 주세요."
          : "";
  if (alert) return <span className="mt-0.5 block text-[13px] font-semibold text-brand-deep">{alert}</span>;
  const span = hoursOn(p.hours, date);
  const check = toCheck(p, date);
  return (
    <span className="tnum mt-0.5 block text-[13px] text-ink-3">
      {[span && `${p.hours?.of ? `${p.hours.of} ` : ""}${spanText(span)}`, check].filter(Boolean).join(" · ")}
    </span>
  );
}

const SLOT_NAME: Record<Slot, string> = { bath: "탕", lunch: "점심", sight: "볼거리", dinner: "저녁", stay: "숙소" };

function SwapList({
  stop,
  options,
  from,
  onPick,
  onReset,
  onClose,
}: {
  stop: ResolvedStop;
  options: Place[];
  from?: Place;
  onPick: (id: string) => void;
  onReset?: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  const name = SLOT_NAME[stop.slot as Slot];
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="group"
      aria-label={`${stop.day}일차 ${name} 바꾸기`}
      className="mb-4 overflow-hidden rounded-ctl border border-line-strong focus:outline-none"
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <div className="flex items-center justify-between border-b border-line bg-bg pl-3.5">
        <p className="text-[14px] font-semibold text-ink">
          {name} 바꾸기
          {stop.slot === "bath" && <span className="font-normal text-ink-3"> · 그날 일정도 새로 짜요</span>}
        </p>
        <button type="button" className="grid h-11 w-11 place-items-center text-ink-2 hover:text-ink" aria-label="닫기" onClick={onClose}>
          <CloseIcon className="h-5 w-5" />
        </button>
      </div>
      {options.length === 0 && <p className="px-3.5 py-3 text-[14px] text-ink-2">가까운 곳에 바꿀 만한 곳이 없어요.</p>}
      <ul>
        {options.map((p) => {
          const leg = legBetween(from, p);
          return (
            <li key={p.id} className="border-b border-line last:border-b-0">
              <button
                type="button"
                className="flex min-h-[52px] w-full items-baseline justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-bg"
                onClick={() => onPick(p.id)}
              >
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold text-ink">{p.name}</span>
                  <span className="block text-[13px] text-ink-3">{p.summary || p.city}</span>
                </span>
                {leg && <span className="tnum shrink-0 text-[13px] text-ink-2">{legText(leg)}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {onReset && (
        <button type="button" className="min-h-[44px] w-full border-t border-line px-3.5 text-left text-[14px] font-medium text-ink-2 hover:bg-bg" onClick={onReset}>
          처음 추천으로 되돌리기
        </button>
      )}
    </div>
  );
}

export function CoursePanel({
  input,
  course,
  resolved,
  pool,
  details,
  activeDay,
  selectedId,
  saved,
  minDate,
  onBack,
  onChange,
  onActiveDay,
  onSelect,
  onHover,
  onSave,
  onShare,
  shareState,
  shareUrl,
}: {
  input: PlannerInput;
  course: CourseResult;
  resolved: ResolvedStop[][];
  pool: Place[];
  details: Details;
  activeDay: number;
  selectedId?: string;
  saved: boolean;
  minDate?: string;
  onBack: () => void;
  onChange: (next: PlannerInput) => void;
  onActiveDay: (d: number) => void;
  onSelect: (id: string | undefined, day: number) => void;
  onHover: (id?: string) => void;
  onSave: () => void;
  onShare: () => void;
  shareState: "idle" | "copied" | "manual";
  shareUrl: string;
}) {
  const [swap, setSwap] = useState<string | null>(null);
  const head = useRef<HTMLHeadingElement>(null);
  // 코스가 열리면 제목으로 초점을 옮긴다 — 화면이 통째로 바뀐 것을 화면낭독기도 알게
  useEffect(() => {
    head.current?.focus({ preventScroll: true });
  }, []);

  const flat = resolved.flat();
  const travel = resolved.map((d) => totalTravel(d.map((s) => s.place)));
  const travelMin = travel.reduce((a, t) => a + t.min, 0);
  const bath = resolved[0]?.[0]?.place;
  const unsure = resolved.flatMap((d, i) =>
    d.filter((s) => s.place && s.slot && s.slot !== "stay" && toCheck(s.place, input.date ? addDays(input.date, i) : undefined)),
  ).length;
  const missingFee = resolved.some((d) => d[0]?.place && !d[0].place.fee);
  const swapped = flat.find((s) => s.id === swap);
  const options = useMemo(
    () => (swapped?.slot ? alternatives(course, swapped.day, swapped.slot, input, pool) : []),
    [swapped?.id, course, input, pool], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const setPick = (stop: ResolvedStop, id: string | undefined) => {
    const key = `${stop.day}-${stop.slot}`;
    const picks = { ...(input.picks ?? {}) };
    if (stop.slot === "bath") for (const k of Object.keys(picks)) if (k.startsWith(`${stop.day}-`)) delete picks[k];
    if (id) picks[key] = id;
    else delete picks[key];
    setSwap(null);
    const next = { ...input };
    delete next.picks;
    // 첫날 탕은 "고른 탕" 자리에 적는다 — 같은 뜻의 주소가 두 가지가 되지 않게
    if (key === "1-bath") {
      delete picks[key];
      if (id) next.anchorSaunaId = id;
    }
    onChange(Object.keys(picks).length ? { ...next, picks } : next);
  };

  return (
    <section aria-labelledby="course-title" className="enter">
      <div className="flex items-center justify-between px-2 pt-2 sm:px-4">
        <button type="button" className="action-link min-h-[44px] text-[14px] sm:min-h-[44px]" onClick={onBack}>
          <ArrowLeftIcon className="h-5 w-5" />
          목록
        </button>
        <div className="flex">
          <button type="button" className="action-link min-h-[44px] text-[14px] sm:min-h-[44px]" aria-pressed={saved} onClick={onSave}>
            <BookmarkIcon filled={saved} className={`h-5 w-5 ${saved ? "text-brand" : ""}`} />
            {saved ? "저장됨" : "저장"}
          </button>
          <button type="button" className="action-link min-h-[44px] text-[14px] sm:min-h-[44px]" aria-label="코스 공유 URL 복사" onClick={onShare}>
            <ShareIcon className="h-5 w-5" />
            공유
          </button>
        </div>
      </div>
      <p role="status" className={shareState === "copied" ? "mx-4 rounded-ctl bg-ink px-3.5 py-2.5 text-[14px] text-white sm:mx-6" : "sr-only"}>
        {shareState === "copied" ? "주소를 복사했어요. 받은 사람도 같은 코스를 봐요." : ""}
      </p>
      {shareState !== "idle" && (
        <div className="px-4 pt-2 sm:px-6">
          <input
            readOnly
            aria-label="공유 URL"
            className="field min-h-[44px] py-2 text-[13px]"
            value={shareUrl}
            onFocus={(e) => e.currentTarget.select()}
          />
        </div>
      )}

      <div className="px-4 pt-2 sm:px-6">
        <h1 id="course-title" ref={head} tabIndex={-1} className="text-[22px] font-bold leading-snug tracking-[-0.02em] text-ink focus:outline-none">
          {courseTitle(input)}
        </h1>
        <p className="mt-1 text-[15px] leading-relaxed text-ink-2">{course.summary}</p>

        <dl className="mt-3 grid grid-cols-3 divide-x divide-line rounded-ctl border border-line">
          {[
            ["이동", travelMin ? `약 ${minutesText(travelMin)}` : "—"],
            ["탕 입장료", course.estCostKrw ? `${course.estCostKrw.toLocaleString("ko-KR")}원${missingFee ? "~" : ""}` : "확인 필요"],
            ["해 지는 때", input.date && bath?.lat != null && bath.lng != null ? sunset(input.date, bath.lat, bath.lng) : "—"],
          ].map(([k, v]) => (
            <div key={k} className="px-3 py-2">
              <dt className="text-[13px] text-ink-3">{k}</dt>
              <dd className="tnum text-[15px] font-semibold text-ink">{v}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-3 grid gap-2 sm:grid-cols-[10rem_minmax(0,1fr)]">
          <input
            type="date"
            aria-label="떠나는 날"
            className={DATE_FIELD}
            value={input.date ?? ""}
            min={minDate}
            onChange={(e) => {
              const next = { ...input };
              delete next.date;
              onChange(e.target.value ? { ...next, date: e.target.value } : next);
            }}
          />
          <DaysControl
            value={input.days}
            onChange={(days) => {
              // 줄어든 날의 바꾼 칸은 함께 지운다
              const picks = Object.fromEntries(Object.entries(input.picks ?? {}).filter(([k]) => Number(k[0]) <= days));
              const next = { ...input, days };
              delete next.picks;
              onChange(Object.keys(picks).length ? { ...next, picks } : next);
            }}
          />
        </div>
        {input.note && <p className="mt-3 rounded-ctl bg-sunken px-3.5 py-2.5 text-[14px] text-ink-2">메모: {input.note}</p>}
      </div>

      <div className="mt-2 pb-8">
        {resolved.map((stops, di) => {
          const day = di + 1;
          const date = input.date ? addDays(input.date, di) : undefined;
          const active = day === activeDay;
          return (
            <section key={day} aria-label={`${day}일차`} className="border-b border-line px-4 pb-2 pt-4 last:border-b-0 sm:px-6">
              {resolved.length > 1 ? (
                <h2>
                  <button
                    type="button"
                    className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left"
                    aria-pressed={active}
                    onClick={() => onActiveDay(day)}
                  >
                    <span className="text-[17px] font-bold text-ink">
                      {day}일차{" "}
                      <span className="tnum text-[14px] font-medium text-ink-3">
                        {date ? `${formatDate(date)} · ` : ""}이동 약 {minutesText(travel[di].min)}
                      </span>
                    </span>
                    <span className={`shrink-0 text-[13px] font-medium ${active ? "text-ink-3" : "text-ink-2 underline underline-offset-[3px]"}`}>
                      {active ? "지도에 표시 중" : "지도에서 보기"}
                    </span>
                  </button>
                </h2>
              ) : (
                date && (
                  <h2 className="tnum text-[17px] font-bold text-ink">
                    {formatDate(date)}
                  </h2>
                )
              )}
              <ol className="mt-1">
                {stops.map((s, i) => {
                  const prev = i > 0 ? stops.slice(0, i).reverse().find((x) => x.place) : undefined;
                  const leg = legBetween(prev?.place, s.place);
                  const open = selectedId === s.id;
                  return (
                    <li key={s.id} onMouseEnter={() => onHover(s.id)} onMouseLeave={() => onHover(undefined)}>
                      {leg && (
                        <p className="tnum flex items-center gap-3 pl-[3.25rem] text-[13px] text-ink-3">
                          <span className="ml-[13px] h-6 w-px bg-line-strong" aria-hidden />
                          <span className="pl-[11px]">
                            {legText(leg)} · {formatDistance(leg.km)}
                          </span>
                        </p>
                      )}
                      <div className="grid grid-cols-[2.75rem_28px_minmax(0,1fr)_auto] items-start gap-x-2">
                        <span className="tnum pt-3 text-[14px] font-medium text-ink-2">{s.time}</span>
                        <span
                          className={`tnum mt-[9px] grid h-7 w-7 place-items-center rounded-full text-[13px] font-bold text-white ${
                            s.place ? KIND_BG[s.kind] : "bg-ink-3"
                          }`}
                          aria-hidden
                        >
                          {s.no}
                        </span>
                        {s.place ? (
                          <button
                            type="button"
                            aria-expanded={open}
                            className="group min-h-[48px] min-w-0 rounded-md py-2 pl-1 text-left"
                            onClick={() => onSelect(open ? undefined : s.id, day)}
                          >
                            <span className="flex items-start gap-1">
                              <span className="text-[16px] font-semibold leading-snug text-ink group-hover:underline group-hover:underline-offset-4">
                                {s.title}
                              </span>
                              <ChevronDownIcon
                                className={`mt-[3px] h-4 w-4 shrink-0 text-ink-3 transition-transform duration-150 ${open ? "rotate-180" : ""}`}
                              />
                            </span>
                            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-ink-3">
                              <StopKindTag kind={s.kind} place={s.place} />
                              <span className="min-w-0">{s.kind === "bath" ? s.place.city : s.place.summary}</span>
                            </span>
                            <StopStatus stop={s} date={date} />
                          </button>
                        ) : (
                          <div className="min-w-0 py-2 pl-1">
                            <p className="text-[16px] font-semibold leading-snug text-ink">{s.title}</p>
                            <p className="mt-0.5 text-[13px] text-ink-3">{s.reason}</p>
                          </div>
                        )}
                        {s.slot && (
                          <button
                            type="button"
                            className="action-link mt-0.5 min-h-[44px] min-w-[44px] justify-center sm:min-h-[44px]"
                            aria-expanded={swap === s.id}
                            aria-label={`${s.title} 바꾸기`}
                            onClick={() => {
                              setSwap(swap === s.id ? null : s.id);
                              if (day !== activeDay) onActiveDay(day);
                            }}
                          >
                            <SwapIcon className="h-4 w-4" />
                            <span className="hidden min-[400px]:inline">바꾸기</span>
                          </button>
                        )}
                      </div>
                      <div className="pl-[5.5rem] sm:pl-[5.75rem]">
                        {open && s.place && <StopDetail stop={s} details={details} />}
                        {!s.place && s.slot !== "sight" && (
                          <a
                            className={linkClass}
                            href={kakaoSearchUrl(`${stops[0].place?.city ?? ""} ${s.slot === "stay" ? "숙소" : "맛집"}`.trim())}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            근처 {s.slot === "stay" ? "숙소" : "식당"} 찾아보기
                          </a>
                        )}
                      </div>
                      {swap === s.id && (
                        <SwapList
                          stop={s}
                          options={options}
                          from={s.slot === "bath" ? s.place : prev?.place}
                          onPick={(id) => setPick(s, id)}
                          onReset={input.picks?.[`${s.day}-${s.slot}`] ? () => setPick(s, undefined) : undefined}
                          onClose={() => setSwap(null)}
                        />
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
        <p className="px-4 pt-4 text-[13px] leading-relaxed text-ink-3 sm:px-6">
          {unsure > 0 && `여는 시간이나 쉬는 날을 확인하지 못한 곳이 ${unsure}곳 있어요. 가기 전에 전화나 지도로 확인하세요. `}
          이동 시간은 직선거리로 어림한 값이에요. 식비와 숙박비는 넣지 않았어요.{missingFee && " 입장료를 확인하지 못한 탕은 빼고 더했어요."}
          {input.date && resolved.some((_, i) => isDayOff(addDays(input.date!, i))) ? " 토·일요일과 공휴일 입장료는 주말 요금으로 셈했어요." : ""}
        </p>
      </div>
    </section>
  );
}

