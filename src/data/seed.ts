import { bathScope, regionOf } from "../../scripts/sync-baths-lib.mjs";
import { tourBaths, tourPlaces } from "./baths.generated";
import { REGION_LABELS, Region, type Place, type RegionData } from "./schema";
import { enrichedPlaces } from "./seed.enriched";
import { findSigungu } from "./sigungu";
import { parseClosed, parseFee, parseHours, tourText } from "./tour-parse";
import type { TourBath, TourPlace } from "./tour-raw";
import { aboutText, facilityTags, isOnsen } from "./tour-text";
import { distanceKm } from "@/lib/places";

/**
 * 전국 장소. 모두 한국관광공사 TourAPI에서 온 것이고, 매주 자동 동기화가 파일을 갈아 끼운다.
 *
 *  - baths.generated.ts  탕과 탕 주변의 식당·볼거리·숙소 (scripts/sync-baths.mjs)
 *  - seed.enriched.ts    지역별 식당·볼거리·숙소 목록 (scripts/sync-tourapi.mjs)
 *
 * 원본이 커서(설명글·요금표 전문) 서버에서만 읽는다. 화면에는 page.tsx가 여기서 만든 값만 넘긴다.
 * 탕마다 주변을 따로 붙이지 않고 좌표 거리로 고르므로, 새 장소가 들어오면 코드 수정 없이 코스에 나온다.
 */

/** 주소의 시군구를 화면용으로: "충청남도 아산시 …" → "충남 아산시" */
function cityOf(region: Region, addr: string): string {
  const gu = addr.trim().split(/\s+/)[1];
  if (region === "gyeongju") return "경북 경주시";
  return region === "sejong" || !gu ? REGION_LABELS[region] : `${REGION_LABELS[region]} ${gu}`;
}

/** 경주는 따로 한 지역으로 다룬다 */
function regionFor(addr: string | undefined): Region | undefined {
  const r = Region.safeParse(regionOf(addr));
  if (!r.success) return undefined;
  return r.data === "gyeongbuk" && /경주시/.test(addr ?? "") ? "gyeongju" : r.data;
}

const round = (v: string | number) => Math.round(Number(v) * 1e4) / 1e4; // 약 10m — 화면에 넘길 때도 같은 값이라 서버와 브라우저의 코스가 같다
const day = (s: string | undefined) => (/^\d{8}/.test(s ?? "") ? `${s!.slice(0, 4)}-${s!.slice(4, 6)}-${s!.slice(6, 8)}` : undefined);
const present = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

/** 원문을 화면용으로 정리한 글과, 뜻이 하나로 정해질 때만 해석한 값 */
function facts(p: TourPlace | TourBath, alwaysOpen: boolean) {
  const t = tourText(p);
  const fee = parseFee(t.fee);
  // 산·바다·거리의 "상시 개방"은 언제 가도 된다는 뜻이다. 탕에 적힌 "상시 영업"은 24시간인지 알 수 없어 원문만 보여 준다
  const hours = alwaysOpen && /^상시\s*개방$/.test(t.hours ?? "")
    ? { weekday: { opensAt: "00:00", closesAt: "24:00" }, weekend: { opensAt: "00:00", closesAt: "24:00" } }
    : parseHours(t.hours);
  return {
    hours, hoursText: t.hours,
    closed: parseClosed(t.closed), closedText: t.closed,
    fee: fee && fee.weekday > 0 ? fee : undefined, feeText: t.fee,
    tel: t.tel, homepage: t.homepage,
  };
}

function common(p: TourPlace): Pick<Place, "id" | "name" | "region" | "city" | "sigungu" | "address" | "lat" | "lng"> | undefined {
  const region = regionFor(p.addr1);
  if (!region || !p.addr1 || !Number(p.mapy) || !Number(p.mapx)) return undefined;
  const city = cityOf(region, p.addr1);
  return {
    id: `tour-${p.contentid}`,
    name: p.title.replace(/\s*\[[^\]]*\]\s*/g, " ").trim(),
    region,
    city,
    sigungu: findSigungu(p.addr1.split(/\s+/).slice(0, 2).join(" "), region === "gyeongju" ? "gyeongbuk" : region),
    address: [p.addr1, p.addr2].filter(Boolean).join(" "),
    lat: round(p.mapy!),
    lng: round(p.mapx!),
  };
}

