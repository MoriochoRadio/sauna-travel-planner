import { describe, expect, it } from "vitest";
import { addDays, closedText, formatDate, formatDateShort, isClosedOn, isDateString, isDayOff, mentionsDay, sunset, todayInKorea, upcomingSaturday } from "./calendar";

describe("날짜", () => {
  it("없는 날짜는 받지 않는다", () => {
    expect(isDateString("2026-12-26")).toBe(true);
    expect(isDateString("2026-02-30")).toBe(false);
    expect(isDateString("2026-2-3")).toBe(false);
    expect(isDateString("내일")).toBe(false);
  });

  it("해를 넘겨 더한다", () => expect(addDays("2026-12-31", 1)).toBe("2027-01-01"));

  it("한국 시각으로 오늘을 정한다 — 자정 앞뒤", () => {
    expect(todayInKorea(new Date("2026-12-22T14:59:00Z"))).toBe("2026-12-22");
    expect(todayInKorea(new Date("2026-12-22T15:00:00Z"))).toBe("2026-12-23");
  });

  it("다가오는 토요일 — 토요일이면 그날, 일요일이면 다음 토요일", () => {
    expect(upcomingSaturday("2026-12-23")).toBe("2026-12-26");
    expect(upcomingSaturday("2026-12-26")).toBe("2026-12-26");
    expect(upcomingSaturday("2026-12-27")).toBe("2027-01-02");
  });

  it("요일을 붙여 적는다", () => {
    expect(formatDate("2026-12-26")).toBe("12월 26일 (토)");
    expect(formatDateShort("2026-12-26")).toBe("12.26 토");
  });
});

describe("쉬는 날", () => {
  it("매주", () => {
    expect(isClosedOn({ days: [1] }, "2026-12-28")).toBe(true);
    expect(isClosedOn({ days: [1] }, "2026-12-29")).toBe(false);
  });
  it("매달 둘째·넷째", () => {
    const rule = { days: [1], weeks: [2, 4] };
    expect(isClosedOn(rule, "2026-12-14")).toBe(true);
    expect(isClosedOn(rule, "2026-12-21")).toBe(false);
    expect(isClosedOn(rule, "2026-12-28")).toBe(true);
  });
  it("매달 마지막", () => {
    const rule = { days: [2], last: true };
    expect(isClosedOn(rule, "2026-12-29")).toBe(true);
    expect(isClosedOn(rule, "2026-12-22")).toBe(false);
  });
  it("명절과 달 단위로 쉬는 곳", () => {
    const day = { days: [], holidays: ["newyear" as const, "seollal" as const, "chuseok" as const] };
    expect(isClosedOn(day, "2027-01-01")).toBe(true);
    expect(isClosedOn(day, "2027-02-07")).toBe(true);
    expect(isClosedOn(day, "2027-02-06")).toBe(false);
    expect(isClosedOn({ ...day, holidaySpan: true }, "2027-02-06")).toBe(true);
    expect(isClosedOn({ days: [], months: [7, 8] }, "2027-08-01")).toBe(true);
    expect(isClosedOn({ days: [], months: [7, 8] }, "2027-09-01")).toBe(false);
    expect(isClosedOn({ days: [] }, "2027-02-07")).toBe(false);
  });
  it("공휴일이면 여는 곳은 공휴일과 겹친 요일에 연다", () => {
    expect(isClosedOn({ days: [5], openOnHoliday: true }, "2026-12-25")).toBe(false);
    expect(isClosedOn({ days: [5], openOnHoliday: true }, "2026-12-18")).toBe(true);
    expect(isDayOff("2026-12-25")).toBe(true);
    expect(isDayOff("2026-12-24")).toBe(false);
  });
  it("해석하지 못한 원문이 그 요일을 말하는지", () => {
    expect(mentionsDay("화요일~목요일 (성수기 제외)", "2026-12-30")).toBe(true);
    expect(mentionsDay("화요일~목요일 (성수기 제외)", "2026-12-25")).toBe(false);
    expect(mentionsDay("월, 화요일 격주", "2026-12-28")).toBe(true);
    expect(mentionsDay("7월 일부 휴장", "2027-07-05")).toBe(true);
    expect(mentionsDay("시설별 상이", "2026-12-28")).toBe(false);
    expect(mentionsDay(undefined, "2026-12-28")).toBe(false);
  });
  it("규칙이나 날짜를 모르면 쉰다고 하지 않는다", () => {
    expect(isClosedOn(undefined, "2026-12-28")).toBe(false);
    expect(isClosedOn({ days: [1] }, undefined)).toBe(false);
  });
  it("사람이 읽는 말로 적는다", () => {
    expect(closedText({ days: [2, 3] })).toBe("매주 화·수요일 휴무");
    expect(closedText({ days: [1], weeks: [2, 4] })).toBe("매달 둘째·넷째 월요일 휴무");
    expect(closedText({ days: [1], last: true, openOnHoliday: true })).toBe("매달 마지막 월요일 휴무(공휴일이면 열어요)");
    expect(closedText({ days: [] })).toBe("연중무휴");
    expect(closedText({ days: [1], holidays: ["seollal", "chuseok"], holidaySpan: true })).toBe("매주 월요일, 설날·추석 연휴 휴무");
  });
});

describe("해 지는 시각", () => {
  const min = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  it("한여름과 한겨울 서울 — 천문 자료와 5분 안쪽", () => {
    expect(Math.abs(min(sunset("2026-12-21", 37.5665, 126.978)) - min("17:17"))).toBeLessThanOrEqual(5);
    expect(Math.abs(min(sunset("2026-06-21", 37.5665, 126.978)) - min("19:57"))).toBeLessThanOrEqual(5);
  });
  it("동쪽인 부산이 서울보다 먼저 진다 (겨울에는 거의 같다)", () => {
    expect(min(sunset("2026-06-21", 35.18, 129.08))).toBeLessThan(min(sunset("2026-06-21", 37.57, 126.98)));
  });
});
