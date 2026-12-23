import type { Place, PlannerInput, Preference, RegionData } from "../data/schema";
import { findSigunguById } from "../data/sigungu";
import { addDays } from "../lib/calendar";
import { withJosa } from "../lib/josa";
import { distanceKm, placeTypeLabel } from "../lib/places";
import { feeOn, hoursOn, visitOn, type Visit } from "../lib/visit";
import type { Course, CourseStop, Day } from "./course.schema";

/**
 * 규칙 기반 코스 — 하루에 탕 하나를 가운데 두고, 가까운 곳끼리 묶는다.
 *
 *  - 탕은 하루 한 번(오전). 같은 날 두 번 들어가는 일정은 만들지 않는다.
 *  - 점심·볼거리·저녁·숙소는 앞 일정과 탕에서 가까운 순서로 고른다. 정해 둔 거리 안에 없으면
 *    먼 곳을 끼워 넣지 않고 비워 둔다("자유 식사").
 *  - 날짜를 알면 그날 쉬는 곳과 그 시각에 닫혀 있는 곳을 뺀다. 여는 시간을 확인하지 못한 곳은 넣되 화면에 그렇게 적는다.
 *  - 숙소는 자고 가는 밤에만 넣는다(1박 2일이면 첫날 하나).
 *  - picks로 한 칸을 바꿔도 다른 칸은 그대로 둔다. 탕을 바꾸면 그날 전체를 새 탕 둘레로 다시 짠다.
 */
export type Slot = "bath" | "lunch" | "sight" | "dinner" | "stay";

const SLOT_TYPES: Record<Slot, Place["type"][]> = {
  bath: ["sauna", "jjimjilbang", "spa"],
  lunch: ["restaurant"],
  sight: ["attraction"],
  dinner: ["restaurant"],
  stay: ["lodging"],
};

/** 앞 일정에서 이만큼(직선 km)까지만 찾는다 */
export const REACH_KM: Record<Slot, number> = { bath: 70, lunch: 15, sight: 25, dinner: 15, stay: 25 };

/** "1만원 이하" 조건의 기준 — 비싼 쪽(주말) 요금으로 본다 */
export const CHEAP_WON = 10000;

/** 다음 날 탕은 고른 지역 안에서 이만큼까지 먼저 찾는다 */
const NEXT_BATH_LOCAL_KM = 55;

const TIME: Record<Slot, string> = { bath: "10:00", lunch: "13:00", sight: "15:00", dinner: "18:00", stay: "20:00" };

/** 세부 지역을 고르면 그 동네 장소를 먼저 본다. 탕이 옆 동네에 있어도 10km까지는 더 찾아간다 */
const SIGUNGU_BONUS = 10;
const SIGUNGU_EXTRA_KM = 10;

type Point = { lat: number; lng: number };
const point = (p: { lat?: number; lng?: number } | undefined): Point | undefined =>
  p && typeof p.lat === "number" && typeof p.lng === "number" ? { lat: p.lat, lng: p.lng } : undefined;

export const isBath = (p: Pick<Place, "type">) => SLOT_TYPES.bath.includes(p.type);

/** 취향 점수. 1점 = 거리 약 3km 만큼의 가치로 본다. 공식 정보에 적힌 것만 센다 */
function taste(place: Place, prefs: Preference[]): number {
  if (!isBath(place)) return 0;
  const has = (t: string) => place.tags.includes(t);
  let s = 0;
  if (prefs.includes("budget") && place.fee && Math.max(place.fee.weekday, place.fee.weekend) <= CHEAP_WON) s += 3;
  if (prefs.includes("outdoor_spa") && has("노천탕")) s += 4;
  if (prefs.includes("family") && has("가족탕")) s += 3;
  if (prefs.includes("solo") && has("24시간")) s += 3;
  if (prefs.includes("jjimjil") && (has("찜질방") || place.type === "jjimjilbang")) s += 3;
  return s;
}

/** 각 칸에서 머무는 시각 */
const STAY_UNTIL: Record<Slot, string> = { bath: "12:00", lunch: "14:00", sight: "16:30", dinner: "19:30", stay: "20:00" };

/** 탕이 10시보다 늦게 열면 정오까지는 여는 시각에 맞춘다 */
export function slotTime(slot: Slot, p: Place | undefined, date: string | undefined): string {
  if (slot !== "bath") return TIME[slot];
  const open = hoursOn(p?.hours, date)?.opensAt;
  return open && open > TIME.bath && open <= "12:00" ? open : TIME.bath;
}

