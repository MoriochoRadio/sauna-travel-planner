import type { ClosedRule } from "@/data/schema";

/**
 * 날짜 계산. 날짜는 어디서나 "YYYY-MM-DD" 글자로 주고받고, 요일은 시간대에 흔들리지 않게 UTC로만 셈한다.
 */
const DOW = ["일", "월", "화", "수", "목", "금", "토"];
const NTH = ["", "첫째", "둘째", "셋째", "넷째", "다섯째"];

export function isDateString(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const parse = (s: string) => new Date(`${s}T00:00:00Z`);

export function addDays(s: string, n: number): string {
  const d = parse(s);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 0=일 … 6=토 */
export function dayOfWeek(s: string): number {
  return parse(s).getUTCDay();
}

/** 한국 시각으로 오늘 */
export function todayInKorea(now: Date = new Date()): string {
  return new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
}

/** 다가오는 토요일. 오늘이 토요일이면 오늘, 일요일이면 다음 토요일 */
export function upcomingSaturday(today: string): string {
  return addDays(today, (6 - dayOfWeek(today) + 7) % 7);
}

/** 12월 26일 (토) */
export function formatDate(s: string): string {
  const d = parse(s);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${DOW[d.getUTCDay()]})`;
}

/** 12.26 토 */
export function formatDateShort(s: string): string {
  const d = parse(s);
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()} ${DOW[d.getUTCDay()]}`;
}

// ── 공휴일 ──
// 음력 명절은 표로 둔다(한국 음력으로 셈한 당일). 표에 없는 해는 명절을 모르는 것으로 본다. 대체공휴일은 넣지 않았다.
const LUNAR: Record<string, { seollal: string; chuseok: string; buddha: string }> = {
  "2026": { seollal: "2026-02-17", chuseok: "2026-09-25", buddha: "2026-05-24" },
  "2027": { seollal: "2027-02-07", chuseok: "2027-09-15", buddha: "2027-05-13" },
  "2028": { seollal: "2028-01-27", chuseok: "2028-10-03", buddha: "2028-05-02" },
  "2029": { seollal: "2029-02-13", chuseok: "2029-09-22", buddha: "2029-05-20" },
  "2030": { seollal: "2030-02-03", chuseok: "2030-09-12", buddha: "2030-05-09" },
};
const FIXED = ["01-01", "03-01", "05-05", "06-06", "08-15", "10-03", "10-09", "12-25"];

const around = (day: string, date: string) => date >= addDays(day, -1) && date <= addDays(day, 1);

export function isHoliday(date: string): boolean {
  if (FIXED.includes(date.slice(5))) return true;
  const l = LUNAR[date.slice(0, 4)];
  return !!l && (date === l.buddha || around(l.seollal, date) || around(l.chuseok, date));
}

/** 토·일요일이나 공휴일 — 주말 요금을 받는 날로 본다 */
export const isDayOff = (date: string): boolean => [0, 6].includes(dayOfWeek(date)) || isHoliday(date);

function onHoliday(rule: ClosedRule, date: string): boolean {
  const l = LUNAR[date.slice(0, 4)];
  return (rule.holidays ?? []).some((h) => {
    if (h === "newyear") return date.slice(5) === "01-01";
    return !!l && (rule.holidaySpan ? around(l[h], date) : l[h] === date);
  });
}

/** 쉬는 날 규칙이 그 날짜에 걸리는지 */
export function isClosedOn(rule: ClosedRule | undefined, date: string | undefined): boolean {
  if (!rule || !date) return false;
  const d = parse(date);
  if (rule.months?.includes(d.getUTCMonth() + 1) || onHoliday(rule, date)) return true;
  if (!rule.days.includes(d.getUTCDay())) return false;
  if (rule.last && parse(addDays(date, 7)).getUTCMonth() === d.getUTCMonth()) return false;
  if (rule.weeks?.length && !rule.weeks.includes(Math.floor((d.getUTCDate() - 1) / 7) + 1)) return false;
  return !(rule.openOnHoliday && isHoliday(date));
}

/**
 * 뜻을 하나로 정하지 못한 쉬는 날 원문이 그 요일을 말하고 있는지. 쉰다고 단정하지 않고 "확인 필요"로 쓴다.
 * 예: "월요일 (단, 7~8월 제외)"는 월요일에 확인이 필요하다.
 */
export function mentionsDay(text: string | undefined, date: string | undefined): boolean {
  if (!text || !date) return false;
  const dow = dayOfWeek(date);
  for (const m of text.matchAll(/([일월화수목금토])(?:요일)?\s*~\s*([일월화수목금토])요일/g)) {
    for (let d = DOW.indexOf(m[1]); ; d = (d + 1) % 7) {
      if (d === dow) return true;
      if (d === DOW.indexOf(m[2])) break;
    }
  }
  if (new RegExp(`${DOW[dow]}요일|(?:^|[\\s,·/(])${DOW[dow]}(?=\\s*[,·/])`).test(text)) return true;
  if ((dow === 0 || dow === 6) && /주말/.test(text)) return true;
  const month = Number(date.slice(5, 7));
  if (new RegExp(`(?<!\\d)${month}\\s*월(?!\\s*\\d)`).test(text)) return true;
  return /명절|연휴|공휴일/.test(text) && isHoliday(date);
}

const HOLIDAY_NAME = { newyear: "1월 1일", seollal: "설날", chuseok: "추석" } as const;

/** "매주 화·수요일 휴무", "매달 마지막 월요일 휴무", "연중무휴" */
export function closedText(rule: ClosedRule): string {
  const parts: string[] = [];
  if (rule.months?.length) parts.push(`${rule.months.map((m) => `${m}월`).join("·")}`);
  if (rule.days.length) {
    const days = `${rule.days.map((d) => DOW[d]).join("·")}요일`;
    parts.push(rule.last ? `매달 마지막 ${days}` : rule.weeks?.length ? `매달 ${rule.weeks.map((w) => NTH[w]).join("·")} ${days}` : `매주 ${days}`);
  }
  if (rule.holidays?.length) parts.push(`${rule.holidays.map((h) => HOLIDAY_NAME[h]).join("·")}${rule.holidaySpan ? " 연휴" : ""}`);
  if (!parts.length) return "연중무휴";
  return `${parts.join(", ")} 휴무${rule.openOnHoliday ? "(공휴일이면 열어요)" : ""}`;
}

/**
 * 해 지는 시각(한국 시각, "17:19"). 미국 해양대기청(NOAA)의 간이식이라 실제와 몇 분 차이가 난다.
 */
export function sunset(date: string, lat: number, lng: number): string {
  const d = parse(date);
  const start = Date.UTC(d.getUTCFullYear(), 0, 1);
  const n = Math.round((d.getTime() - start) / 86_400_000) + 1;
  const g = ((2 * Math.PI) / 365) * (n - 1 + 0.25);
  const eq =
    229.18 *
    (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl =
    0.006918 -
    0.399912 * Math.cos(g) +
    0.070257 * Math.sin(g) -
    0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) -
    0.002697 * Math.cos(3 * g) +
    0.00148 * Math.sin(3 * g);
  const rad = Math.PI / 180;
  const ha =
    Math.acos(Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(decl)) - Math.tan(lat * rad) * Math.tan(decl)) / rad;
  const min = Math.round(720 - 4 * (lng - ha) - eq + 9 * 60) % 1440;
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}
