// TourAPI 원문(여는 시간·쉬는 날·요금)을 코스 계산에 쓸 값으로 바꾸는 순수 함수.
// 뜻이 하나로 정해질 때만 값을 돌려준다. 조금이라도 애매하면 undefined → 화면은 원문을 그대로 보여 준다.
//
// 원문은 "[사우나]- 평일 06:00~21:00- 주말 …[찜질방]- …※ 안내"처럼 시설별 묶음이 줄바꿈 없이 이어지는 일이 많다.
// 그래서 먼저 묶음·항목·안내 문장으로 나누고(blocks), 탕에 해당하는 묶음 하나가 정해질 때만 읽는다.
import type { TourBath, TourPlace } from "./tour-raw";

const ENTITY: Record<string, string> = { "&nbsp;": " ", "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": "\"", "&#39;": "'", "&middot;": "·" };

/** 태그를 걷어낸 표시용 원문. <br>은 줄바꿈으로 남긴다. */
export function cleanText(raw: string | undefined): string {
  return (raw ?? "")
    .replace(/\s*\r?\n\s*/g, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(?:nbsp|amp|lt|gt|quot|middot|#39);/g, (m) => ENTITY[m])
    .split("\n").map((l) => l.replace(/[ \t\u00a0]+/g, " ").trim()).filter(Boolean).join("\n");
}

// ── 필드 찾기 (관광타입마다 이름이 다르다) ──
const INTRO_FIELD: Record<string, { hours?: string; closed?: string; fee?: string; contact?: string }> = {
  "12": { hours: "usetime", closed: "restdate", contact: "infocenter" },
  "14": { hours: "usetimeculture", closed: "restdateculture", fee: "usefee", contact: "infocenterculture" },
  "28": { hours: "usetimeleports", closed: "restdateleports", fee: "usefeeleports", contact: "infocenterleports" },
  "32": { contact: "infocenterlodging" },
  "38": { hours: "opentime", closed: "restdateshopping", contact: "infocentershopping" },
  "39": { hours: "opentimefood", closed: "restdatefood", contact: "infocenterfood" },
};
const FEE_NAME = /^(?:입장료|관람료|시설이용료|이용요금|이용료|요금)$/;

export interface TourText { hours?: string; closed?: string; fee?: string; tel?: string; homepage?: string }

/** 화면에 그대로 보여 줄 원문 (없으면 undefined) */
export function tourText(place: TourPlace & Partial<Pick<TourBath, "info" | "homepage">>): TourText {
  const f = INTRO_FIELD[place.contenttypeid] ?? {};
  const intro = (k: string | undefined) => (k ? cleanText(place.intro?.[k]) || undefined : undefined);
  const info = (place.info ?? [])
    .filter((i) => FEE_NAME.test(cleanText(i.infoname).replace(/\s/g, "")))
    .map((i) => cleanText(i.infotext)).filter(Boolean).join("\n");
  return {
    hours: intro(f.hours),
    closed: intro(f.closed),
    fee: info || intro(f.fee),
    tel: parseTel(place.tel) ?? parseTel(intro(f.contact)),
    homepage: parseHomepage(place.homepage),
  };
}

export function parseTel(raw: string | undefined): string | undefined {
  return cleanText(raw).match(/(?<![\d-])(?:0\d{1,3}-\d{3,4}-\d{4}|1\d{3}-\d{4})(?![\d-])/)?.[0];
}

export function parseHomepage(raw: string | undefined): string | undefined {
  const url = raw?.match(/href\s*=\s*["']\s*([^"']+?)\s*["']/i)?.[1] ?? cleanText(raw).match(/https?:\/\/\S+/)?.[0];
  if (!url || !/^https?:\/\//i.test(url)) return undefined;
  try { return new URL(url.replace(/&amp;/g, "&")).href; } catch { return undefined; }
}

// ── 원문을 묶음·항목·안내로 나누기 ──
interface Block { head: string; lines: string[] }

/** "[묶음]", "- 항목", "※ 안내"를 기준으로 나눈다. 안내 문장은 따로 모은다. */
function blocks(text: string): { blocks: Block[]; notes: string[] } {
  const lines = text
    .replace(/\s*※\s*/g, "\n※")
    .replace(/\s*(\[[^\]]*\])\s*/g, "\n$1\n")
    // 항목 앞의 "- ". 시간·금액의 범위 표시("06:00-21:00", "4-7세")와 헷갈리지 않게 뒤에 글자가 오는 것만 본다
    .replace(/(^|[^\n])-\s*(?=[가-힣(])/g, "$1\n")
    .split("\n").map((l) => l.trim().replace(/^[-·•*■●○]\s*(?=\S)/, "").trim()).filter(Boolean);
  const out: Block[] = [{ head: "", lines: [] }];
  const notes: string[] = [];
  for (const l of lines) {
    if (l.startsWith("※")) notes.push(l.slice(1).trim());
    else if (/^\[[^\]]*\]$/.test(l)) out.push({ head: l.slice(1, -1).trim(), lines: [] });
    else out[out.length - 1].lines.push(l);
  }
  return { blocks: out.filter((b) => b.lines.length), notes };
}

type When = "weekday" | "weekend" | null;
const WEEKDAY = /평일|주중|월요일\s*~\s*금요일|월\s*~\s*금/g;
const WEEKEND = /주말|(?:법정\s*)?공휴일|토요일\s*[,~]\s*일요일|토\s*[,~]\s*일/g;
/** 말 속의 평일·주말 표시를 떼어 낸다. 둘 다 있으면 null(매일) */
function takeWhen(s: string): { when: When; rest: string } {
  const wd = s.search(WEEKDAY) >= 0, we = s.search(WEEKEND) >= 0;
  const rest = wd || we ? s.replace(WEEKDAY, " ").replace(WEEKEND, " ").replace(/\s+및\s+|\/|·/g, " ") : s;
  return { when: wd && !we ? "weekday" : we && !wd ? "weekend" : null, rest: rest.replace(/\s+/g, " ").trim() };
}

/**
 * 시설 이름이 탕을 가리키는 정도. 여러 시설이 함께 적혀 있으면 앞의 것을 쓴다.
 *  1 온천·사우나·목욕탕  2 스파  3 찜질방·한증막·해수찜   0 탕이 아니거나 모르는 말
 */
function facility(raw: string): number {
  const s = raw.replace(/[([（][^)\]）]*[)\]）]/g, "").replace(/[\s,/·]|이용권|이용료|시설|일일|1일|실내|주간|이용/g, "");
  if (/^(?:대?온천(?:장|탕|욕|사우나)?|사우나|대중탕|대욕장|목욕탕?|해수탕|온천탕찜질방|온천찜질방)+$/.test(s)) return 1;
  if (/^스파$/.test(s)) return 2;
  if (/^(?:불가마)?(?:찜질방?|찜질스파|한증막|해수찜|숯가마)+$/.test(s)) return 3;
  return 0;
}

