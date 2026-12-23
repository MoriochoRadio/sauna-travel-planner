// sync-baths.mjs의 순수 함수 (네트워크·파일 쓰기 없음 → 단위 테스트: src/data/sync-baths-lib.test.ts)
import { REGIONS, KOREA_BOUNDS, GWANGJU_GU, cityOf, coordProblem, haversineKm } from "./sync-tourapi-lib.mjs";

// ── 탕 찾기 ──
// 분류체계 코드는 관광공사 활용매뉴얼(국문) v4.4 "신분류체계정보" 표의 값.
// 옛 분류(cat1~3)는 같은 매뉴얼에서 요청·응답 항목이 삭제돼 쓰지 않는다.
export const BATH_CLASSES = [
  { code: "EX050100", name: "온천 / 사우나 / 스파" },
  { code: "EX050200", name: "찜질방" },
];
const BATH_CODES = BATH_CLASSES.map((c) => c.code);
export const BATH_KEYWORDS = ["온천", "사우나", "찜질방", "스파"];

const TITLE_BATH = /온천|사우나|찜질|불가마|한증막|스파|대중탕|목욕탕/;
// 이름에 온천·스파가 들어가지만 탕이 아닌 곳 (온천천 = 부산의 하천)
const TITLE_NOT_BATH = /온천천|공원|시장|축제|마을|거리|광장|박물관|전시관|교회|둘레길|산책로|관광특구|온천지구|홍보관|카페|캠핑|야영|글램핑/;
const TITLE_FOOTBATH = /족욕/;
const TYPE_NAME = { 14: "문화시설", 15: "축제·행사", 25: "여행코스", 32: "숙박 시설", 38: "쇼핑", 39: "음식점" };

// 목록 응답 한 건을 탕 후보로 볼지. 후보면 null, 아니면 뺀 이유.
export function listExclusion(item) {
  const title = String(item.title ?? "").trim();
  const type = String(item.contenttypeid ?? "");
  if (!item.contentid || !title) return "ID나 이름이 없음";
  if (TITLE_FOOTBATH.test(title)) return "족욕 시설";
  if (type !== "12" && type !== "28") return `관광타입이 ${TYPE_NAME[type] ?? (type || "없음")}`;
  if (!BATH_CODES.includes(item.lclsSystm3)) {
    if (!TITLE_BATH.test(title)) return "이름에 탕을 가리키는 말이 없음";
    if (TITLE_NOT_BATH.test(title)) return "이름이 탕이 아닌 장소";
    if (/^(AC|NA|HS|FD|SH|EV)/.test(item.lclsSystm1 ?? "")) return `분류가 탕이 아님 (${item.lclsSystm3 || item.lclsSystm1})`;
    if (item.lclsSystm3 === "EX050500") return "미용 스파";
  }
  if (closureReason(title)) return closureReason(title);
  return null;
}

export const plain = (s) => String(s ?? "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

// 폐업·장기 휴업 표시. "영업종료 1시간 전 입장 마감", "운영 종료 21:00" 같은 시간 안내는 걸리지 않게 한다.
export function closureReason(text) {
  const t = plain(text);
  const m = t.match(/폐업|폐점|휴업|(?:영업|운영)\s*(?:을\s*)?(?:잠정\s*)?(?:종료|중단|중지)(?=\s*(?:$|[.)\]】*]|함|됨|하였|했|되었|됐|상태|중|합니다|된|한\s*상태))|(?:임시|잠정|장기)\s*(?:휴관|휴장|폐쇄|중단)|리모델링\s*(?:공사\s*)?(?:중|으로\s*인)/);
  if (!m) return null;
  // "휴업"은 정기 휴업(쉬는 날)일 수도 있고, "21:00 영업 종료"는 시간 안내다
  if (m[0] === "휴업" && /요일|정기|휴업일|매주|매월|명절|설|추석|당일/.test(t)) return null;
  if (/종료/.test(m[0]) && /\d\s*(?:시|분|:\s*\d{2})\s*(?:에|까지)?\s*$/.test(t.slice(0, m.index))) return null;
  return `문 닫음 표시: "${m[0]}"`;
}

const FACILITY = /온천|사우나|찜질|불가마|한증|목욕|대욕장|노천탕|온탕|열탕|입욕|해수탕|약수탕|대중탕/;
// 분류 코드가 아니라 이름으로만 찾은 곳은 이용객이 들어가는 탕이 있다는 설명까지 확인한다
const FACILITY_STRICT = /온천탕|온천욕|온천수|사우나|찜질|불가마|한증막|목욕|대욕장|노천탕|온탕|열탕|입욕|해수탕|대중탕/;

