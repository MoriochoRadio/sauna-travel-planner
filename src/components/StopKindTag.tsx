import type { Place } from "@/data/schema";
import { kindLabel, type StopKind } from "@/lib/places";
import { BedIcon, BowlIcon, HotSpringIcon, RidgeIcon } from "./Icons";

export const KIND_TEXT: Record<StopKind, string> = {
  bath: "text-heat",
  meal: "text-meal",
  sight: "text-sight",
  stay: "text-issue",
};

const KIND_TAG: Record<StopKind, string> = {
  bath: "tag-heat",
  meal: "tag-meal",
  sight: "tag-sight",
  stay: "tag-stay",
};

export function KindIcon({ kind, className = "h-4 w-4" }: { kind: StopKind; className?: string }) {
  if (kind === "bath") return <HotSpringIcon className={className} />;
  if (kind === "meal") return <BowlIcon className={className} />;
  if (kind === "stay") return <BedIcon className={className} />;
  return <RidgeIcon className={className} />;
}

/** 코스 한 줄의 종류 태그 — 아이콘 + 글자(숙소·식사·온천·스파 …) */
export function StopKindTag({ kind, place }: { kind: StopKind; place?: Pick<Place, "type"> }) {
  return (
    <span className={KIND_TAG[kind]}>
      <KindIcon kind={kind} className="h-3.5 w-3.5" />
      {kindLabel(kind, place)}
    </span>
  );
}