/** 이름 붙은 묶음 가운데 탕 하나를 고른다. 사우나와 스파가 따로 있으면 어느 쪽인지 알 수 없다. */
function pickFacility(names: string[]): string | undefined {
  const ranked = [...new Set(names)].map((n) => ({ n, rank: facility(n) })).filter((x) => x.rank > 0);
  if (!ranked.length) return undefined;
  const best = Math.min(...ranked.map((x) => x.rank));
  const top = ranked.filter((x) => x.rank === best);
  if (top.length > 1) return undefined;
  if (best === 1 && !/온천|해수탕|대중탕|목욕/.test(top[0].n) && ranked.some((x) => x.rank === 2)) return undefined;
  return top[0].n;
}
const shortName = (s: string) => s.replace(/[([（][^)\]）]*[)\]）]/g, "").replace(/이용권|이용료|일일|\s+(?:주간|평일|주말)/g, "").trim();

// ── 여는 시간 ──
export interface Hours { opensAt: string; closesAt: string } // "06:00"~"21:00". 자정을 넘기면 closesAt ≤ opensAt, 24시간은 00:00~24:00
/** 평일 월~금, 주말 토·일. of는 여러 시설 가운데 어느 시설의 값인지(원문 표현) */
export interface ParsedHours { weekday?: Hours; weekend?: Hours; of?: string }

