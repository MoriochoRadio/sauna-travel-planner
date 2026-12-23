import { z } from "zod";
import { isDateString } from "@/lib/calendar";
import { ID_MAX, NOTE_MAX, PICK_KEY, PICKS_MAX, PREFERENCES, REGIONS } from "./constants";

export { ALL_REGIONS, ID_MAX, NOTE_MAX, REGION_LABELS } from "./constants";

// ── 장소 유형 ───────────────────────────────────────────────
export const PlaceType = z.enum([
  "sauna", "jjimjilbang", "spa", "restaurant", "attraction", "lodging",
]);
export type PlaceType = z.infer<typeof PlaceType>;

// 여행의 핵심(사우나/온천/찜질방) vs 부가(맛집/볼거리/숙소)
export const CORE_TYPES: PlaceType[] = ["sauna", "jjimjilbang", "spa", "lodging"];

// ── 지역 ────────────────────────────────────────────────────
export const Region = z.enum(REGIONS);
export type Region = z.infer<typeof Region>;

// ── 가격대 ──────────────────────────────────────────────────
export const PriceLevel = z.enum(["low", "mid", "high"]);
export type PriceLevel = z.infer<typeof PriceLevel>;

// ── 여는 시간 · 쉬는 날 · 입장료 ─────────────────────────────
// 한국관광공사 원문의 뜻이 하나로 정해질 때만 값이 있다(tour-parse.ts). 값이 없으면 화면은 원문(…Text)을 그대로 보여 준다.
const Hm = z.string().regex(/^\d{2}:\d{2}$/);
const HoursSpan = z.object({ opensAt: Hm, closesAt: Hm }); // 24시간은 00:00~24:00, 자정을 넘기면 closesAt ≤ opensAt
export const HoursSchema = z.object({
  weekday: HoursSpan.optional(),               // 월~금
  weekend: HoursSpan.optional(),               // 토·일
  of: z.string().optional(),                   // 여러 시설 가운데 어느 시설의 시간인지
});
export type OpenHours = z.infer<typeof HoursSchema>;

// 쉬는 날은 글이 아니라 규칙으로 둔다 — 고른 날짜에 쉬는 곳을 코스에서 뺄 수 있게.
export const ClosedRuleSchema = z.object({
  days: z.array(z.number().int().min(0).max(6)), // 0=일 … 6=토. 다른 규칙도 없으면 연중무휴
  weeks: z.array(z.number().int().min(1).max(5)).optional(), // [1,3] = 첫째·셋째 주
  last: z.boolean().optional(),                // 그달의 마지막 해당 요일
  openOnHoliday: z.boolean().optional(),       // 공휴일과 겹치면 연다
  holidays: z.array(z.enum(["newyear", "seollal", "chuseok"])).optional(), // 함께 쉬는 명절 (newyear = 1월 1일)
  holidaySpan: z.boolean().optional(),         // 명절 당일만이 아니라 연휴 내내
  months: z.array(z.number().int().min(1).max(12)).optional(), // 통째로 쉬는 달
});
export type ClosedRule = z.infer<typeof ClosedRuleSchema>;

// 낮에 어른 한 명이 탕에 들어가는 값(원)
export const FeeSchema = z.object({
  weekday: z.number().int().positive(),
  weekend: z.number().int().positive(),
  of: z.string().optional(),                   // 여러 시설 가운데 어느 시설의 값인지
});
export type Fee = z.infer<typeof FeeSchema>;

