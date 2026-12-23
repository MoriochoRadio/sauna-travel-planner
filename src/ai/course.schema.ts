import { z } from "zod";

// 장소 전체 스키마 (live+curated 병합본, 코스와 함께 실려 화면 매핑용)
import { PlaceSchema } from "../data/schema";

// ── 코스 출력 스키마 (엔진 응답 검증용) ───────────────────────
export const CourseStopSchema = z.object({
  time: z.string(),                  // "10:00"
  placeId: z.string().optional(),    // seed id 참조(환각 억제)
  title: z.string(),                 // 장소명 또는 노드 명칭
  reason: z.string(),                // 추천 이유
  tip: z.string().optional(),        // 이동/준비/수분 팁
  slot: z.enum(["bath", "lunch", "sight", "dinner", "stay"]).optional(), // 하루의 어느 칸인지 — 한 칸 바꾸기에 쓴다
});
export type CourseStop = z.infer<typeof CourseStopSchema>;

export const DaySchema = z.object({
  day: z.number(),
  theme: z.string(),
  stops: z.array(CourseStopSchema),
});
export type Day = z.infer<typeof DaySchema>;

export const CourseSchema = z.object({
  region: z.string(),
  days: z.array(DaySchema),
  estCostKrw: z.number(),
  summary: z.string(),
  places: z.array(PlaceSchema).optional(), // 코스에 사용된 장소 전체(live+curated)
});
export type Course = z.infer<typeof CourseSchema>;

// curated: 손수 짠 코스인지. 지금은 모두 거리·취향 규칙으로 만들어 늘 false지만, 응답 모양은 그대로 둔다.
export const CourseResultSchema = CourseSchema.extend({ curated: z.boolean() });
export type CourseResult = z.infer<typeof CourseResultSchema>;
