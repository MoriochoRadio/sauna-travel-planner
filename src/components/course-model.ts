import type { Course, CourseStop } from "@/ai/course.schema";
import type { Place, PlannerInput } from "@/data/schema";
import { REGION_LABELS } from "@/data/constants";
import { stopKind, type StopKind } from "@/lib/places";
import type { MapPoint } from "./MapEmbed";

export type ResolvedStop = CourseStop & { id: string; day: number; no: number; place?: Place; kind: StopKind };

/** 코스의 각 줄에 장소 정보를 붙인다. 코스에 쓴 장소는 결과에 함께 실려 온다 */
export function resolveCourse(course: Course): ResolvedStop[][] {
  const byId = new Map((course.places ?? []).map((p) => [p.id, p]));
  return course.days.map((d) =>
    d.stops.map((s, i) => {
      const place = s.placeId ? byId.get(s.placeId) : undefined;
      return { ...s, id: `d${d.day}-${i}`, day: d.day, no: i + 1, place, kind: stopKind(place, s.title, s.reason) };
    }),
  );
}

/** 지도 점 — 고른 날은 번호 핀 + 동선, 다른 날은 작고 흐린 점 */
export function coursePoints(days: ResolvedStop[][], activeDay: number): MapPoint[] {
  return days
    .flat()
    .filter((s) => s.place)
    .map((s) => ({
      id: s.id,
      label: String(s.no),
      name: s.title,
      kind: s.kind,
      lat: s.place?.lat,
      lng: s.place?.lng,
      sigungu: s.place?.sigungu,
      dim: s.day !== activeDay,
    }));
}

export const DAY_LABELS: Record<number, string> = { 1: "당일", 2: "1박 2일", 3: "2박 3일", 4: "3박 4일" };

export function courseTitle(input: Pick<PlannerInput, "region" | "days">): string {
  return `${REGION_LABELS[input.region]} ${DAY_LABELS[input.days]} 코스`;
}