// ── 장소(사우나/맛집/볼거리 통합) ───────────────────────────
export const PlaceSchema = z.object({
  id: z.string(),                              // 공유 주소에 남으므로 바뀌지 않는 값 (tour-콘텐츠번호, api-이름주소표식, kk-카카오번호)
  name: z.string(),
  type: PlaceType,
  region: Region,
  city: z.string(),                            // 시군구 (예: "서울 중구")
  sigungu: z.string().optional(),              // 시군구 id (예: "seoul-중구") — 지도/드롭다운 선택용
  summary: z.string(),                         // 한 줄 설명
  tags: z.array(z.string()).default([]),       // 원문에 적힌 시설 (예: ["노천탕","찜질방"])
  source: z.enum(["curated", "tourapi", "kakao"]).optional(), // 데이터 출처
  address: z.string().optional(),
  lat: z.number().optional(),                  // 위도
  lng: z.number().optional(),                  // 경도
  homepage: z.string().url().optional(),
  tel: z.string().optional(),

  hours: HoursSchema.optional(),
  hoursText: z.string().optional(),
  closed: ClosedRuleSchema.optional(),
  closedText: z.string().optional(),
  fee: FeeSchema.optional(),
  feeText: z.string().optional(),
  about: z.string().optional(),                // 관광공사 설명글에서 고른 문장
  photo: z.object({ src: z.string().url(), license: z.enum(["Type1", "Type3"]) }).optional(), // Type3 = 변경 금지
  updated: z.string().optional(),              // 관광공사가 내용을 고친 날 (YYYY-MM-DD)
  nearbyPending: z.boolean().optional(),       // 탕 주변을 아직 다 받지 못했다 (자동 동기화가 이어 받는다)
  worth: z.number().optional(),                // 코스 자리에 어울리는 정도 (분류로 매긴 순서값, 화면에 쓰지 않는다)

  // 카카오·실시간 검색 결과에만 있는 값
  priceLevel: PriceLevel.optional(),
  avgDurationMin: z.number().optional(),       // 체류 권장 분
  url: z.string().url().optional(),
  openHours: z.string().optional(),
  highlights: z.array(z.string()).optional(),
  hasOnsen: z.boolean().optional(),
  hasSauna: z.boolean().optional(),
  rating: z.number().min(0).max(5).optional(),
});
export type Place = z.infer<typeof PlaceSchema>;

// ── 지역 단위 ────────────────────────────────────────────────
export const RegionSchema = z.object({
  id: Region,
  name: z.string(),                            // 한글 표기
  places: z.array(PlaceSchema),
});
export type RegionData = z.infer<typeof RegionSchema>;

// ── 취향(입력) ──────────────────────────────────────────────
export const Preference = z.enum(PREFERENCES);
export type Preference = z.infer<typeof Preference>;

// ── 플래너 입력 ─────────────────────────────────────────────
// 사용자 입력이 그대로 들어오는 스키마라 문자열·배열마다 상한을 둔다.
// zod 3.x에는 길이 제한 없는 배열에 큰 입력을 넣으면 원소마다 오류 객체를 쌓아 메모리를
// 소진하는 권고(GHSA-mrhx-c7xc-m3w5, 4.6.6에서만 수정)가 있다. 1차 방어는 /api/course의
// 본문 크기 제한(read-json.ts)이고, 여기 상한은 정상 범위를 문서화하는 2차 방어다.
export const PlannerInputSchema = z.object({
  region: Region,
  sigungu: z.string().max(ID_MAX).optional(),  // 세부 시군구 id (지도/드롭다운 선택)
  days: z.number().int().min(1).max(4),
  preferences: z.array(Preference).max(Preference.options.length).default([]),
  note: z.string().max(NOTE_MAX).optional(),   // 특이사항 자유텍스트
  anchorSaunaId: z.string().max(ID_MAX).optional(), // 먼저 고른 핵심 사우나/온천 id
  onsenFocus: z.boolean().default(false),      // 온천 중심 모드
  includeLodging: z.boolean().default(true),   // 자고 가는 일정에 숙소 추천 포함
  date: z.string().refine(isDateString, "YYYY-MM-DD 날짜가 아님").optional(), // 떠나는 날
  // 한 곳만 바꾼 결과. "일차-칸" → 장소 id (예: {"1-lunch": "tour-12345"})
  picks: z.record(z.string().regex(PICK_KEY), z.string().max(ID_MAX))
    .refine((r) => Object.keys(r).length <= PICKS_MAX, "바꾼 곳이 너무 많음").optional(),
});
export type PlannerInput = z.infer<typeof PlannerInputSchema>;
