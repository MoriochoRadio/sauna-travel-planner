import type { Place } from "@/data/schema";
import { kindLabel, type StopKind } from "@/lib/places";
import { BedIcon, BowlIcon, HotSpringIcon, RidgeIcon } from "./Icons";

/** 종류 색 — 지도 핀과 목록의 점에만 쓴다 */
export const KIND_BG: Record<StopKind, string> = {
  bath: "bg-brand",
  meal: "bg-meal",
  sight: "bg-sight",
  stay: "bg-stay",
};

export const KIND_TEXT: Record<StopKind, string> = {
  bath: "text-brand",
  meal: "text-meal",
  sight: "text-sight",
  stay: "text-stay",
};

export function KindIcon({ kind, className = "h-4 w-4" }: { kind: StopKind; className?: string }) {
  if (kind === "bath") return <HotSpringIcon className={className} />;
  if (kind === "meal") return <BowlIcon className={className} />;
  if (kind === "stay") return <BedIcon className={className} />;
  return <RidgeIcon className={className} />;
}

/** 장소 종류 표시 — 종류 아이콘(종류 색) + 글자(보조 글자색). 지도 앱의 "온천, 스파" 표기처럼 조용하게 */
export function StopKindTag({ kind, place }: { kind: StopKind; place?: Pick<Place, "type"> }) {
  return (
    <span className="inline-flex items-center gap-1 text-[13px] font-medium text-ink-3">
      <KindIcon kind={kind} className={`h-3.5 w-3.5 ${KIND_TEXT[kind]}`} />
      {kindLabel(kind, place)}
    </span>
  );
}