// ── 탕 ──
export function toBath(b: TourBath): Place | undefined {
  const base = common(b);
  if (!base || bathScope(b)) return undefined;
  const f = facts(b, false);
  const type = b.lclsSystm3 === "EX050200" && !/온천|유황천/.test(b.title) ? "jjimjilbang" : isOnsen(b.title, b.overview) ? "spa"
    : b.lclsSystm3 === "EX050200" ? "jjimjilbang" : "sauna";
  const allDay = [f.hours?.weekday, f.hours?.weekend].every((h) => h?.opensAt === "00:00" && h.closesAt === "24:00");
  const tags = [...facilityTags(`${b.title}.`, b.overview, f.hoursText, f.feeText), ...(allDay ? ["24시간"] : [])];
  const about = aboutText(b.overview);
  const src = b.firstimage?.replace(/^http:/, "https:");
  return present<Place>({
    ...base, ...f, type, tags, about,
    source: "tourapi",
    summary: about?.split(/(?<=다\.) /)[0] ?? "",
    photo: src && (b.cpyrhtDivCd === "Type1" || b.cpyrhtDivCd === "Type3") ? { src, license: b.cpyrhtDivCd } : undefined,
    updated: day(b.modifiedtime),
    nearbyPending: b.nearbyAt ? undefined : true,
  });
}

/** 알아볼 정보가 많이 적힌 탕을 앞에 */
const known = (p: Place) =>
  (p.hours ? 3 : 0) + (p.closed ? 2 : 0) + (p.fee ? 2 : 0) + (p.about ? 1 : 0) + (p.photo ? 1 : 0) + Math.min(p.tags.length, 3) * 0.5;

// ── 탕 둘레 ──
// 관광공사 분류체계(lclsSystm3)로 정한 이름과, 하루 코스에 넣기 좋은 정도. 앞에서부터 처음 맞는 것을 쓴다.
// worth가 없으면 코스에 넣지 않는다 (다리·물놀이장·간식 가게처럼 그 칸의 뜻과 맞지 않는 곳)
const SIGHT: [RegExp, string, number?][] = [
  [/^NA0101/, "산", 0.3], [/^NA0103/, "폭포", 1], [/^NA0104/, "계곡", 1], [/^NA020[234]/, "호수·저수지", 0.6], [/^NA0207/, "항구", 0.8],
  [/^NA0209/, "해변", 1.2], [/^NA0208/, "바닷가 명소", 1.2], [/^NA0406/, "자연휴양림", 0.8], [/^NA0407/, "수목원", 1.2], [/^NA040[45]/, "생태공원", 0.8],
  [/^NA030[34]/, "자연 유산", 0.5], [/^NA/, "자연 명소", 0.8],
  [/^HS0102/, "산성·성곽", 0.8], [/^HS0109/, "서원·향교·사당", 0.5], [/^HS0301/, "절", 1], [/^HS0304/, "성지", undefined], [/^HS02/, "석탑·석불·비석", 0], [/^HS/, "역사 유적", 0.4],
  [/^VE0102/, "전망대", 1.2], [/^VE0103|^VE0202/, "다리·물놀이장", undefined], [/^VE0201/, "테마파크", 0.6], [/^VE0301/, "공원", 0.7], [/^VE0401/, "거리", 1], [/^VE0402/, "마을", 0.9],
  [/^VE030[245]/, "동네 공원", -0.5], [/^VE/, "볼거리", 0.4],
  [/^EX0610/, "산업 관광지", 0], [/^EX/, "체험", -0.3],
];
const FOOD: [RegExp, string, number?][] = [
  [/^FD01/, "한식", 0.5], [/^FD0201/, "중식", 0.2], [/^FD0202/, "일식", 0.2], [/^FD0203/, "양식", 0.2], [/^FD0204/, "외국 음식", 0], [/^FD/, "간식", undefined],
];
const STAY: [RegExp, string, number?][] = [
  [/^AC0101/, "호텔", 1], [/^AC02/, "콘도·레지던스", 1], [/^AC0302|^AC0303/, "한옥", 1], [/^AC03/, "펜션", 0.7], [/^AC04/, "모텔", -0.5], [/^AC06/, "게스트하우스", 0.3], [/^/, "숙소", 0.3],
];
const KIND: Record<string, { type: Place["type"]; table: [RegExp, string, number?][]; label: string }> = {
  "12": { type: "attraction", table: SIGHT, label: "볼거리" },
  "39": { type: "restaurant", table: FOOD, label: "식당" },
  "32": { type: "lodging", table: STAY, label: "숙소" },
};
// 지역 목록에는 분류가 없어 이름으로 거른다. 태극당은 빵집, 펙스코는 전시 대관 시설이다
const NOT_A_MEAL = /카페|커피|제과|베이커리|디저트|찐빵|태극당/;
const NOT_A_SIGHT = /펙스코|관광특구|홍보관|연구원|안전체험관|키즈|자원순환|체육공원/;
const suits = (type: Place["type"], name: string) => !(type === "restaurant" ? NOT_A_MEAL : type === "attraction" ? NOT_A_SIGHT : /$^/).test(name);

