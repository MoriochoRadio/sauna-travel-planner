import { CHEAP_WON, slotVisit } from "@/ai/fallback";
import type { Atlas } from "@/ai/plan";
import { ALL_REGIONS } from "@/data/constants";
import type { Place, PlannerInput, Preference, Region } from "@/data/schema";
import { findSigunguById } from "@/data/sigungu";
import { distanceKm } from "./places";
import type { Visit } from "./visit";

/** 첫 화면 목록의 조건 */
export type Filters = {
  region: Region | "all";
  sigungu?: string;
  date?: string;
  days: number;
  preferences: Preference[];
  onsenFocus: boolean;
  includeLodging: boolean;
  note: string;
};

export const DEFAULT_FILTERS: Filters = {
  region: "all",
  days: 1,
  preferences: [],
  onsenFocus: false,
  includeLodging: true,
  note: "",
};

const has = (p: Place, ...tags: string[]) => tags.some((t) => p.tags.includes(t));

/** 고르면 목록이 걸러지는 조건. 공식 정보에 적힌 것만 본다. 여기 없는 옛 취향(quiet 등)은 거르지 않는다 */
const MATCH: Partial<Record<Preference, (p: Place) => boolean>> = {
  outdoor_spa: (p) => has(p, "노천탕"),
  budget: (p) => !!p.fee && Math.max(p.fee.weekday, p.fee.weekend) <= CHEAP_WON,
  family: (p) => has(p, "가족탕"),
  solo: (p) => has(p, "24시간"),
  jjimjil: (p) => has(p, "찜질방") || p.type === "jjimjilbang",
};

export function matches(p: Place, f: Pick<Filters, "preferences" | "onsenFocus">): boolean {
  if (f.onsenFocus && p.type !== "spa") return false;
  return f.preferences.every((k) => MATCH[k]?.(p) ?? true);
}

type LL = { lat: number; lng: number };
const kmTo = (from: LL, p: Place) => (p.lat != null && p.lng != null ? distanceKm(from, { lat: p.lat, lng: p.lng }) : Infinity);

export type BathRow = { bath: Place; region: Region; visit: Visit; km?: number };

/** 그날 오전에 갈 수 없는 곳은 뒤로 — 쉴 수도 있는 곳·늦게 여는 곳, 그다음 쉬는 곳 */
const LATER: Record<Visit, 0 | 1 | 2> = { open: 0, unknown: 0, maybeClosed: 1, notOpen: 1, closed: 2 };

/**
 * 조건에 맞는 탕을 보여 줄 순서대로. 그날 쉬는 곳은 빼지 않고 맨 뒤로 보낸다 — 날짜를 바꾸면 갈 수 있다.
 * 전국에서 위치를 모르면 지역 순서대로 한 곳씩 돌아가며 놓아, 첫 화면에 여러 지역이 보이게 한다.
 */
export function listBaths(atlas: Atlas, f: Filters, near?: LL): BathRow[] {
  const center = near ?? (f.sigungu ? findSigunguById(f.sigungu) : undefined);
  const source = f.region === "all" ? atlas.baths : atlas.bathsForRegion(f.region);
  const rows: BathRow[] = source
    .filter((p) => matches(p, f))
    .map((bath) => ({
      bath,
      region: f.region === "all" ? bath.region : f.region,
      visit: slotVisit("bath", bath, f.date),
      ...(center ? { km: kmTo(center, bath) } : {}),
    }));
  if (center) rows.sort((a, b) => a.km! - b.km!);
  else if (f.region === "all") {
    const turn = new Map<string, number>();
    const order = new Map(rows.map((r) => {
      const n = turn.get(r.region) ?? 0;
      turn.set(r.region, n + 1);
      return [r.bath.id, n * 100 + ALL_REGIONS.indexOf(r.region)];
    }));
    rows.sort((a, b) => order.get(a.bath.id)! - order.get(b.bath.id)!);
  }
  return [...rows.filter((r) => !LATER[r.visit]), ...rows.filter((r) => LATER[r.visit] === 1), ...rows.filter((r) => LATER[r.visit] === 2)];
}

export function inputFor(f: Filters, region: Region, anchorSaunaId?: string): PlannerInput {
  return {
    region,
    days: f.days,
    preferences: f.preferences,
    onsenFocus: f.onsenFocus,
    includeLodging: f.includeLodging,
    ...(f.sigungu && region === f.region ? { sigungu: f.sigungu } : {}),
    ...(f.note.trim() ? { note: f.note.trim() } : {}),
    ...(f.date ? { date: f.date } : {}),
    ...(anchorSaunaId ? { anchorSaunaId } : {}),
  };
}