// 상세까지 받은 뒤의 판정. 탕으로 보면 null, 아니면 뺀 이유.
export function detailExclusion(bath) {
  const intro = bath.intro ?? {};
  // 폐업 표시는 이름·이용시간·쉬는 날·개요에서 찾는다 (개요에는 과거 휴업 이야기가 섞일 수 있어 폐업만)
  const status = [bath.title, intro.usetime, intro.usetimeleports, intro.restdate, intro.restdateleports, intro.useseason, intro.openperiod];
  for (const s of status) { const r = closureReason(s); if (r) return r; }
  if (/폐업\s*(?:했|하였|한|됨|상태|함)|현재[^.]{0,20}(?:폐업|운영하지\s*않|영업하지\s*않|(?:운영|영업)\s*(?:중단|종료))/.test(plain(bath.overview))) return "문 닫음 표시 (개요)";
  const text = plain([bath.title, bath.overview, intro.expguide, ...(bath.info ?? []).flatMap((i) => [i.infoname, i.infotext])].join(" "));
  const re = BATH_CODES.includes(bath.lclsSystm3) ? FACILITY : FACILITY_STRICT;
  if (!re.test(text)) return "들어가는 탕이 있다는 설명이 없음";
  return null;
}

// ── 코스에 넣을 탕인지 ──
// 분류로는 탕이지만 코스의 "탕" 한 칸에 넣을 수 없는 곳을 설명·이용시간·요금 글을 읽고 가른다.
// 넣어도 되면 null, 아니면 이유. 원본 데이터는 그대로 두고 화면과 주변 조회에서만 뺀다
// (글이 바뀌면 다음 빌드에서 저절로 다시 판단한다).
const BATH_WORDS = /온천(?!수로|\s*별)|사우나|찜질|목욕|대중탕|해수탕|대욕장/;
export function bathScope(bath) {
  const intro = bath.intro ?? {};
  const overview = plain(bath.overview);
  const hours = plain(intro.usetime ?? intro.usetimeleports);
  const closed = plain(intro.restdate ?? intro.restdateleports);
  const info = (bath.info ?? []).filter((i) => /^(?!주차).*(?:요금|입장료|이용료|관람료)/.test(plain(i.infoname).replace(/\s/g, ""))).map((i) => plain(i.infotext)).join(" ");
  const facts = `${hours} ${closed} ${info}`;

  // 1. 탕 여러 곳이 모인 동네 — 설명이 스스로 지역·단지라고 하거나, 시간·요금이 "업체마다 다름"
  if (/(?:업체|업소|점포|온천)\s*(?:별|마다)(?:로)?\s*(?:상이|다름)/.test(facts)
    || /(?:지구|단지|타운)$/.test(plain(bath.title)) && /온천\s*(?:지역|지구|지대|단지|타운|관광\s*(?:타운|단지)|원?보호지구)/.test(overview)) return "탕 한 곳이 아니라 온천 지역";

  // 2. 물놀이장 — 설명이 스스로 워터파크·물놀이장이라고 하고, 탕의 시간·요금이 따로 없다
  const waterpark = bath.lclsSystm3 === "VE020200" || /(?:워터파크|물놀이장)(?:이다|입니다|으로,)/.test(overview);
  if (waterpark && !BATH_WORDS.test(facts)) return "물놀이장 (탕의 시간·요금이 따로 없음)";

  // 3. 묵는 손님만 쓰는 곳 — 이용시간이 입실·퇴실뿐
  if (/입실/.test(hours) && /퇴실/.test(hours) && !BATH_WORDS.test(hours)) return "객실만 있는 숙소";

  // 4. 언제 여는지도 얼마인지도 적혀 있지 않다 (모두 "홈페이지 참조"뿐)
  const vague = (t) => !/\d|상시|24시간|무료/.test(t);
  if (vague(hours) && vague(info) && !/요일|무휴|당일|연휴/.test(closed)) return "여는 시간·쉬는 날·요금이 모두 적혀 있지 않음";
  return null;
}

// ── 지역·좌표 ──
// 주소의 시도 이름 → 앱 지역 id (광주·전남이 통합 이름을 같이 쓰면 시군구로 나눈다). 모르면 null
export function regionOf(addr) {
  const [sido] = String(addr ?? "").trim().split(/\s+/);
  if (!sido) return null;
  const found = REGIONS.filter((r) => r.id !== "gyeongju" && r.sido.includes(sido));
  if (found.length < 2) return found[0]?.id ?? null;
  return GWANGJU_GU.includes(cityOf(addr)) ? "gwangju" : "jeonnam";
}

const num = (v) => (v === undefined || v === null || v === "" ? undefined : Number(v));

// 탕은 거리 계산의 기준이라 좌표가 없어도 뺀다
export function bathCoordProblem(item, anchors) {
  const lat = num(item.mapy), lng = num(item.mapx);
  if (lat === undefined || lng === undefined) return "좌표 없음";
  return coordProblem(lat, lng, regionOf(item.addr1), anchors);
}

// 지역을 번갈아 가며 나열 → 호출 상한에 걸려도 한 지역만 채워지지 않는다
export function rotateByRegion(items) {
  const groups = new Map();
  for (const i of items) {
    const k = regionOf(i.addr1) ?? "";
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(i);
  }
  const out = [];
  for (let n = 0; out.length < items.length; n++) for (const g of groups.values()) if (n < g.length) out.push(g[n]);
  return out;
}

