"use client";

import { memo } from "react";
import type { Place } from "@/data/schema";
import { slotTime } from "@/ai/fallback";
import { closedText, formatDateShort } from "@/lib/calendar";
import { formatDistance, placeTypeLabel } from "@/lib/places";
import { minutesText, totalTravel } from "@/lib/travel";
import { feeOn, hoursOn, spanText, toCheck, type Visit } from "@/lib/visit";
import type { ResolvedStop } from "./course-model";
import { KIND_BG } from "./StopKindTag";

export type RowModel = {
  no: string;
  bath: Place;
  visit: Visit;
  km?: number;
  days: ResolvedStop[][];
};

/** 목록 한 줄 = 탕 하나와 그 탕을 가운데 둔 코스. 줄 전체가 버튼이다 */
export const BathRowItem = memo(function BathRowItem({
  row,
  date,
  selected,
  onOpen,
  onHover,
}: {
  row: RowModel;
  date?: string;
  selected: boolean;
  onOpen: (id: string) => void;
  onHover: (id?: string) => void;
}) {
  const { bath } = row;
  const first = row.days[0] ?? [];
  const rest = first.slice(1).filter((s) => s.place);
  const travel = totalTravel(first.map((s) => s.place));
  const later = row.days
    .slice(1)
    .map((d) => d[0]?.place?.name)
    .filter(Boolean);
  const fee = bath.fee ? `${feeOn(bath.fee, date).toLocaleString("ko-KR")}원` : undefined;
  const span = hoursOn(bath.hours, date);
  const check = toCheck(bath, date);
  const day = date ? `${formatDateShort(date)}요일` : "";
  const facts = [span && `${bath.hours?.of ? `${bath.hours.of} ` : ""}${spanText(span)}`, ...bath.tags.filter((t) => t !== "24시간" && t !== placeTypeLabel(bath.type))].filter(Boolean);
  return (
    <li id={`bath-${bath.id}`} className="lazy-row border-b border-line last:border-b-0">
      <button
        type="button"
        onClick={() => onOpen(bath.id)}
        onMouseEnter={() => onHover(bath.id)}
        onMouseLeave={() => onHover(undefined)}
        className={`grid w-full grid-cols-[28px_minmax(0,1fr)] gap-x-3 px-4 py-4 text-left transition-colors duration-150 sm:px-6 ${
          selected ? "bg-brand-soft/60" : "hover:bg-bg"
        }`}
      >
        <span
          className={`tnum mt-0.5 grid h-7 w-7 place-items-center rounded-full text-[13px] font-bold text-white ${
            row.visit === "closed" ? "bg-ink-3" : "bg-brand"
          }`}
          aria-hidden
        >
          {row.no}
        </span>
        <span className="min-w-0">
          <span className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 text-[17px] font-bold leading-snug text-ink">{bath.name}</span>
            {fee && <span className="tnum shrink-0 text-[15px] font-semibold text-ink"><span className="mr-1 text-[13px] font-normal text-ink-3">{bath.fee?.of ?? "어른"}</span>{fee}</span>}
          </span>
          <span className="mt-0.5 block text-[13px] text-ink-3">
            {[bath.city, placeTypeLabel(bath.type), row.km != null && Number.isFinite(row.km) ? `직선 ${formatDistance(row.km)}` : ""]
              .filter(Boolean)
              .join(" · ")}
          </span>
          {row.visit === "closed" && bath.closed && (
            <span className="mt-1 block text-[13px] font-semibold text-brand-deep">
              {day}은 쉬는 날이에요 ({closedText(bath.closed)})
            </span>
          )}
          {row.visit === "maybeClosed" && (
            <span className="mt-1 block text-[13px] font-semibold text-brand-deep">
              {day}에 쉴 수 있어요 (쉬는 날: {bath.closedText?.replace(/\s+/g, " ")})
            </span>
          )}
          {row.visit === "notOpen" && (
            <span className="mt-1 block text-[13px] font-semibold text-brand-deep">{day} 오전 {slotTime("bath", bath, date).replace(/^0/, "")}에는 열지 않아요</span>
          )}
          {bath.summary && <span className="mt-1 block text-[14px] leading-relaxed text-ink-2">{bath.summary}</span>}
          {(facts.length > 0 || check) && (
            <span className="tnum mt-1 block text-[13px] text-ink-2">
              {facts.join(" · ")}
              {check && row.visit !== "maybeClosed" && (
                <span className="text-ink-3">
                  {facts.length > 0 && " · "}
                  {check}
                </span>
              )}
            </span>
          )}
          {rest.length > 0 && (
            <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-ink-2">
              <span className="sr-only">이어지는 일정:</span>
              {rest.map((s) => (
                <span key={s.id} className="inline-flex max-w-full items-center gap-1.5">
                  <i className={`h-2 w-2 shrink-0 rounded-full ${KIND_BG[s.kind]}`} aria-hidden />
                  <span className="truncate">{s.title}</span>
                </span>
              ))}
            </span>
          )}
          {rest.length < 3 && bath.nearbyPending && <span className="mt-1 block text-[13px] text-ink-3">주변 정보 준비 중</span>}
          {(travel.km > 0 || later.length > 0) && (
            <span className="tnum mt-1 block text-[13px] text-ink-3">
              {travel.km > 0 && `${row.days.length > 1 ? "첫날 " : ""}이동 약 ${minutesText(travel.min)} · ${formatDistance(travel.km)}`}
              {later.length > 0 && ` · 다음 날 ${later.join(", ")}`}
            </span>
          )}
        </span>
      </button>
    </li>
  );
});
