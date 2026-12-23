import type { Place, Region } from "@/data/schema";
import { getSigungus } from "@/data/sigungu";

/** 테스트용 가짜 장소. 이름·요금·시간은 모두 지어낸 것이고 좌표만 시군구 중심을 쓴다 (실제 데이터는 매주 바뀐다) */
const spot = (region: Region, i = 0) => getSigungus(region)[i];
const every = (opensAt: string, closesAt: string) => ({ weekday: { opensAt, closesAt }, weekend: { opensAt, closesAt } });

let n = 0;
export function fake(type: Place["type"], region: Region, dKm = 0, extra: Partial<Place> = {}, at = 0): Place {
  const s = spot(region, at);
  const id = extra.id ?? `t-${type}-${n++}`;
  return {
    id, name: `가짜 ${type} ${id}`, type, region, city: s.fullName, sigungu: s.id, summary: `${s.name} 가짜 장소`, tags: [], source: "tourapi",
    lat: s.lat + dKm / 111, lng: s.lng, ...extra,
  };
}

export const OPEN = { hours: every("05:00", "22:00"), closed: { days: [] } };

/** 부산·대구·서울·제주에 탕 몇 곳과 그 둘레. 세종에는 아무것도 없다 */
export function world(): Place[] {
  n = 0;
  const around = (region: Region) => [
    ...[0.5, 1, 1.5, 2, 3, 4].map((k) => fake("restaurant", region, k, { hours: every("10:00", "21:00"), closed: { days: [] } })),
    ...[0.7, 1.7, 2.7, 3.7].map((k) => fake("attraction", region, k, { ...OPEN, worth: 1 })),
    ...[1.2, 2.2, 3.2].map((k) => fake("lodging", region, k)),
  ];
  return [
    fake("spa", "busan", 0, { id: "b-spa", ...OPEN, tags: ["노천탕"], fee: { weekday: 9000, weekend: 11000 } }),
    fake("sauna", "busan", 3, { id: "b-mon", ...OPEN, closed: { days: [1] }, fee: { weekday: 8000, weekend: 8000 } }),
    fake("jjimjilbang", "busan", 6, { id: "b-raw", hoursText: "계절에 따라 다름", closedText: "화요일 (성수기 제외)", tags: ["찜질방", "가족탕"] }),
    fake("sauna", "busan", 9, { id: "b-late", ...OPEN, hours: every("11:00", "23:00") }),
    ...around("busan"),
    fake("spa", "daegu", 0, { id: "d-1", ...OPEN }), fake("sauna", "daegu", 5, { id: "d-2", ...OPEN }), fake("sauna", "daegu", 8, { id: "d-3" }), ...around("daegu"),
    fake("spa", "seoul", 0, { id: "s-1", ...OPEN }), fake("jjimjilbang", "seoul", 4, { id: "s-2", ...OPEN, tags: ["24시간"] }), ...around("seoul"),
    fake("spa", "daejeon", 0, { id: "j-1", ...OPEN }),
    // 주변을 아직 받지 못한 탕
    fake("spa", "jeju", 0, { id: "z-1", ...OPEN, nearbyPending: true }),
  ];
}