// ── 주변 장소 ──
// radius: locationBasedList2 반경(m, 최대 20000), rows: 가까운 순으로 받을 수, keep: 저장할 수,
// intro: 여는 시간·쉬는 날(detailIntro2)까지 받을 수 — 코스에 넣을 앞쪽 몇 곳만
export const NEARBY = [
  { key: "food", contentTypeId: "39", radius: 10_000, rows: 20, keep: 5, intro: 3 },
  { key: "sight", contentTypeId: "12", radius: 15_000, rows: 20, keep: 5, intro: 2 },
  { key: "stay", contentTypeId: "32", radius: 10_000, rows: 10, keep: 3, intro: 0 },
];

// 가까운 순으로 keep곳. 다른 탕, 카페·술집(식사 자리가 아님), 좌표가 이상한 곳은 뺀다.
export function pickNearby(items, spec, bath, bathIds) {
  const lat = Number(bath.mapy), lng = Number(bath.mapx);
  const seen = new Set();
  return items.filter((i) => {
    if (!i.contentid || !i.title || i.contentid === bath.contentid || seen.has(i.contentid)) return false;
    seen.add(i.contentid);
    if (closureReason(i.title)) return false;
    if (spec.key === "sight" && (bathIds.has(i.contentid) || BATH_CODES.includes(i.lclsSystm3))) return false;
    if (spec.key === "food" && /^FD0[45]/.test(i.lclsSystm2 ?? "")) return false;
    const y = num(i.mapy), x = num(i.mapx), b = KOREA_BOUNDS;
    if (!(y >= b.minLat && y <= b.maxLat && x >= b.minLng && x <= b.maxLng)) return false;
    return haversineKm(lat, lng, y, x) * 1000 <= spec.radius * 1.05;
  })
    .map((item) => ({ item, m: Math.round(haversineKm(lat, lng, Number(item.mapy), Number(item.mapx)) * 1000) }))
    .sort((a, b) => a.m - b.m)
    .slice(0, spec.keep);
}

// ── 저장 형태 ──
// 응답 필드를 이름·값 그대로 옮기고 빈 값만 뺀다
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined && o[k] !== null && o[k] !== "").map((k) => [k, o[k]]));
const LIST_KEYS = [
  "contentid", "contenttypeid", "title", "addr1", "addr2", "tel", "mapx", "mapy",
  "lclsSystm1", "lclsSystm2", "lclsSystm3", "lDongRegnCd", "lDongSignguCd", "modifiedtime",
];
export const rawPlace = (i) => pick(i, LIST_KEYS);
export const rawCommon = (i) => pick(i, [...LIST_KEYS, "zipcode", "telname", "homepage", "firstimage", "firstimage2", "cpyrhtDivCd", "overview"]);
export const rawIntro = (i) => pick(i, Object.keys(i).filter((k) => k !== "contentid" && k !== "contenttypeid" && !/^heritage\d$/.test(k)));
export const rawInfo = (items) => items.filter((i) => i.infoname || i.infotext).map((i) => pick(i, ["infoname", "infotext"]));

export function renderFile({ generatedAt, baths, places, excluded }) {
  const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b, "en", { numeric: true })));
  return `// auto-generated by scripts/sync-baths.mjs — 손으로 고치지 않는다
// 출처: 한국관광공사 TourAPI(국문 관광정보 서비스 KorService2). 응답 필드를 원문 그대로 저장한다.
// 여는 시간·쉬는 날·요금 해석은 src/data/tour-parse.ts가 맡는다.
import type { TourBath, TourPlace, ExcludedBath } from "./tour-raw";

export const bathsGeneratedAt: string | null = ${JSON.stringify(generatedAt)};

// 온천·사우나·찜질방 (contentid → 상세)
export const tourBaths: Record<string, TourBath> = ${JSON.stringify(sorted(baths), null, 1)};

// 탕 주변 식당·볼거리·숙소 (contentid → 목록 정보 + 일부는 소개 정보)
export const tourPlaces: Record<string, TourPlace> = ${JSON.stringify(sorted(places), null, 1)};

// 상세까지 확인하고 뺀 곳 (내용이 바뀌기 전에는 다시 조회하지 않는다)
export const excludedBaths: Record<string, ExcludedBath> = ${JSON.stringify(sorted(excluded), null, 1)};
`;
}

export function parseFile(src) {
  const grab = (name) => {
    const m = src.match(new RegExp(`export const ${name}[^=]*= ([\\s\\S]*?);\\n(?:\\n|$)`));
    if (!m) throw new Error(`${name} 없음`);
    return JSON.parse(m[1]);
  };
  return {
    generatedAt: grab("bathsGeneratedAt"), baths: grab("tourBaths"), places: grab("tourPlaces"), excluded: grab("excludedBaths"),
  };
}
