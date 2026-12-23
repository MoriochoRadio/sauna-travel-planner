import { describe, expect, it } from "vitest";
import type { Place } from "@/data/schema";
import { feeLabel, feeOn, hoursLabel, hoursOn, spanText, toCheck, visitOn } from "./visit";

const span = (opensAt: string, closesAt: string) => ({ opensAt, closesAt });
const both = (o: string, c: string) => ({ weekday: span(o, c), weekend: span(o, c) });
const place = (extra: Partial<Place>): Place => ({ id: "x", name: "가짜 탕", type: "spa", region: "busan", city: "부산", summary: "", tags: [], ...extra });
const visit = (extra: Partial<Place>, date?: string, s = "10:00", e = "11:00") => visitOn(place(extra), date, s, e);

describe("그날 갈 수 있는지", () => {
  it("여는 시간과 쉬는 날이 모두 확인돼야 열려 있다고 한다", () => {
    const ok = { hours: both("06:00", "21:00"), closed: { days: [] } };
    expect(visit(ok, "2026-12-26")).toBe("open");
    expect(visit(ok)).toBe("unknown"); // 날짜를 모른다
    expect(visit({ hours: ok.hours }, "2026-12-26")).toBe("unknown");
    expect(visit({ closed: ok.closed }, "2026-12-26")).toBe("unknown");
    expect(visit({}, "2026-12-26")).toBe("unknown");
  });
  it("확인된 시간 밖이면 닫혀 있다고 한다. 자정을 넘기는 곳도 맞게 센다", () => {
    expect(visit({ hours: both("12:00", "21:00") }, "2026-12-26")).toBe("notOpen");
    expect(visit({ hours: both("06:00", "10:30") }, "2026-12-26")).toBe("notOpen");
    expect(visit({ hours: both("10:00", "02:00"), closed: { days: [] } }, "2026-12-26", "18:00", "19:30")).toBe("open");
  });
  it("쉬는 날 원문이 그 요일을 말하면 쉴 수 있다고 한다", () => {
    const raw = { hours: both("06:00", "21:00"), closedText: "월요일 (단, 7~8월 제외)" };
    expect(visit(raw, "2026-12-28")).toBe("maybeClosed");
    expect(visit(raw, "2026-12-29")).toBe("unknown");
    expect(visit({ closed: { days: [1] } }, "2026-12-28")).toBe("closed");
  });
  it("평일 공휴일에는 평일과 주말 가운데 어느 시간인지 모른다고 한다", () => {
    const h = { weekday: span("09:00", "18:00"), weekend: span("08:00", "20:00") };
    expect(hoursOn(h, "2026-12-25")).toBeUndefined();
    expect(hoursOn(h, "2026-12-26")).toEqual(h.weekend);
    expect(hoursOn(h, undefined)).toBeUndefined();
    expect(hoursOn({ weekday: h.weekday }, "2026-12-26")).toBeUndefined();
  });
  it("무엇을 확인해야 하는지 적는다", () => {
    expect(toCheck(place({}), "2026-12-26")).toBe("여는 시간·쉬는 날 확인 필요");
    expect(toCheck(place({ hours: both("06:00", "21:00") }), "2026-12-26")).toBe("쉬는 날 확인 필요");
    expect(toCheck(place({ hours: both("06:00", "21:00"), closed: { days: [] } }), "2026-12-26")).toBeUndefined();
  });
});

it("시간과 요금을 읽는 말로 적는다", () => {
  expect(spanText(span("00:00", "24:00"))).toBe("24시간");
  expect(spanText(span("10:00", "02:00"))).toBe("10:00~다음 날 02:00");
  expect(hoursLabel(both("06:00", "21:00"))).toBe("06:00~21:00");
  expect(hoursLabel({ weekday: span("06:00", "21:00"), weekend: span("05:00", "21:00") })).toBe("평일 06:00~21:00, 주말 05:00~21:00");
  expect(feeLabel({ weekday: 9000, weekend: 9000 })).toBe("9,000원");
  expect(feeOn({ weekday: 9000, weekend: 11000 }, "2027-01-01")).toBe(11000);
  expect(feeOn({ weekday: 9000, weekend: 11000 }, undefined)).toBe(11000);
});