const TIME = String.raw`(?:(오전|오후|낮|밤|새벽|저녁|아침|AM|PM)\s*)?(\d{1,2})(?:\s*:\s*(\d{2})|\s*시(?:\s*(\d{1,2})\s*분)?)`;
const RANGE = new RegExp(String.raw`${TIME}\s*(?:부터\s*)?(?:~|-|–|—|∼|〜)?\s*(익일|다음\s*날|다음날)?\s*${TIME}\s*(?:까지)?`, "gi");

function toHm(ampm: string | undefined, h: string, m1: string | undefined, m2: string | undefined): string | undefined {
  let hour = Number(h);
  const min = Number(m1 ?? m2 ?? 0);
  const pm = /오후|저녁|밤|낮|PM/i.test(ampm ?? "");
  if (ampm && hour > 12) { if (!pm) return undefined; } // "오전 15시"는 믿지 않는다
  else if (pm && hour < 12) hour += 12;
  else if (/오전|새벽|아침|AM/i.test(ampm ?? "") && hour === 12) hour = 0;
  if (/밤/.test(ampm ?? "") && Number(h) === 12) hour = 24;
  if (hour > 24 || min > 59 || (hour === 24 && min > 0)) return undefined;
  return `${String(hour).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

// 시간 앞뒤에 있어도 뜻이 바뀌지 않는 말
const NEUTRAL = /이용\s*시간|영업\s*시간|운영\s*시간|개장\s*시간|개방\s*시간|매일|연중무휴|기본|운영|영업|이용|[\s:：.,/·*()（）]/g;
const SEASON = /하절기|동절기|춘추|여름|겨울|봄|가을|성수기|비수기|계절|시즌|시기|기간|\d\s*월|\d+\/\d+/;
const VARIES = /상이|다름|다를|격주|예약|문의/;
// 마지막 입장·준비 시간은 여닫는 시간이 아니다
const SIDE = /입장\s*마감|이용\s*마감|운영\s*마감|마지막\s*(?:입장|주문)|매표|발권|라스트\s*오더|주문\s*마감|브레이크|준비\s*(?:시간|기간)|쉬는\s*시간|휴게\s*시간|L\.?\s*O/i;

/** 매일 같거나 평일·주말로만 나뉘는 시간표만 해석한다. 여러 시설이 적혀 있으면 탕의 시간만 읽는다. */
export function parseHours(raw: string | undefined): ParsedHours | undefined {
  const text = cleanText(raw).replace(/(\d)\s*[∼〜]\s*(\d)/g, "$1~$2");
  if (!text) return undefined;
  const { blocks: all, notes } = blocks(text);
  const entries: { name: string; when: When; hours?: Hours }[] = [];

  for (const b of all) {
    const bh = takeWhen(b.head);
    for (const line0 of b.lines) {
      const line = line0.replace(/[(（][^)）]*[)）]/g, (m) => (SIDE.test(m) ? " " : m));
      // "평일 … / 주말 …"은 두 항목이다. "점심 / 저녁"처럼 끊지 않게 숫자 뒤의 빗금만 본다
      const parts = line.split(/(?<=\d|시간|시)\s*[/,]\s*(?=[가-힣(])/).map((x) => x.trim()).filter(Boolean);
      // 주간과 야간이 이어지면 하루 종일이다
      const dayNight = line.match(/주간\s*(\d{2}:\d{2})\s*~\s*(\d{2}:\d{2}).*야간\s*(\d{2}:\d{2})\s*~\s*(\d{2}:\d{2})/);
      if (dayNight && dayNight[1] === dayNight[4] && dayNight[2] === dayNight[3]) {
        entries.push({ name: bh.rest, when: bh.when, hours: { opensAt: "00:00", closesAt: "24:00" } });
        continue;
      }
      for (const part of parts) {
        const ranges = [...part.matchAll(RANGE)].filter((m) => /[~\-–—]|부터/.test(m[0]));
        if (SIDE.test(part)) {
          if (ranges.length && /영업|운영\s*시간|이용\s*시간/.test(part)) return undefined;
          continue;
        }
        let hours: Hours | undefined;
        let rest = part;
        if (ranges.length === 1) {
          const m = ranges[0];
          const opensAt = toHm(m[1], m[2], m[3], m[4]);
          const closesAt = toHm(m[6], m[7], m[8], m[9]);
          const overnight = Boolean(m[5]) || /새벽/.test(m[6] ?? "");
          // "9:00~6:00"처럼 오전·오후가 빠졌거나 24시간을 넘는 표기는 읽지 않는다
          if (opensAt && closesAt && opensAt !== "24:00" && (closesAt > opensAt ? !m[5] : overnight)) hours = { opensAt, closesAt };
          rest = part.replace(m[0], " ");
        } else if (ranges.length === 0 && /24\s*시간/.test(part)) {
          hours = { opensAt: "00:00", closesAt: "24:00" };
          rest = part.replace(/24\s*시간/, " ");
        }
        if (SEASON.test(rest) || SEASON.test(b.head) || VARIES.test(rest)) hours = undefined;
        const w = takeWhen(rest);
        const own = w.rest.replace(NEUTRAL, "") ? w.rest.replace(/매일|:|：/g, " ").trim() : "";
        // "매일(찜질방)"처럼 괄호 안에만 이름이 있는 경우
        const name = own.replace(/^[(（]([^)）]*)[)）]$/, "$1").trim() || bh.rest.replace(/연중무휴/, "").trim();
        entries.push({ name, when: w.when ?? bh.when, hours });
      }
    }
  }
  // 주간만 24시간의 절반일 수 있다: "주간 05:00~20:30 / 야간 20:30~05:00"이 줄로 나뉜 경우
  const day = entries.find((e) => e.name === "주간"), night = entries.find((e) => e.name === "야간");
  if (day || night) return dayAndNight(raw) ? { weekday: { opensAt: "00:00", closesAt: "24:00" }, weekend: { opensAt: "00:00", closesAt: "24:00" } } : undefined;

  const names = entries.map((e) => e.name).filter(Boolean);
  const base = entries.filter((e) => !e.name);
  const pick = base.length ? "" : pickFacility(names);
  if (pick === undefined) return undefined;
  const mine = entries.filter((e) => e.name === pick);
  // "이용시간은 변동될 수 있으므로 …"는 어디에나 붙는 안내라 넘기고, 철마다·시설마다 다르다는 말은 넘기지 않는다
  for (const n of notes) {
    if (/금액|요금|가격/.test(n)) continue;
    if (/(?:휴무|휴장|휴관)/.test(n) && !/공휴일/.test(n)) return undefined;
    if (/상이|다르|다를|다름/.test(n) && (SEASON.test(n) || !pick)) return undefined;
    if (SEASON.test(n) && !/변동/.test(n)) return undefined;
  }
  const out: ParsedHours = {};
  for (const e of mine) {
    if (!e.hours) return undefined;
    for (const t of e.when ? [e.when] : (["weekday", "weekend"] as const)) {
      if (out[t] && (out[t].opensAt !== e.hours.opensAt || out[t].closesAt !== e.hours.closesAt)) return undefined;
      out[t] = e.hours;
    }
  }
  if (!out.weekday && !out.weekend) return undefined;
  if (pick && new Set(names).size > 1) out.of = shortName(pick);
  return out;
}

function dayAndNight(raw: string | undefined): boolean {
  const m = cleanText(raw).replace(/\s+/g, " ").match(/주간\s*(\d{2}:\d{2})\s*~\s*(\d{2}:\d{2})\D*야간\s*(\d{2}:\d{2})\s*~\s*(\d{2}:\d{2})\s*\)?$/);
  return !!m && m[1] === m[4] && m[2] === m[3];
}

// ── 쉬는 날 ──
export type Holiday = "newyear" | "seollal" | "chuseok";
export interface ParsedClosed {
  days: number[];          // 0=일 … 6=토. 연중무휴면 []
  weeks?: number[];        // 매월 몇째 주인지. 없으면 매주
  last?: boolean;          // 매월 마지막 주
  openOnHoliday?: boolean; // 공휴일과 겹치면 연다
  holidays?: Holiday[];    // 함께 쉬는 명절 (newyear = 1월 1일)
  holidaySpan?: boolean;   // 명절 당일만이 아니라 연휴 내내
  months?: number[];       // 통째로 쉬는 달
}
const DAY = "일월화수목금토";
const ORD: Record<string, number> = { 첫: 1, 첫째: 1, 둘째: 2, 두: 2, 셋째: 3, 세: 3, 넷째: 4, 네: 4, 다섯째: 5, 다섯: 5, "1": 1, "2": 2, "3": 3, "4": 4, "5": 5 };

export function parseClosed(raw: string | undefined): ParsedClosed | undefined {
  const { blocks: all, notes } = blocks(cleanText(raw));
  // 안내에 다른 휴무가 적혀 있으면 묶음만 읽어서는 틀린다
  if (notes.some((n) => /휴무|휴장|휴관|휴업|쉬|상이|비정기|부정기|\d\s*월/.test(n) && !/공휴일/.test(n))) return undefined;
  if (!all.length) return undefined;
  let mine = all;
  if (all.some((b) => b.head)) {
    if (all.some((b) => !b.head)) return undefined;
    const pick = pickFacility(all.map((b) => b.head));
    if (!pick) return undefined;
    mine = all.filter((b) => b.head === pick);
  }
  let t = [...mine.flatMap((b) => b.lines), ...notes.filter((n) => /공휴일/.test(n)).map((n) => `(${n})`)].join(", ");
  const span = t.match(/^\s*(\d{1,2})\s*월\s*~\s*(\d{1,2})\s*월\s*(?:휴무|휴장)?\s*$/);
  if (span) {
    const [a, b] = [Number(span[1]), Number(span[2])];
    return a >= 1 && a < b && b <= 12 ? { days: [], months: Array.from({ length: b - a + 1 }, (_, i) => a + i) } : undefined;
  }
  if (/격주|부정기|비정기|계절|동절기|하절기|\d\s*월(?!\s*1\s*일)|변동|상이|문의|시설별/.test(t.replace(/1\s*월\s*1\s*일/g, ""))) return undefined;
  const out: ParsedClosed = { days: [] };
  const eat = (re: RegExp) => { const m = t.match(re); if (m) t = t.replace(m[0], " "); return m; };

  // 공휴일과 겹칠 때: "(공휴일인 경우 정상 영업)"은 연다. "다음 날 휴무"로 밀리는 규칙은 날짜를 옮기므로 해석하지 않는다
  if (/(?:다음|익)\s*(?:날|일|평일)/.test(t)) return undefined;
  if (eat(/[(（]?\s*(?:단\s*,?\s*)?(?:[일월화수목금토]요일이\s*)?(?:법정\s*)?공휴일(?:인|일|과\s*겹칠)?\s*(?:경우|때|시|에는|은)?\s*(?:에는|는)?\s*(?:정상\s*)?(?:영업|운영|개장|개관)\s*(?:함|합니다)?\s*[)）]?/)
    || eat(/[(（]\s*(?:법정\s*)?공휴일\s*제외\s*[)）]/)) out.openOnHoliday = true;
  eat(/[(（]\s*한\s*달\s*(?:에\s*)?\d\s*번\s*[)）]/);

  const holidays = new Set<Holiday>();
  if (eat(/1\s*월\s*1\s*일|신정/)) holidays.add("newyear");
  if (/연휴/.test(t)) out.holidaySpan = true;
  const both = eat(/명절/);
  if (eat(/설날|설(?=[\s·,/]|$|\s*(?:연휴|당일))|구정/) || both) holidays.add("seollal");
  if (eat(/추석/) || both) holidays.add("chuseok");
  if (holidays.has("seollal") || holidays.has("chuseok")) t = t.replace(/연휴|당일/g, " ");
  else if (out.holidaySpan) return undefined; // 무슨 연휴인지 모른다

  const always = Boolean(eat(/연중\s*무휴/) ?? eat(/^\s*(?:무휴|없음)\s*$/));

  const last = eat(/마지막\s*(?:째)?\s*주?/);
  const ordRe = /(첫째|둘째|셋째|넷째|다섯째|첫|(?:두|세|네|다섯)(?=\s*번째)|[1-5](?=\s*(?:[,·.]\s*[1-5]\s*)*(?:째|주|번째)))\s*(?:번째|째)?\s*주?/g;
  const weeks = [...t.matchAll(ordRe)].map((m) => ORD[m[1]]);
  t = t.replace(ordRe, " ");

  const days = new Set<number>();
  t = t.replace(/([일월화수목금토])\s*요일\s*~\s*([일월화수목금토])\s*요일/g, (_, a: string, b: string) => {
    for (let d = DAY.indexOf(a); ; d = (d + 1) % 7) { days.add(d); if (d === DAY.indexOf(b)) break; }
    return " ";
  });
  t = t.replace(/([일월화수목금토])\s*요일/g, (_, d: string) => { days.add(DAY.indexOf(d)); return " "; });
  if (days.size) {
    // "월, 화요일"의 앞 글자
    t = t.replace(/(^|[\s,·/])([월화수목금토일])(?=[\s,·/]|$)/g, (_, p: string, d: string) => { days.add(DAY.indexOf(d)); return p; });
  } else if (eat(/매주\s*주말/)) { days.add(0); days.add(6); }
  // 남은 말이 있으면 모르는 조건이 있다는 뜻
  if (t.replace(/매주|매월|매달|정기|휴무일?|휴관일?|휴장일?|휴일|휴업|쉼|및|과|와|[\s,·./:()（）\-*]/g, "")) return undefined;

  if (always && (days.size || weeks.length || last || holidays.size)) return undefined;
  if (!always && !days.size && !holidays.size) return undefined;
  if ((weeks.length || last) && !days.size) return undefined;
  if ((weeks.length || last) && days.size > 1) return undefined; // "첫째 월요일, 셋째 화요일"은 짝을 알 수 없다
  if (weeks.length && last) return undefined;
  out.days = [...days].sort();
  if (weeks.length) out.weeks = [...new Set(weeks)].sort();
  if (last) out.last = true;
  if (holidays.size) out.holidays = [...holidays];
  return out;
}

// ── 요금 ──
/** 어른 한 명이 낮에 탕에 들어가는 값(원). of는 여러 시설 가운데 어느 시설의 값인지(원문 표현) */
export interface ParsedFee { weekday: number; weekend: number; of?: string }

const WON = /(?<![\d,])(\d{1,3}(?:,\d{3})+|\d+)\s*(천|만)?\s*원/;
const ADULT = /어른|성인|대인|일반(?!실)/;
// 어른 정가가 아닌 값: 나이·단체·지역·회원 할인, 야간·조조, 빌리는 값
const NOT_BASE = /어린이|소인|아동|유아|학생|청소년|취학|경로|군인|장애|단체|유공자|주민|지역|군민|시민|도민|구민|할인|우대|회원|투숙|다자녀|야간|조조|오후권|쿠폰|정기|대여|수건|찜질복|가운|보증금|주차|추가|개월/;
// 탕 말고 다른 시설의 값
const OTHER = /찜질|수영|워터|풀|가족탕|노천|세신|마사지|헬스|골프|숙박|객실|룸|방갈로|패키지|스파/;

/** 어른 요금이 하나로(또는 평일·주말로) 정해질 때만. 여러 시설이 적혀 있으면 탕의 값만 읽는다. */
export function parseFee(raw: string | undefined): ParsedFee | undefined {
  const text = cleanText(raw);
  if (!text) return undefined;
  if (/^(?:입장료\s*)?무료\.?$/.test(text)) return { weekday: 0, weekend: 0 };
  const { blocks: all, notes } = blocks(text);
  if (notes.some((n) => /1인\s*추가|인원\s*추가|시즌|시기|성수기|비수기|계절/.test(n))) return undefined;

  type Item = { name: string; when: When; won?: number; adult: boolean };
  const items: Item[] = [];
  const names: string[] = [];
  let unknown = false;
  for (const b of all) {
    const bh = takeWhen(b.head);
    // 나이·할인 묶음은 통째로 넘긴다
    if (NOT_BASE.test(bh.rest) && !/주간/.test(bh.rest)) continue;
    const adultHead = /^(?:개인|일반|대인|성인|어른|주간)?$/.test(bh.rest.replace(/[(（].*[)）]/g, "").trim());
    const name = adultHead ? "" : bh.rest;
    if (name) names.push(name);
    if (name && facility(name) === 0) continue; // 다른 시설의 값
    for (const line of b.lines) {
      const parts = line.replace(/(\d),(\d{3})(?!\d)/g, "$1$2").split(/(?<=원|\d{4})\s*[/,|]\s*|(?<=원)\s+(?=[가-힣(])/).map((x) => x.trim()).filter(Boolean);
      let subject = "";
      for (const part of parts) {
        const m = part.match(WON) ?? part.match(/(?<!\d)()()$/) ?? null;
        const won = m?.[1] ? Number(m[1].replace(/,/g, "")) * (m[2] === "천" ? 1_000 : m[2] === "만" ? 10_000 : 1) : bare(part);
        const label0 = part.replace(m?.[1] ? m[0] : /\d{4,6}$/, " ").replace(/^[:：=\s]+|[:：=\s]+$/g, "");
        const w = takeWhen(label0);
        let label = w.rest.replace(/[(（]\s*[)）]/g, "").replace(/[:：=]/g, " ").trim();
        // "찜질스파 평일 23,000원 / 주말 25,000원"의 뒤쪽은 앞과 같은 것의 값이다
        if (!label) label = subject; else if (!subject) subject = label;
        const outside = label.replace(/[(（][^)）]*[)）]/g, "").trim();
        const word = outside || label;
        if (NOT_BASE.test(word) && !/^(?:성인|대인|어른|일반)$/.test(outside)) continue;
        const when = w.when ?? bh.when;
        const adult = ADULT.test(word) || (adultHead && /대인|성인|어른/.test(b.head));
        const what = word.replace(/어른|성인|대인|일반(?!실)|개인|주간|1인|입장료|이용료|요금|[()（）\s·,]/g, "");
        const bad = won === undefined || /~\s*\d/.test(part.replace(/[(（][^)）]*[)）]/g, "")) || (what === "" && /성수기|비수기|시즌/.test(b.head + label));
        if (what && facility(what) === 0) {
          if (OTHER.test(what)) { names.push(what); continue; }
          // 어른 값이 따로 적혀 있으면 모르는 항목은 넘겨도 된다
          if (!adult) { unknown = true; continue; }
          return undefined;
        }
        const of = what && !name ? what : name;
        if (what && !name) names.push(what);
        items.push({ name: of, when, won: bad ? undefined : won, adult });
      }
    }
  }
  const base = items.filter((i) => !i.name);
  const pick = base.length ? "" : pickFacility(names);
  if (pick === undefined) return undefined;
  if (pick && /[+&＆]|\//.test(pick)) return undefined; // 묶음 이용권
  let mine = items.filter((i) => i.name === pick);
  if (mine.some((i) => i.adult)) mine = mine.filter((i) => i.adult);
  else if (unknown) return undefined;
  if (!mine.length || mine.some((i) => i.won === undefined || !Number.isFinite(i.won) || i.won < 1000 || i.won > 200_000)) return undefined;
  const one = (w: When) => { const v = new Set(mine.filter((f) => f.when === w).map((f) => f.won!)); return v.size === 1 ? [...v][0] : v.size ? NaN : undefined; };
  const any = one(null), weekday = one("weekday"), weekend = one("weekend");
  if ([any, weekday, weekend].some((v) => Number.isNaN(v))) return undefined;
  const of = pick && new Set(names).size > 1 ? { of: shortName(pick) } : {};
  if (any !== undefined) return weekday === undefined && weekend === undefined ? { weekday: any, weekend: any, ...of } : undefined;
  return weekday !== undefined && weekend !== undefined ? { weekday, weekend, ...of } : undefined;
}

/** "성인 10,000"처럼 원이 빠진 값. "10,5000원" 같은 오타는 값으로 보지 않는다 */
function bare(part: string): number | undefined {
  const m = part.match(/(?<![\d,])(\d{4,6})$/);
  return m ? Number(m[1]) : undefined;
}
