import type { Place, PlannerInput } from "@/data/schema";
import { findSigunguById } from "@/data/sigungu";
import { searchKakaoSauna, searchKakaoLodging, kakaoToPlace } from "@/lib/kakao";
import { searchSaunaPlaces, toSaunaPlace } from "@/lib/tourapi";
import { computeRating } from "@/lib/rating";
import { CourseResultSchema, type CourseResult } from "./course.schema";
import { sitePlaces } from "@/data/seed";
import { createAtlas } from "./plan";

const atlas = createAtlas(sitePlaces);

/**
 * 서버에서 코스를 만든다. 계산은 plan.ts가 하고, 여기서는 세부 지역을 골랐을 때만
 * 그 동네의 실시간 탕·숙소를 더한다(카카오 → tourAPI). 키가 없거나 실패하면 등록된 장소로 만든다.
 */
export async function generateCourse(input: PlannerInput): Promise<CourseResult> {
  const live = await livePlaces(input);
  return CourseResultSchema.parse(atlas.plan(input, live));
}

async function livePlaces(input: PlannerInput): Promise<Place[]> {
  const s = input.sigungu ? findSigunguById(input.sigungu) : undefined;
  if (!s || s.region !== input.region) return [];
  let live: Place[] = [];
  if (process.env.KAKAO_REST_KEY) {
    try {
      const raw = await searchKakaoSauna(s.lat, s.lng, input.region, s.id);
      live = raw.map((d, i) => kakaoToPlace(d, input.region, s.id, i + 1));
    } catch (e) {
      console.warn("[engine] 카카오 사우나 병합 실패", (e as Error)?.message);
    }
    if (input.includeLodging && input.days >= 2) {
      try {
        const raw = await searchKakaoLodging(s.lat, s.lng, input.region, s.id);
        live = [...live, ...raw.map((d, i) => kakaoToPlace(d, input.region, s.id, i + 1))];
      } catch (e) {
        console.warn("[engine] 카카오 숙소 병합 실패", (e as Error)?.message);
      }
    }
  }
  if (live.length === 0 && process.env.TOURAPI_KEY) {
    try {
      const raw = await searchSaunaPlaces(s.areaCode, "사우나", s.name);
      live = raw.map((it, i) => toSaunaPlace(it, input.region, s.id, i + 1));
    } catch (e) {
      console.warn("[engine] tourAPI 병합 실패, 등록된 장소 사용", (e as Error)?.message);
    }
  }
  return dropKnown(live.map((p) => ({ ...p, rating: computeRating(p) })), sitePlaces);
}

const normalizeName = (name: string) => name.replace(/\s+/g, "").toLowerCase();

/** 이미 등록된 곳은 뺀다 — 등록 정보에 쉬는 날·요금이 있어 그쪽이 낫다 */
export function dropKnown(live: Place[], known: Place[]): Place[] {
  const names = new Set(known.map((p) => normalizeName(p.name)));
  return live.filter((p) => !names.has(normalizeName(p.name)));
}
