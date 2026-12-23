import type { Place, PlannerInput, Region } from "../data/schema";
import { REGION_LABELS } from "../data/constants";
import { getSigungus } from "../data/sigungu";
import { distanceKm } from "../lib/places";
import { fallbackCourse, isBath } from "./fallback";
import type { CourseResult } from "./course.schema";

/** 옆 지역 탕까지 보여 줄 거리와, 이보다 적으면 옆 지역을 더하는 수 */
const NEARBY_KM = 45;
const NEARBY_MIN = 3;

export type Atlas = {
  /** 전국 장소. 지역 경계 가까이 있는 탕은 옆 지역 식당이 더 가까울 때가 많아 함께 본다 */
  places: Place[];
  baths: Place[];
  find: (id: string | undefined) => Place | undefined;
  /** 그 지역에서 고를 수 있는 탕 */
  bathsForRegion: (region: Region) => Place[];
  /** 입력 하나로 코스를 만든다. live는 카카오 실시간 검색으로 받은 그 동네 탕·숙소(서버에서만 채운다) */
  plan: (input: PlannerInput, live?: Place[]) => CourseResult;
};

/**
 * 장소 목록 하나로 코스 계산에 필요한 것을 묶는다. 순수 계산이라 브라우저와 서버가 같은 함수를 쓴다.
 * 서버는 전체 정보로, 브라우저는 page.tsx가 넘긴 화면용 정보로 만든다.
 */
export function createAtlas(places: Place[]): Atlas {
  const byId = new Map(places.map((p) => [p.id, p]));
  const baths = places.filter(isBath);
  const cache = new Map<Region, Place[]>();
  const find: Atlas["find"] = (id) => (id ? byId.get(id) : undefined);

  // 지역 안에 몇 곳 없으면(세종 등) 가까운 옆 지역 탕을 더한다.
  // 화면에는 실제 시군구를 그대로 적어 옆 지역이라는 것을 숨기지 않는다.
  function bathsForRegion(region: Region): Place[] {
    const hit = cache.get(region);
    if (hit) return hit;
    const own = baths.filter((p) => p.region === region);
    let out = own;
    if (own.length < NEARBY_MIN) {
      const list = getSigungus(region);
      const origin = list.length
        ? { lat: list.reduce((a, s) => a + s.lat, 0) / list.length, lng: list.reduce((a, s) => a + s.lng, 0) / list.length }
        : own[0]?.lat != null && own[0].lng != null
          ? { lat: own[0].lat, lng: own[0].lng }
          : undefined;
      if (origin) {
        const near = baths
          .filter((p) => p.region !== region && p.lat != null && p.lng != null)
          .map((p) => ({ p, km: distanceKm(origin, { lat: p.lat!, lng: p.lng! }) }))
          .sort((a, b) => a.km - b.km)
          // 가까운 곳이 하나도 없으면 멀어도 한 곳은 보여 준다
          .filter((x, i) => x.km <= NEARBY_KM || (i === 0 && own.length === 0))
          .slice(0, NEARBY_MIN + 1 - own.length)
          .map((x) => x.p);
        out = [...own, ...near];
      }
    }
    cache.set(region, out);
    return out;
  }

  function plan(input: PlannerInput, live: Place[] = []): CourseResult {
    const own = places.filter((p) => p.region === input.region);
    const known = new Set(own.map((p) => p.id));
    const region = {
      id: input.region,
      name: REGION_LABELS[input.region],
      places: [...live, ...own, ...bathsForRegion(input.region).filter((p) => !known.has(p.id))],
    };
    const course = fallbackCourse(input, region, places);
    const liveById = new Map(live.map((p) => [p.id, p]));
    const used = new Map<string, Place>();
    for (const s of course.days.flatMap((d) => d.stops)) {
      const p = s.placeId ? liveById.get(s.placeId) ?? byId.get(s.placeId) : undefined;
      if (p) used.set(p.id, p);
    }
    for (const p of live) used.set(p.id, p);
    return { ...course, curated: false, places: [...used.values()] };
  }

  return { places, baths, find, bathsForRegion, plan };
}
