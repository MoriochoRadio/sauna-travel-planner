import type { Fee, OpenHours, Place } from "@/data/schema";
import { dayOfWeek, isClosedOn, isDayOff, isHoliday, mentionsDay } from "./calendar";

/**
 * 그 날짜, 그 시각에 가도 되는지. 확인된 것만 말한다.
 *
 *  open        여는 시간과 쉬는 날이 모두 확인됐고, 있을 시간 내내 열려 있다
 *  unknown     여는 시간이나 쉬는 날을 확인하지 못했다 → 화면에 "확인 필요"
 *  maybeClosed 쉬는 날 원문이 그 요일을 말하는데 뜻을 하나로 정하지 못했다
 *  notOpen     확인된 여는 시간 밖이다
 *  closed      쉬는 날이다
 */
export type Visit = "open" | "unknown" | "maybeClosed" | "notOpen" | "closed";

const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));

type Span = NonNullable<OpenHours["weekday"]>;

const same = (a: Span, b: Span) => a.opensAt === b.opensAt && a.closesAt === b.closesAt;

/** 그날의 여는 시간. 평일과 주말이 다른데 날짜를 모르거나 평일 공휴일이면 어느 쪽인지 알 수 없다 */
export function hoursOn(h: OpenHours | undefined, date: string | undefined): Span | undefined {
  if (!h) return undefined;
  if (h.weekday && h.weekend && same(h.weekday, h.weekend)) return h.weekday;
  if (!date) return undefined;
  if ([0, 6].includes(dayOfWeek(date))) return h.weekend;
  return isHoliday(date) ? undefined : h.weekday;
}

export function isAllDay(s: Span): boolean {
  return s.opensAt === "00:00" && s.closesAt === "24:00";
}

/** "06:00~21:00", "24시간", "10:00~다음 날 02:00" */
export function spanText(s: Span): string {
  if (isAllDay(s)) return "24시간";
  return `${s.opensAt}~${toMin(s.closesAt) <= toMin(s.opensAt) ? "다음 날 " : ""}${s.closesAt}`;
}

/** 여는 시간 전체. 평일과 주말이 다르면 둘 다 적는다 */
export function hoursLabel(h: OpenHours): string {
  const { weekday, weekend } = h;
  if (weekday && weekend) return same(weekday, weekend) ? spanText(weekday) : `평일 ${spanText(weekday)}, 주말 ${spanText(weekend)}`;
  return weekday ? `평일 ${spanText(weekday)}` : weekend ? `주말 ${spanText(weekend)}` : "";
}

export function visitOn(p: Place, date: string | undefined, start: string, end: string): Visit {
  if (isClosedOn(p.closed, date)) return "closed";
  if (!p.closed && mentionsDay(p.closedText, date)) return "maybeClosed";
  const span = hoursOn(p.hours, date);
  if (span) {
    const open = toMin(span.opensAt);
    const close = toMin(span.closesAt) <= open ? toMin(span.closesAt) + 1440 : toMin(span.closesAt);
    if (toMin(start) < open || toMin(end) > close) return "notOpen";
  }
  return span && p.closed && date ? "open" : "unknown";
}

/** 무엇을 확인해야 하는지. 모두 확인된 곳이면 undefined */
export function toCheck(p: Place, date: string | undefined): string | undefined {
  const need = [hoursOn(p.hours, date) ? "" : "여는 시간", p.closed ? "" : "쉬는 날"].filter(Boolean);
  return need.length ? `${need.join("·")} 확인 필요` : undefined;
}

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

export function feeLabel(fee: Fee): string {
  return fee.weekday === fee.weekend ? won(fee.weekday) : `평일 ${won(fee.weekday)} · 주말 ${won(fee.weekend)}`;
}

/** 그날 어른 한 명의 값. 날짜를 모르면 비싼 쪽 */
export function feeOn(fee: Fee, date: string | undefined): number {
  if (!date) return Math.max(fee.weekday, fee.weekend);
  return isDayOff(date) ? fee.weekend : fee.weekday;
}