const town = (city: string) => city.split(" ").slice(-1)[0];

export function toNearby(p: TourPlace): Place | undefined {
  const base = common(p);
  const kind = KIND[p.contenttypeid];
  if (!base || !kind || !suits(kind.type, base.name)) return undefined;
  const [, label, worth] = kind.table.find(([re]) => re.test(p.lclsSystm3 ?? "")) ?? [/^/, kind.label, 0];
  if (worth === undefined) return undefined;
  const f = kind.type === "lodging" ? { tel: tourText(p).tel } : facts(p, kind.type === "attraction");
  return present<Place>({ ...base, ...f, type: kind.type, tags: [], source: "tourapi", summary: `${town(base.city)} ${label}`, worth });
}

/** 이름과 주소로 만든 짧은 표식 (FNV-1a) */
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

/**
 * 지역 목록(seed.enriched.ts)의 장소. 이름·주소·좌표·전화만 관광공사 값이고, 소개 문구·가격대·"온천 있음" 같은 나머지는
 * 동기화 스크립트가 채운 글이라 쓰지 않는다. 번호도 매주 다시 매겨져서 이름과 주소로 바뀌지 않는 id를 만든다.
 */
export function toListed(p: Place): Place | undefined {
  if (p.lat == null || p.lng == null || !p.address || p.source !== "tourapi") return undefined;
  const region = regionFor(p.address);
  const kind = Object.values(KIND).find((k) => k.type === p.type);
  const name = p.name.replace(/\s*\[[^\]]*\]/g, "").trim();
  if (!region || !kind || !suits(p.type, name)) return undefined;
  const city = cityOf(region, p.address);
  return present<Place>({
    id: `api-${hash(`${name}|${p.address}`)}`, name, type: p.type, region, city,
    sigungu: findSigungu(p.city, region === "gyeongju" ? "gyeongbuk" : region),
    summary: `${town(city)} ${kind.label}`, tags: [], source: "tourapi",
    address: p.address, lat: round(p.lat), lng: round(p.lng), tel: p.tel, worth: 0,
  });
}

const nameKey = (p: Place) => p.name.replace(/[\s()（）·]/g, "");

function build(): Place[] {
  const baths = Object.values(tourBaths).map(toBath).filter((p): p is Place => !!p).sort((a, b) => known(b) - known(a));
  const out: Place[] = [];
  const same = new Map<string, Place[]>();
  const add = (p: Place | undefined) => {
    if (!p) return;
    const k = nameKey(p);
    const twins = same.get(k) ?? [];
    // 두 목록에 함께 실린 곳은 여는 시간까지 있는 앞의 것만 남긴다
    if (twins.some((t) => t.id === p.id || (t.type === p.type && distanceKm(t as { lat: number; lng: number }, p as { lat: number; lng: number }) < 1))) return;
    same.set(k, [...twins, p]);
    out.push(p);
  };
  baths.forEach((p) => same.set(nameKey(p), [...(same.get(nameKey(p)) ?? []), p]));
  Object.values(tourPlaces).forEach((p) => add(toNearby(p)));
  Object.values(enrichedPlaces).flat().forEach((p) => add(toListed(p)));
  // 가까운 곳끼리 이어 두면 첫 화면에 싣는 크기가 줄어든다 (순서에는 뜻이 없다)
  const key = (p: Place) => `${p.type} ${p.city}`;
  out.sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : a.lat! - b.lat!));
  return [...baths, ...out];
}

export const sitePlaces: Place[] = build();

export const regions: RegionData[] = Region.options.map((id) => ({ id, name: REGION_LABELS[id], places: sitePlaces.filter((p) => p.region === id) }));

export function getRegion(id: string): RegionData | undefined {
  return regions.find((r) => r.id === id);
}