/** 그 칸 시각에 열려 있는지. 숙소는 언제든 들어갈 수 있는 것으로 보고 쉬는 날을 묻지 않는다 */
export function slotVisit(slot: Slot, p: Place, date: string | undefined): Visit {
  if (slot === "stay") return "open";
  const start = slotTime(slot, p, date);
  const until = slot === "bath" ? `${String(Number(start.slice(0, 2)) + 1).padStart(2, "0")}:${start.slice(3)}` : STAY_UNTIL[slot];
  return visitOn(p, date, start, until);
}

/** 저절로 고를 때 넣어도 되는 곳 */
const usable = (v: Visit) => v === "open" || v === "unknown";

/** 여는 시간이 확인된 곳을 조금(약 3km만큼) 앞세운다 */
const SURE_BONUS = 1;

type Ctx = {
  prefs: Preference[];
  onsenFocus: boolean;
  /** 고른 세부 지역 — 같은 동네 식당·볼거리를 앞세운다 */
  sigungu?: string;
  date?: string;
  used: Map<string, number>;
  today: Set<string>;
};

/** 후보를 가까움·취향 순으로. from에서 먼 곳, 오늘 이미 넣은 곳, 그날 쉬는 곳은 뺀다 */
function rank(pool: Place[], slot: Slot, from: Point | undefined, hub: Point | undefined, ctx: Ctx): Place[] {
  const types = SLOT_TYPES[slot];
  const scored: { p: Place; s: number }[] = [];
  for (const p of pool) {
    if (!types.includes(p.type) || ctx.today.has(p.id)) continue;
    const at = point(p);
    const inTown = !!ctx.sigungu && p.sigungu === ctx.sigungu;
    const reach = REACH_KM[slot] + (inTown ? SIGUNGU_EXTRA_KM : 0);
    let km = 0;
    if (from && at) {
      // 위도 1도 ≈ 111km — 멀리 있는 곳은 거리 셈 없이 넘긴다
      if (Math.abs(from.lat - at.lat) * 111 > reach) continue;
      km = distanceKm(from, at);
      if (km > reach) continue;
    } else if (from) {
      continue; // 위치를 모르는 곳은 가깝다고 말할 수 없다
    }
    const visit = slotVisit(slot, p, ctx.date);
    if (!usable(visit)) continue;
    const back = hub && at ? distanceKm(hub, at) : 0;
    const sure = slot !== "stay" && visit === "open" ? SURE_BONUS : 0;
    const local = inTown ? SIGUNGU_BONUS : 0;
    scored.push({ p, s: taste(p, ctx.prefs) + sure + local + (p.worth ?? 0) * 2 - km / 3 - back / 6 });
  }
  return scored.sort((a, b) => b.s - a.s).map((x) => x.p);
}

/** 안 쓴 곳 먼저, 모두 썼으면 가장 덜 쓴 곳 */
function take(ranked: Place[], ctx: Ctx): Place | undefined {
  if (!ranked.length) return undefined;
  const min = Math.min(...ranked.map((p) => ctx.used.get(p.id) ?? 0));
  const p = ranked.find((x) => (ctx.used.get(x.id) ?? 0) === min)!;
  mark(p, ctx);
  return p;
}
function mark(p: Place, ctx: Ctx) {
  ctx.used.set(p.id, (ctx.used.get(p.id) ?? 0) + 1);
  ctx.today.add(p.id);
}

/** 점심에 갈 식당이 등록돼 있는 탕인지 — 저절로 고를 때 밥 먹을 곳이 있는 쪽을 앞세운다 */
function hasMealNearby(bath: Place, pool: Place[], ctx: Ctx): boolean {
  const at = point(bath);
  return !!at && rank(pool, "lunch", at, at, { ...ctx, today: new Set() }).length > 0;
}

/** 첫날 탕. 세부 지역을 골랐으면 그 가운데에서 가까운 순, 아니면 취향 순 */
function firstBath(baths: Place[], everywhere: Place[], input: PlannerInput, ctx: Ctx): Place | undefined {
  const open = baths.filter((p) => usable(slotVisit("bath", p, ctx.date)));
  const pool = open.length ? open : baths;
  const onsen = input.onsenFocus ? pool.filter((p) => p.type === "spa") : [];
  const center = input.sigungu ? findSigunguById(input.sigungu) : undefined;
  // 조건이 없으면 목록에 적힌 차례(확인된 정보가 많은 곳부터)를 따른다
  const order = new Map(center ? [] : pool.map((p, i): [string, number] => [p.id, i]));
  const value = (p: Place) => {
    const at = point(p);
    const near = center && at ? -distanceKm(center, at) / 3 : 0;
    const local = input.sigungu && p.sigungu === input.sigungu ? 3 : 0;
    const meal = hasMealNearby(p, everywhere, ctx) ? 1.5 : 0;
    return taste(p, ctx.prefs) + meal + near + local - (order.get(p.id) ?? 0) * 0.1;
  };
  return (onsen.length ? onsen : pool).map((p) => ({ p, v: value(p) })).sort((a, b) => b.v - a.v)[0]?.p;
}

