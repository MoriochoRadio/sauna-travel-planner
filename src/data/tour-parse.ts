// TourAPI 원문(여는 시간·쉬는 날·요금)을 코스 계산에 쓸 값으로 바꾸는 순수 함수.
// 뜻이 하나로 정해질 때만 값을 돌려준다. 조금이라도 애매하면 undefined → 화면은 원문을 그대로 보여 준다.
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

// ── 여는 시간 ──
export interface Hours { opensAt: string; closesAt: string } // "06:00"~"21:00". 자정을 넘기면 closesAt ≤ opensAt, 24시간은 00:00~24:00
export interface ParsedHours { weekday?: Hours; weekend?: Hours } // 평일 월~금, 주말 토·일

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
const NEUTRAL = /이용\s*시간|이용시간|영업\s*시간|운영\s*시간|개장\s*시간|개방\s*시간|매일|연중무휴|연중|무휴|운영|영업|[\s:：.,/·*※■●○\-[\]【】]/g;
const VARIES = /하절기|동절기|춘추|여름|겨울|봄|가을|성수기|비수기|계절|시즌|\d\s*월|변동|상이|다름|다를|격주|예약|문의/;

/** 매일 같거나 평일·주말로만 나뉘는 시간표만 해석한다. */
export function parseHours(raw: string | undefined): ParsedHours | undefined {
  const text = cleanText(raw);
  if (!text || VARIES.test(text)) return undefined;
  // 마지막 입장·준비 시간은 여닫는 시간이 아니므로 줄·괄호째 걷어낸다
  const SIDE = /입장\s*마감|마지막\s*(?:입장|주문)|매표|발권|라스트\s*오더|주문\s*마감|브레이크|준비\s*시간|쉬는\s*시간|휴게\s*시간|L\.?\s*O/i;
  const body = text
    .replace(/[([（][^)\]）]*[)\]）]/g, (m) => (SIDE.test(m) ? " " : m))
    .split(/\n|\s\/\s|(?<=\d)\s*\/\s*(?=[가-힣])/)
    .map((l) => l.trim()).filter((l) => l && !(SIDE.test(l) && !/영업|운영|이용\s*시간/.test(l)));
  const out: ParsedHours = {};
  for (const line of body) {
    if (SIDE.test(line)) return undefined;
    const ranges = [...line.matchAll(RANGE)].filter((m) => /[~\-–—∼〜]|부터/.test(m[0]));
    let hours: Hours | undefined;
    let rest = line;
    if (ranges.length === 0) {
      if (!/24\s*시간/.test(line)) { if (line.replace(NEUTRAL, "").length === 0) continue; return undefined; }
      hours = { opensAt: "00:00", closesAt: "24:00" };
      rest = line.replace(/24\s*시간/, "");
    } else if (ranges.length === 1) {
      const m = ranges[0];
      const opensAt = toHm(m[1], m[2], m[3], m[4]);
      const closesAt = toHm(m[6], m[7], m[8], m[9]);
      if (!opensAt || !closesAt || opensAt === "24:00") return undefined;
      const overnight = Boolean(m[5]) || /새벽/.test(m[6] ?? "");
      if (closesAt <= opensAt && !overnight) return undefined; // "9:00~6:00"처럼 오전·오후가 빠진 표기일 수 있다
      if (closesAt > opensAt && m[5]) return undefined;        // 24시간을 넘는 표기
      hours = { opensAt, closesAt };
      rest = line.replace(m[0], "");
    } else return undefined; // 한 줄에 시간이 둘 이상이면 시설별 시간일 수 있다
    const label = rest.replace(/[()（）]/g, "").replace(NEUTRAL, "");
    let targets: ("weekday" | "weekend")[];
    if (label === "") targets = ["weekday", "weekend"];
    else if (/^(?:평일|주중|월~?금|월요일~금요일)$/.test(label)) targets = ["weekday"];
    else if (/^(?:주말|토일|토,일|토요일일요일|토~일)(?:및?공휴일)?$|^주말공휴일$/.test(label)) targets = ["weekend"];
    else return undefined; // 모르는 말이 붙어 있으면(예: 찜질방, 수영장) 해석하지 않는다
    for (const t of targets) {
      if (out[t] && (out[t].opensAt !== hours.opensAt || out[t].closesAt !== hours.closesAt)) return undefined;
      out[t] = hours;
    }
  }
  return out.weekday || out.weekend ? out : undefined;
}

