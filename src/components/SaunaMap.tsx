import { useId, useState } from "react";
import type { RegionData, Place } from "@/data/schema";
import { MapEmbed } from "./MapEmbed";
import { kakaoMapUrl, naverMapUrl, placeTypeLabel } from "@/lib/places";
import { CheckIcon, ExternalIcon, PhoneIcon } from "./Icons";

function tagClass(type: Place["type"]): string {
  if (type === "lodging") return "tag-stay";
  return "tag-heat";
}

/**
 * 한 장소 한 줄. 예전에는 줄 전체가 <button>이고 그 안에 지도·홈페이지 링크가 들어 있어
 * (버튼 안의 링크는 HTML상 허용되지 않는다) 키보드·스크린리더에서 동작이 엉켰다.
 * 이제 고르기는 별도 버튼, 링크는 링크다.
 */
function PlaceRow({
  p,
  no,
  selected,
  onSelect,
}: {
  p: Place;
  no: number;
  selected: boolean;
  onSelect: (p: Place) => void;
}) {
  const facilities = [
    p.type === "lodging" && p.hasOnsen ? "온천 보유" : null,
    p.type === "lodging" && p.hasSauna ? "사우나 보유" : null,
  ].filter(Boolean) as string[];

  return (
    <li
      className={`grid grid-cols-[28px_minmax(0,1fr)] gap-x-3 gap-y-2 py-4 transition-colors ${
        selected ? "-mx-3 rounded bg-heat-soft/70 px-3" : ""
      }`}
    >
      <span
        aria-hidden
        className={`tnum mt-0.5 grid h-7 w-7 place-items-center rounded-full font-num text-[14px] font-bold text-white ${
          selected ? "bg-heat" : "bg-issue"
        }`}
      >
        {no}
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h4 className="text-[16px] font-bold leading-snug text-ink">{p.name}</h4>
          <span className={tagClass(p.type)}>{placeTypeLabel(p.type)}</span>
          {facilities.map((f) => (
            <span key={f} className="tag-plain">
              {f}
            </span>
          ))}
        </div>
        <p className="mt-0.5 text-[13px] text-ink-2">
          {p.city}
          {p.address ? ` · ${p.address}` : ""}
        </p>
        {p.summary && <p className="mt-1.5 text-[14px] leading-relaxed text-ink">{p.summary}</p>}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onSelect(p)}
            aria-pressed={selected}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded px-3.5 text-[14px] font-bold transition-colors sm:min-h-[36px] ${
              selected
                ? "bg-heat text-white"
                : "border border-issue bg-stock text-issue hover:bg-issue hover:text-white"
            }`}
          >
            {selected && <CheckIcon className="h-4 w-4" />}
            {selected ? "코스의 중심으로 골랐어요" : "이 곳을 중심으로"}
          </button>
          <a href={kakaoMapUrl(p)} target="_blank" rel="noopener noreferrer" className="chip-link">
            카카오맵 <ExternalIcon className="h-3.5 w-3.5" />
          </a>
          <a href={naverMapUrl(p)} target="_blank" rel="noopener noreferrer" className="chip-link">
            네이버맵 <ExternalIcon className="h-3.5 w-3.5" />
          </a>
          {p.homepage && (
            <a href={p.homepage} target="_blank" rel="noopener noreferrer" className="chip-link">
              홈페이지 <ExternalIcon className="h-3.5 w-3.5" />
            </a>
          )}
          {p.tel && (
            <a href={`tel:${p.tel.replace(/[^0-9+]/g, "")}`} className="chip-link tnum">
              <PhoneIcon className="h-3.5 w-3.5" />
              {p.tel}
            </a>
          )}
        </div>
      </div>
    </li>
  );
}

export function SaunaMap({
  region,
  selectedId,
  onSelect,
}: {
  region: RegionData;
  selectedId?: string;
  onSelect: (p: Place) => void;
}) {
  const [tab, setTab] = useState<"bath" | "stay">("bath");
  const tabsId = useId();

  const bathPlaces = region.places.filter((p) => ["sauna", "jjimjilbang", "spa"].includes(p.type));
  // 숙소 탭: 온천/사우나 보유 숙소를 위에, 나머지를 아래에
  const stayPlaces = region.places
    .filter((p) => p.type === "lodging")
    .sort((a, b) => Number(b.hasOnsen || b.hasSauna) - Number(a.hasOnsen || a.hasSauna));
  const stayWithOnsen = stayPlaces.filter((p) => p.hasOnsen || p.hasSauna);

  const list = tab === "bath" ? bathPlaces : stayPlaces;

  if (bathPlaces.length === 0 && stayPlaces.length === 0) {
    return (
      <p className="rounded border border-dashed border-rule-strong px-3.5 py-3 text-[14px] text-ink-2">
        이 지역에는 등록된 사우나·온천이 아직 없어요. 건너뛰면 지역 전체에서 골라 코스를 짭니다.
      </p>
    );
  }

  const tabs: { id: "bath" | "stay"; label: string; count: number }[] = [
    { id: "bath", label: "사우나·온천", count: bathPlaces.length },
    { id: "stay", label: "숙소", count: stayPlaces.length },
  ];

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="장소 종류" className="flex border-b border-rule">
        {tabs.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`${tabsId}-${t.id}`}
              aria-selected={active}
              aria-controls={`${tabsId}-panel`}
              onClick={() => setTab(t.id)}
              className={`-mb-px inline-flex min-h-[44px] items-center gap-2 border-b-2 px-3 text-[15px] font-bold transition-colors ${
                active ? "border-issue text-issue" : "border-transparent text-ink-2 hover:text-ink"
              }`}
            >
              {t.label}
              <span className="tnum font-num text-[15px] font-semibold opacity-80">{t.count}</span>
            </button>
          );
        })}
      </div>

      <div id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${tab}`} className="space-y-3">
        {tab === "stay" && stayWithOnsen.length > 0 && (
          <p className="text-[13px] text-ink-2">
            위쪽 {stayWithOnsen.length}곳은 온천이나 사우나를 갖춘 숙소예요.
          </p>
        )}

        {list.length > 0 && <MapEmbed places={list} selectedId={selectedId} onSelect={onSelect} />}

        {list.length === 0 ? (
          <p className="rounded border border-dashed border-rule-strong px-3.5 py-3 text-[14px] text-ink-2">
            {tab === "stay" ? "이 지역에는 아직 등록된 숙소가 없어요." : "이 지역에는 사우나·온천이 아직 없어요."}
          </p>
        ) : (
          <ol className="divide-y divide-rule px-0">
            {list.map((p, i) => (
              <PlaceRow key={p.id} p={p} no={i + 1} selected={p.id === selectedId} onSelect={onSelect} />
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
