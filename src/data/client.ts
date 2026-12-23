import type { Place } from "./schema";

/**
 * 브라우저로 보내는 정보를 둘로 나눈다.
 *  - 첫 화면과 코스 계산에 쓰는 값 (toCore)      → 페이지에 함께 실린다
 *  - 한 곳을 펼쳐야 보이는 원문·주소·사진 (toDetail) → /details.json 으로 코스를 열 때 받는다
 */
const DETAIL_KEYS = ["address", "homepage", "tel", "hoursText", "closedText", "feeText", "about", "photo", "updated"] as const;
export type PlaceDetail = Pick<Place, (typeof DETAIL_KEYS)[number]>;

export function toDetail(p: Place): PlaceDetail {
  return Object.fromEntries(DETAIL_KEYS.filter((k) => p[k] !== undefined).map((k) => [k, p[k]])) as PlaceDetail;
}

export function toCore(p: Place): Place {
  const core = { ...p };
  for (const k of DETAIL_KEYS) delete core[k];
  // 쉬는 날을 해석하지 못했으면 원문으로 "그날 확인이 필요한지"를 판단한다 (lib/visit.ts)
  if (!p.closed && p.closedText) core.closedText = p.closedText;
  delete core.source;
  return core;
}

/** 여러 곳이 같은 값을 쓰는 칸 — 값 목록과 번호로 나눠 싣는다 */
const SHARED = ["type", "area", "label", "worth", "hours", "closed", "closedText", "tags", "summary", "fee", "nearbyPending"] as const;
type Row = Partial<Record<(typeof SHARED)[number], unknown>>;

/**
 * 장소마다 칸 이름을 되풀이하지 않게 세로로 묶은 꼴. 첫 화면 전송량을 줄이려는 것이고 뜻은 toCore와 같다.
 * at은 위도·경도에 1만을 곱한 정수를 앞 장소와의 차이로 적은 것이다.
 */
export type PackedPlaces = { ids: string; names: string[]; at: number[]; cols: Record<string, { values: unknown[]; index: number[] }> };

const E4 = 10_000;
const town = (city: string) => city.split(" ").slice(-1)[0];

export function packPlaces(all: Place[]): PackedPlaces {
  const places = all.map(toCore);
  let prev = [0, 0];
  const at = places.flatMap((p) => {
    const now = [Math.round(p.lat! * E4), Math.round(p.lng! * E4)];
    const d = [now[0] - prev[0], now[1] - prev[1]];
    prev = now;
    return d;
  });
  const rows = places.map((p): Row => {
    // 주변 장소의 소개는 "아산시 한식"처럼 시군구와 종류라서 종류만 싣는다
    const head = `${town(p.city)} `;
    const short = p.summary.startsWith(head) && !p.summary.slice(head.length).includes(" ");
    const { type, worth, hours, closed, closedText, fee, nearbyPending } = p;
    return {
      type, worth, hours, closed, closedText, fee, nearbyPending,
      area: [p.region, p.city, p.sigungu ?? 0],
      tags: p.tags.length ? p.tags : undefined,
      ...(short ? { label: p.summary.slice(head.length) } : { summary: p.summary || undefined }),
    };
  });
  const cols: PackedPlaces["cols"] = {};
  for (const k of SHARED) {
    const seen = new Map<string, number>();
    const values: unknown[] = [];
    // 0은 "값 없음"
    const index = rows.map((r) => {
      if (r[k] === undefined) return 0;
      const key = JSON.stringify(r[k]);
      if (!seen.has(key)) seen.set(key, values.push(r[k]));
      return seen.get(key)!;
    });
    while (index.at(-1) === 0) index.pop();
    cols[k] = { values, index };
  }
  return { ids: places.map((p) => p.id).join(" "), names: places.map((p) => p.name), at, cols };
}

export function unpackPlaces({ ids, names, at, cols }: PackedPlaces): Place[] {
  let lat = 0;
  let lng = 0;
  const get = (k: (typeof SHARED)[number], i: number) => {
    const n = cols[k].index[i];
    return n ? cols[k].values[n - 1] : undefined;
  };
  return (ids ? ids.split(" ") : []).map((id, i) => {
    lat += at[i * 2];
    lng += at[i * 2 + 1];
    const [region, city, sigungu] = get("area", i) as [Place["region"], string, string | 0];
    const label = get("label", i) as string | undefined;
    const p: Record<string, unknown> = {
      id, name: names[i], region, city, lat: lat / E4, lng: lng / E4,
      summary: label ? `${town(city)} ${label}` : get("summary", i) ?? "",
      tags: get("tags", i) ?? [],
    };
    if (sigungu) p.sigungu = sigungu;
    for (const k of ["type", "worth", "hours", "closed", "closedText", "fee", "nearbyPending"] as const) {
      const v = get(k, i);
      if (v !== undefined) p[k] = v;
    }
    return p as Place;
  });
}