// ── 쉬는 날 ──
export interface ParsedClosed {
  days: number[];          // 0=일 … 6=토. 연중무휴면 []
  weeks?: number[];        // 매월 몇째 주인지. 없으면 매주
  last?: boolean;          // 매월 마지막 주
  openOnHoliday?: boolean; // 공휴일과 겹치면 연다
  holidays?: string[];     // 함께 적힌 명절·기념일 (원문 표현)
}
const DAY = "일월화수목금토";
const ORD: Record<string, number> = { 첫: 1, 첫째: 1, 둘째: 2, 셋째: 3, 넷째: 4, 다섯째: 5, "1": 1, "2": 2, "3": 3, "4": 4, "5": 5 };

export function parseClosed(raw: string | undefined): ParsedClosed | undefined {
  let t = cleanText(raw).replace(/\n/g, ", ");
  if (!t) return undefined;
  if (/격주|부정기|비정기|계절|동절기|하절기|\d\s*월(?!\s*1\s*일)|변동|상이|문의|시설별/.test(t.replace(/1\s*월\s*1\s*일/g, ""))) return undefined;
  const out: ParsedClosed = { days: [] };
  const eat = (re: RegExp) => { const m = t.match(re); if (m) t = t.replace(m[0], " "); return m; };

  // 공휴일과 겹칠 때: "(공휴일인 경우 정상 영업)"은 연다. "다음 날 휴무"로 밀리는 규칙은 날짜를 옮기므로 해석하지 않는다
  if (/(?:다음|익)\s*(?:날|일|평일)/.test(t)) return undefined;
  if (eat(/[(（]?\s*(?:단\s*,?\s*)?(?:월요일이\s*)?공휴일(?:인|일|과\s*겹칠)?\s*(?:경우|때|시|에는|은)?\s*(?:에는|는)?\s*(?:정상\s*)?(?:영업|운영|개장|개관)\s*(?:함|합니다)?\s*[)）]?/)) out.openOnHoliday = true;

  const holidays: string[] = [];
  for (const re of [/1\s*월\s*1\s*일/, /신정/, /(?:설날?|구정)(?:\s*(?:연휴|당일|전날))?/, /추석(?:\s*(?:연휴|당일|전날))?/, /명절(?:\s*(?:연휴|당일))?/]) {
    const m = eat(re);
    if (m) holidays.push(m[0].replace(/\s+/g, " ").trim());
  }

  const always = Boolean(eat(/연중\s*무휴/) ?? eat(/^\s*(?:무휴|없음)\s*$/));

  const last = eat(/마지막\s*(?:째)?\s*주?/);
  const ordRe = /(첫째|둘째|셋째|넷째|다섯째|첫|[1-5](?=\s*(?:[,·.]\s*[1-5]\s*)*(?:째|주|번째)))\s*(?:번째|째)?\s*주?/g;
  const weeks = [...t.matchAll(ordRe)].map((m) => ORD[m[1]]);
  t = t.replace(ordRe, " ");

  const days = new Set<number>();
  t = t.replace(/([일월화수목금토])\s*요일/g, (_, d: string) => { days.add(DAY.indexOf(d)); return " "; });
  if (days.size) {
    // "월, 화요일"의 앞 글자
    t = t.replace(/(^|[\s,·/])([월화수목금토일])(?=[\s,·/]|$)/g, (_, p: string, d: string) => { days.add(DAY.indexOf(d)); return p; });
  }
  // 남은 말이 있으면 모르는 조건이 있다는 뜻
  if (t.replace(/매주|매월|매달|정기|휴무일?|휴관일?|휴장일?|휴일|휴업|쉼|및|과|와|당일|[\s,·./:()（）~\-※*]/g, "")) return undefined;

  if (always && (days.size || weeks.length || last)) return undefined;
  if (!always && !days.size && !holidays.length) return undefined;
  if ((weeks.length || last) && !days.size) return undefined;
  if (weeks.length && days.size > 1) return undefined; // "첫째 월요일, 셋째 화요일"은 짝을 알 수 없다
  out.days = [...days].sort();
  if (weeks.length) out.weeks = [...new Set(weeks)].sort();
  if (last) out.last = true;
  if (holidays.length) out.holidays = holidays;
  return out;
}

