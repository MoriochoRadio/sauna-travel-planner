import { ID_MAX, NOTE_MAX, PICK_KEY, PICKS_MAX, PREFERENCES, REGIONS, type Preference } from "./constants";
import type { PlannerInput } from "./schema";
import { isDateString } from "@/lib/calendar";

// 코스 설정(PlannerInput)을 짧은 URL 쿼리로 직렬화/복원

export function encodeInputToQuery(input: PlannerInput): string {
  const p = new URLSearchParams();
  p.set("region", input.region);
  if (input.sigungu) p.set("sigungu", input.sigungu);
  p.set("days", String(input.days));
  if (input.preferences.length) p.set("prefs", input.preferences.join(","));
  if (input.note) p.set("note", input.note);
  if (input.anchorSaunaId) p.set("sauna", input.anchorSaunaId);
  if (input.onsenFocus) p.set("onsen", "1");
  if (!input.includeLodging) p.set("lodging", "0");
  if (input.date) p.set("date", input.date);
  // 바꾼 칸: 1-lunch~장소id 를 점으로 잇는다 (장소 id에는 점도 물결표도 없다)
  const picks = Object.entries(input.picks ?? {}).sort(([a], [b]) => a.localeCompare(b));
  if (picks.length) p.set("picks", picks.map(([k, id]) => `${k}~${id}`).join("."));
  return p.toString();
}

function decodePicks(raw: string | null): Record<string, string> | undefined {
  if (!raw) return undefined;
  const pairs = raw
    .split(".")
    .map((s) => s.split("~"))
    .filter(([k, id]) => PICK_KEY.test(k ?? "") && !!id && id.length <= ID_MAX)
    .slice(0, PICKS_MAX) as [string, string][];
  return pairs.length ? Object.fromEntries(pairs) : undefined;
}

export function decodeInputFromQuery(qs: string): PlannerInput | null {
  const p = new URLSearchParams(qs);
  const region = p.get("region");
  const daysRaw = p.get("days");
  if (!daysRaw || !(REGIONS as readonly string[]).includes(region ?? "")) return null;
  const days = Number(daysRaw);
  if (!Number.isInteger(days) || days < 1 || days > 4) return null;
  const prefsRaw = p.get("prefs");
  // 중복은 한 번만 — 입력 스키마가 취향 개수에 상한을 두므로 "quiet,quiet,…" 링크도 열리게
  const preferences = [...new Set(prefsRaw ? prefsRaw.split(",") : [])]
    .filter((x): x is Preference => (PREFERENCES as readonly string[]).includes(x));
  // 입력 스키마 상한(NOTE_MAX)보다 긴 공유 링크도 열리도록 잘라서 복원한다 (폼 입력과 같은 처리)
  const note = p.get("note")?.slice(0, NOTE_MAX);
  const anchorSaunaId = p.get("sauna")?.slice(0, ID_MAX) || undefined;
  const onsenFocus = p.get("onsen") === "1";
  const includeLodging = p.get("lodging") !== "0";
  const sigungu = p.get("sigungu")?.slice(0, ID_MAX) || undefined;
  const dateRaw = p.get("date");
  const date = dateRaw && isDateString(dateRaw) ? dateRaw : undefined;
  const picks = decodePicks(p.get("picks"));
  return {
    region: region as PlannerInput["region"],
    days,
    preferences,
    note,
    anchorSaunaId,
    onsenFocus,
    includeLodging,
    sigungu,
    ...(date ? { date } : {}),
    ...(picks ? { picks } : {}),
  };
}

// 생성된 코스를 공유용 문자열로 압축 (날짜/지역/기간/취향 요약)
export function shareUrl(base: string, input: PlannerInput): string {
  return `${base}/?${encodeInputToQuery(input)}`;
}
