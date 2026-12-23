import { describe, expect, it } from "vitest";
import { ALL_REGIONS, type Place, type PlannerInput } from "@/data/schema";
import { sitePlaces } from "@/data/seed";
import { addDays, isClosedOn } from "@/lib/calendar";
import { distanceKm } from "@/lib/places";
import { CourseSchema } from "./course.schema";
import { dropKnown } from "./engine";
import { alternatives, isBath, REACH_KM, slotVisit, type Slot } from "./fallback";
import { fake, OPEN, world } from "./fixture";
import { createAtlas, type Atlas } from "./plan";

const base: PlannerInput = { region: "busan", days: 1, preferences: [], onsenFocus: false, includeLodging: true };
const atlas = createAtlas(world());
const at = (p: Place) => ({ lat: p.lat!, lng: p.lng! });
const every = (extra: Partial<PlannerInput> = {}) =>
  ALL_REGIONS.flatMap((region) => [1, 2, 3, 4].map((days) => ({ ...base, ...extra, region, days })));
const bathOf = (a: Atlas, input: PlannerInput) => a.plan(input).days[0].stops[0].placeId;

// 가짜 장소와 지금 레포의 실제 데이터에 똑같이 지켜져야 하는 규칙. 이름이나 개수에 기대지 않는다
describe.each([["가짜 장소", atlas], ["실제 데이터", createAtlas(sitePlaces)], ["빈 데이터", createAtlas([])]])("모든 지역 × 1~4일 — %s", (_, a) => {
  it("응답 모양이 맞고, 탕은 하루 한 번 아침에만, 같은 날 같은 곳은 한 번만 나온다", () => {
    for (const input of every()) {
      const course = a.plan(input);
      expect(() => CourseSchema.parse(course)).not.toThrow();
      expect(course.days).toHaveLength(input.days);
      for (const d of course.days) {
        expect(d.stops[0].slot).toBe("bath");
        expect(d.stops.slice(1).some((s) => { const p = a.find(s.placeId); return !!p && isBath(p); })).toBe(false);
        const ids = d.stops.map((s) => s.placeId).filter(Boolean);
        expect(new Set(ids).size, `${input.region} ${input.days}일 ${d.day}일차`).toBe(ids.length);
      }
    }
  });

  it("앞 일정에서 정해 둔 거리보다 먼 곳을 끼워 넣지 않는다", () => {
    for (const input of every()) {
      for (const d of a.plan(input).days) {
        let prev = a.find(d.stops[0].placeId);
        for (const s of d.stops.slice(1)) {
          const p = a.find(s.placeId);
          if (!p || !prev) continue;
          expect(distanceKm(at(prev), at(p)), `${prev.name} → ${p.name}`).toBeLessThanOrEqual(REACH_KM[s.slot as Slot]);
          prev = p;
        }
      }
    }
  });

  it("숙소 칸은 자고 가는 밤 수만큼만 있다", () => {
    for (const input of every()) {
      const nights = a.plan(input).days.map((d) => d.stops.filter((s) => s.slot === "stay").length);
      expect(nights).toEqual([...Array(input.days - 1).fill(1), 0]);
      expect(a.plan({ ...input, includeLodging: false }).days.flatMap((d) => d.stops).some((s) => s.slot === "stay")).toBe(false);
    }
  });

  it("쉬는 날이거나 쉴 수 있는 날, 닫혀 있는 시각에는 식당·볼거리를 저절로 넣지 않는다", () => {
    for (let i = 0; i < 7; i++) {
      const date = addDays("2026-12-28", i);
      for (const input of every({ date })) {
        for (const d of a.plan(input).days) {
          for (const s of d.stops.slice(1)) {
            const p = a.find(s.placeId);
            if (p) expect(["open", "unknown"], `${date} ${p.name}`).toContain(slotVisit(s.slot as Slot, p, addDays(date, d.day - 1)));
          }
        }
      }
    }
  });

  it("목록에 있는 어느 탕을 눌러도 그 탕으로 코스가 열린다", () => {
    for (const region of ALL_REGIONS) {
      for (const bath of a.bathsForRegion(region)) expect(bathOf(a, { ...base, region, anchorSaunaId: bath.id })).toBe(bath.id);
    }
  });
});

describe("탕 고르기", () => {
  it("쉬는 날과 쉴 수 있는 날은 다른 탕을 고른다", () => {
    const only = (...ids: string[]) => createAtlas(world().filter((p) => !isBath(p) || ids.includes(p.id)));
    expect(bathOf(only("b-mon", "b-late"), { ...base, date: "2026-12-28" })).toBe("b-late"); // 월
    expect(bathOf(only("b-raw", "b-late"), { ...base, date: "2026-12-29" })).toBe("b-late"); // 화
  });

  it("10시보다 늦게 여는 탕은 여는 시각에 맞춘다", () => {
    const [stop] = atlas.plan({ ...base, anchorSaunaId: "b-late", date: "2026-12-26" }).days[0].stops;
    expect(stop.time).toBe("11:00");
  });

  it("취향에 맞는 탕을 먼저 고른다", () => {
    expect(bathOf(atlas, { ...base, preferences: ["outdoor_spa"] })).toBe("b-spa");
    expect(bathOf(atlas, { ...base, preferences: ["family"] })).toBe("b-raw");
    expect(bathOf(atlas, { ...base, preferences: ["budget"] })).toBe("b-mon");
    expect(bathOf(atlas, { ...base, region: "seoul", preferences: ["solo"] })).toBe("s-2");
    expect(bathOf(atlas, { ...base, onsenFocus: true })).toBe("b-spa");
  });

  it("탕이 없는 지역은 가장 가까운 탕을 보여 준다", () => {
    expect(atlas.bathsForRegion("sejong")[0].id).toBe("j-1");
  });
});