/** 다음 날 탕 — 전날 탕에서 가까운, 아직 안 간 곳 */
function nextBath(pool: Place[], region: Place[], prev: Place | undefined, input: PlannerInput, ctx: Ctx): Place | undefined {
  const from = point(prev);
  let ranked = rank(pool, "bath", from, from, ctx);
  if (input.onsenFocus && ranked.some((p) => p.type === "spa")) ranked = ranked.filter((p) => p.type === "spa");
  // 밥 먹을 곳이 있는 탕을 앞으로 (같은 묶음 안에서는 가까운 순 그대로)
  const meal = new Map(ranked.map((p) => [p.id, hasMealNearby(p, pool, ctx)]));
  ranked = [...ranked.filter((p) => meal.get(p.id)), ...ranked.filter((p) => !meal.get(p.id))];
  // 고른 지역의 탕이 남아 있으면 조금 멀어도 그쪽을 먼저 본다
  const local = new Set(region.map((p) => p.id));
  const near = ranked.filter((p) => {
    const at = point(p);
    return local.has(p.id) && (!from || !at || distanceKm(from, at) <= NEXT_BATH_LOCAL_KM);
  });
  return take(near.some((p) => !ctx.used.has(p.id)) ? near : ranked, ctx);
}

const shortCity = (p: Place) => p.city.split(" ").slice(-1)[0];

function bathReason(p: Place): string {
  if (p.source === "kakao") return `${p.address ?? p.city}에 있는 탕이에요.`;
  return p.summary || `${withJosa(placeTypeLabel(p.type), "이에요/예요")}. ${p.address ?? p.city}에 있어요.`;
}

const EMPTY: Record<Exclude<Slot, "bath">, { title: string; what: string; next: string }> = {
  lunch: { title: "자유 식사", what: "식당", next: "근처에서 골라 보세요." },
  sight: { title: "자유 시간", what: "볼거리", next: "탕에서 더 쉬어도 좋아요." },
  dinner: { title: "자유 식사", what: "식당", next: "근처에서 골라 보세요." },
  stay: { title: "숙소", what: "숙소", next: "지도에서 찾아보세요." },
};

function stopFor(slot: Slot, p: Place | undefined, date: string | undefined, pending: boolean): CourseStop {
  const time = slotTime(slot, p, date);
  if (!p) {
    if (slot === "bath") return { time, title: "사우나", reason: "조건에 맞는 탕이 없어요. 날짜나 지역을 바꿔 보세요.", slot };
    const { title, what, next } = EMPTY[slot];
    const why = pending ? `이 탕 주변의 ${what} 정보는 아직 준비 중이에요.` : `가까운 곳에 등록된 ${withJosa(what, "이/가")} 없어 비워 뒀어요.`;
    return { time, title, reason: `${why} ${next}`, slot };
  }
  const reason = slot === "bath" ? bathReason(p) : slot === "stay" ? "저녁 자리에서 가까운 숙소" : p.summary;
  return { time, placeId: p.id, title: p.name, reason, slot };
}

/**
 * @param region 고른 지역. 첫 탕은 여기서 고른다(세부 지역을 골랐으면 옆 지역이라도 가까운 탕).
 * @param around 지역 경계를 넘어 가까운 곳을 찾을 때 쓰는 전국 장소(선택)
 */