// ── 요금 ──
export interface ParsedFee { weekday: number; weekend: number } // 어른 1명, 원

const amounts = (s: string) => [...s.matchAll(/(\d{1,3}(?:,\d{3})+|\d+)\s*(천|만)?\s*원/g)]
  .map((m) => Number(m[1].replace(/,/g, "")) * (m[2] === "천" ? 1_000 : m[2] === "만" ? 10_000 : 1));

/** 어른 요금이 하나로(또는 평일·주말로) 정해질 때만. 사우나·찜질방 요금이 따로면 해석하지 않는다. */
export function parseFee(raw: string | undefined): ParsedFee | undefined {
  const text = cleanText(raw);
  if (!text) return undefined;
  if (/^(?:입장료\s*)?(?:무료|없음)\.?$/.test(text)) return /무료/.test(text) ? { weekday: 0, weekend: 0 } : undefined;
  if (/성수기|비수기|하절기|동절기|상이|변동|문의|부터|~\s*\d|이상\s*\d|야간|조조|회원|패키지|객실|투숙|상품/.test(text)) return undefined;
  const ADULT = /어른|성인|대인|일반/;
  const CHILD = /어린이|소인|아동|유아|청소년|경로|군인|장애인|학생|단체|국가유공자|지역\s*주민|군민|시민|구민/;
  const OTHER = /찜질|수영|워터|풀|대여|수건|찜질복|가족탕|노천|세신|마사지|락커|주차|보증금/;
  // 줄·쉼표·슬래시로 나눈 조각마다: 앞에 나온 평일·주말 표시는 다음 표시가 나올 때까지 이어진다
  const parts = text.replace(/(\d),(\d{3})/g, "$1$2").split(/\n|[,/|]|(?<=원)\s+/).map((s) => s.trim()).filter(Boolean);
  type When = "weekday" | "weekend" | null;
  let when: When = null as When;
  const found: { when: When; won: number; adult: boolean }[] = [];
  for (const p of parts) {
    const wd = /평일|주중/.test(p), we = /주말|공휴일|토요일|일요일/.test(p);
    if (wd && we) return undefined;
    if (wd) when = "weekday";
    if (we) when = "weekend";
    if (OTHER.test(p)) return undefined;
    const won = amounts(p);
    if (won.length > 1) return undefined;
    if (won.length === 0 || (CHILD.test(p) && !ADULT.test(p))) continue;
    if (CHILD.test(p)) return undefined; // "성인·청소년"은 드물고, "일반 어린이" 같은 말과 섞인다
    found.push({ when, won: won[0], adult: ADULT.test(p) });
  }
  const list = found.some((f) => f.adult) ? found.filter((f) => f.adult) : found;
  const one = (w: When) => { const v = new Set(list.filter((f) => f.when === w).map((f) => f.won)); return v.size === 1 ? [...v][0] : v.size ? NaN : undefined; };
  const any = one(null), weekday = one("weekday"), weekend = one("weekend");
  if ([any, weekday, weekend].some((v) => Number.isNaN(v))) return undefined;
  if (any !== undefined) return weekday === undefined && weekend === undefined ? { weekday: any, weekend: any } : undefined;
  return weekday !== undefined && weekend !== undefined ? { weekday, weekend } : undefined;
}