describe("빈 칸을 솔직하게 적는다", () => {
  const reasons = (a: Atlas, id: string) => a.plan({ ...base, region: "jeju", days: 2, anchorSaunaId: id }).days[0].stops.slice(1).map((s) => s.reason);
  it("주변을 아직 받지 못했으면 준비 중이라고 하고, 주변이 채워지면 코드 수정 없이 그곳이 나온다", () => {
    expect(reasons(atlas, "z-1").every((r) => r.includes("준비 중"))).toBe(true);
    const filled = createAtlas([...world().filter((p) => p.id !== "z-1"), fake("spa", "jeju", 0, { id: "z-1", ...OPEN }), fake("restaurant", "jeju", 1, { id: "z-food" })]);
    const stops = filled.plan({ ...base, region: "jeju", anchorSaunaId: "z-1" }).days[0].stops;
    expect(stops[1].placeId).toBe("z-food");
    expect(stops[2].reason).toContain("등록된 볼거리가 없어");
  });
});

describe("비용", () => {
  it("확인된 탕 입장료만 더하고, 요일과 공휴일에 맞는 요금을 쓴다", () => {
    const cost = (date: string, id = "b-spa") => atlas.plan({ ...base, anchorSaunaId: id, date }).estCostKrw;
    expect(cost("2026-12-26")).toBe(11000); // 토
    expect(cost("2026-12-28")).toBe(9000); // 월
    expect(cost("2027-01-01")).toBe(11000); // 금요일이지만 공휴일
    expect(cost("2026-12-26", "b-raw")).toBe(0);
  });
});

describe("고른 것을 지킨다", () => {
  it("한 칸을 바꾸면 그 칸만 바뀐다", () => {
    const input: PlannerInput = { ...base, days: 2 };
    const before = atlas.plan(input);
    for (const slot of ["lunch", "sight", "dinner", "stay"] as Slot[]) {
      const [other] = alternatives(before, 1, slot, input, atlas.places);
      expect(other, slot).toBeDefined();
      const after = atlas.plan({ ...input, picks: { [`1-${slot}`]: other.id } });
      const diff = before.days.flatMap((d, i) =>
        d.stops.filter((s, j) => s.placeId !== after.days[i].stops[j].placeId).map((s) => `${d.day}-${s.slot}`),
      );
      expect(diff).toEqual([`1-${slot}`]);
    }
  });

  it("없는 장소나 종류가 다른 장소로 바꾸라는 주소는 무시한다", () => {
    const lodging = atlas.places.find((p) => p.type === "lodging")!;
    expect(atlas.plan({ ...base, picks: { "1-lunch": lodging.id, "1-dinner": "no-such-place" } }).days).toEqual(atlas.plan(base).days);
  });

  it("바꿀 후보에는 지금 코스에 있는 곳과 그날 쉬는 곳이 없다", () => {
    const input: PlannerInput = { ...base, date: "2026-12-28" };
    const course = atlas.plan(input);
    const inCourse = new Set(course.days[0].stops.map((s) => s.placeId));
    const options = alternatives(course, 1, "bath", input, atlas.places);
    expect(options.length).toBeGreaterThan(0);
    for (const p of options) {
      expect(inCourse.has(p.id)).toBe(false);
      expect(isClosedOn(p.closed, "2026-12-28")).toBe(false);
    }
  });
});

describe("실시간 장소 합치기", () => {
  const live = fake("sauna", "busan", 1, { id: "kk-1", name: "가짜 실시간탕", source: "kakao" });
  it("이미 등록된 곳은 띄어쓰기가 달라도 다시 넣지 않는다", () => {
    expect(dropKnown([live, { ...live, id: "kk-2", name: "새 탕" }], [{ ...live, id: "x", name: "가짜  실시간 탕" }]).map((p) => p.id)).toEqual(["kk-2"]);
  });
  it("그 동네 실시간 탕을 눌러 들어오면 첫날 탕으로 쓰고 응답에 싣는다", () => {
    const c = atlas.plan({ ...base, sigungu: live.sigungu, anchorSaunaId: live.id }, [live]);
    expect(c.days[0].stops[0].title).toBe(live.name);
    expect(c.places!.some((p) => p.id === live.id)).toBe(true);
  });
});