export function fallbackCourse(
  input: PlannerInput,
  region: RegionData,
  around: Place[] = [],
): Course {
  const inRegion = new Set(region.places.map((p) => p.id));
  const pool = around.length ? [...region.places, ...around.filter((p) => !inRegion.has(p.id))] : region.places;
  const byId = new Map(pool.map((p) => [p.id, p]));
  const picked = (key: string, slot: Slot, picks: Record<string, string> | undefined) => {
    const p = picks?.[key] ? byId.get(picks[key]) : undefined;
    return p && SLOT_TYPES[slot].includes(p.type) ? p : undefined;
  };
  const anchor = input.anchorSaunaId ? byId.get(input.anchorSaunaId) : undefined;

  const used = new Map<string, number>();
  const days: Day[] = [];
  let prevBath: Place | undefined;

  for (let day = 1; day <= input.days; day++) {
    const ctx: Ctx = {
      prefs: input.preferences,
      onsenFocus: input.onsenFocus,
      sigungu: input.sigungu,
      date: input.date ? addDays(input.date, day - 1) : undefined,
      used,
      today: new Set(),
    };
    const key = (slot: Slot) => `${day}-${slot}`;

    const userBath = picked(key("bath"), "bath", input.picks) ?? (day === 1 && anchor && isBath(anchor) ? anchor : undefined);
    let bath: Place | undefined;
    if (userBath) {
      bath = userBath;
      mark(bath, ctx);
    } else if (day === 1) {
      bath = firstBath((input.sigungu ? pool : region.places).filter(isBath), pool, input, ctx);
      if (bath) mark(bath, ctx);
    } else {
      bath = nextBath(pool, region.places, prevBath, input, ctx);
    }
    const hub = point(bath);

    // 1) 저절로 고르는 일정 — picks와 상관없이 늘 같다
    const auto = new Map<Slot, Place | undefined>();
    let from = hub;
    const slots: Slot[] = ["lunch", "sight", "dinner"];
    if (input.includeLodging && day < input.days) slots.push("stay");
    for (const slot of slots) {
      const p = take(rank(pool, slot, from, hub, ctx), ctx);
      auto.set(slot, p);
      from = point(p) ?? from;
    }

    // 2) 바꾼 칸만 덮어쓴다. 같은 날 다른 칸에 있는 곳이면 무시한다
    for (const slot of slots) {
      const want = picked(key(slot), slot, input.picks);
      if (!want || want.id === bath?.id || [...auto.values()].some((p) => p?.id === want.id)) continue;
      auto.set(slot, want);
      used.set(want.id, (used.get(want.id) ?? 0) + 1);
    }

    const pending = !!bath?.nearbyPending;
    const stops: CourseStop[] = [stopFor("bath", bath, ctx.date, false)];
    for (const slot of slots) {
      const p = auto.get(slot);
      stops.push(stopFor(slot, p, ctx.date, pending));
    }
    if (day === 1) stops[0].tip = "탕에 들어가기 전과 나온 뒤에 물을 마셔 두세요.";
    if (input.note?.includes("차 없음")) {
      const sight = stops.find((s) => s.slot === "sight");
      if (sight) sight.tip = "대중교통 동선을 확인하세요.";
    }
    if (bath) {
      prevBath = bath;
    }
    days.push({ day, theme: bath ? `${shortCity(bath)}에서 보내는 하루` : "쉬어 가는 하루", stops });
  }

  // 비용은 등록된 탕 입장료만 더한다. 식비·숙박비는 근거가 없어 짐작하지 않는다
  let cost = 0;
  days.forEach((d) => {
    const bath = byId.get(d.stops[0].placeId ?? "");
    if (!bath?.fee) return;
    cost += feeOn(bath.fee, input.date ? addDays(input.date, d.day - 1) : undefined);
  });

  const start = byId.get(days[0]?.stops[0]?.placeId ?? "");
  const sights = days.flatMap((d) => d.stops.filter((s) => s.slot === "sight" && s.placeId).map((s) => s.title));
  const summary = !start
    ? "조건에 맞는 탕을 찾지 못했어요. 날짜나 지역을 바꿔 보세요."
    : sights.length
      ? `${start.name}에서 몸을 풀고 ${withJosa(sights.slice(0, 2).join(", "), "을/를")} 둘러봐요.`
      : `${start.name}에서 쉬는 데 집중하는 일정이에요.`;

  return { region: region.name, days, estCostKrw: cost, summary };
}

/** 한 칸을 바꿀 때 보여 줄 다른 후보 — 지금 코스에 없는 곳을 가까운 순으로 */
export function alternatives(
  course: Course,
  day: number,
  slot: Slot,
  input: PlannerInput,
  pool: Place[],
  limit = 6,
): Place[] {
  const byId = new Map(pool.map((p) => [p.id, p]));
  const today = course.days.find((d) => d.day === day);
  if (!today) return [];
  const at = (s: CourseStop | undefined) => point(byId.get(s?.placeId ?? ""));
  const idx = today.stops.findIndex((s) => s.slot === slot);
  const current = at(today.stops[idx]);
  const hub = at(today.stops[0]);
  const from = slot === "bath" ? current ?? hub : at(today.stops[idx - 1]) ?? hub;
  const ctx: Ctx = {
    prefs: [],
    onsenFocus: false,
    date: input.date ? addDays(input.date, day - 1) : undefined,
    used: new Map(),
    today: new Set(course.days.flatMap((d) => d.stops.map((s) => s.placeId ?? ""))),
  };
  return rank(pool, slot, from, hub, ctx).slice(0, limit);
}
