"use client";

import { ALL_REGIONS, REGION_LABELS, type Preference, type Region } from "@/data/constants";
import type { Filters } from "@/lib/bath-list";
import { DAY_LABELS } from "./course-model";
import { LocateIcon } from "./Icons";

export const DATE_FIELD = "field tnum min-h-[44px] min-w-0 py-2 text-[14px]";

/** 며칠 — 목록과 코스 화면이 같은 것을 쓴다 */
export function DaysControl({ value, onChange }: { value: number; onChange: (d: number) => void }) {
  return (
    <div className="segmented grid-cols-4" role="group" aria-label="며칠">
      {[1, 2, 3, 4].map((d) => (
        <button
          key={d}
          type="button"
          className="seg px-1 sm:min-h-[44px]"
          aria-pressed={value === d}
          onClick={() => onChange(d)}
        >
          {DAY_LABELS[d]}
        </button>
      ))}
    </div>
  );
}

const CHIPS: { key: Preference | "onsen"; label: string }[] = [
  { key: "outdoor_spa", label: "노천탕" },
  { key: "budget", label: "1만원 이하" },
  { key: "solo", label: "24시간" },
  { key: "family", label: "가족탕" },
  { key: "jjimjil", label: "찜질방" },
  { key: "onsen", label: "온천만" },
];

export function FilterBar({
  filters,
  onChange,
  minDate,
  near,
  onNear,
}: {
  filters: Filters;
  onChange: (patch: Partial<Filters>) => void;
  minDate?: string;
  near: "off" | "asking" | "on";
  onNear: () => void;
}) {
  const pressed = (k: Preference | "onsen") => (k === "onsen" ? filters.onsenFocus : filters.preferences.includes(k));
  const toggle = (k: Preference | "onsen") => {
    if (k === "onsen") onChange({ onsenFocus: !filters.onsenFocus });
    else
      onChange({
        preferences: filters.preferences.includes(k)
          ? filters.preferences.filter((x) => x !== k)
          : [...filters.preferences, k],
      });
  };
  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-2 gap-2">
        <label className="min-w-0">
          <span className="sr-only">어디</span>
          <select
            className="field min-h-[44px] py-2 text-[14px]"
            aria-label="지역 선택"
            value={filters.region}
            onChange={(e) => onChange({ region: e.target.value as Region | "all", sigungu: undefined })}
          >
            <option value="all">전국</option>
            {ALL_REGIONS.map((r) => (
              <option key={r} value={r}>
                {REGION_LABELS[r]}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0">
          <span className="sr-only">떠나는 날</span>
          <input
            type="date"
            className={DATE_FIELD}
            aria-label="떠나는 날"
            value={filters.date ?? ""}
            min={minDate}
            onChange={(e) => onChange({ date: e.target.value || undefined })}
          />
        </label>
      </div>
      <DaysControl value={filters.days} onChange={(days) => onChange({ days })} />
      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 py-0.5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        <button type="button" className="chip chip--sm" aria-pressed={near === "on"} onClick={onNear} disabled={near === "asking"}>
          <LocateIcon className="h-4 w-4" />
          {near === "asking" ? "위치 확인 중" : "가까운 순"}
        </button>
        {CHIPS.map((c) => (
          <button key={c.key} type="button" className="chip chip--sm" aria-pressed={pressed(c.key)} onClick={() => toggle(c.key)}>
            {c.label}
          </button>
        ))}
      </div>
    </div>
  );
}
