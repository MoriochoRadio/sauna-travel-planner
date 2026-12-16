import { useId } from "react";
import type { RegionData, Place } from "@/data/schema";
import { kakaoMapUrl, naverMapUrl, placeTypeLabel, stopKind } from "@/lib/places";
import type { MapPoint } from "./MapEmbed";
import { KIND_BG } from "./StopKindTag";
import { CheckIcon, ExternalIcon, PhoneIcon } from "./Icons";

export type PlaceTab = "bath" | "stay";

const BATH_TYPES: Place["type"][] = ["sauna", "jjimjilbang", "spa"];

/** 탭별 목록. 숙소 탭은 온천·사우나를 갖춘 숙소를 위에 둔다. */
export function placesFor(region: RegionData, tab: PlaceTab): Place[] {
  if (tab === "bath") return region.places.filter((p) => BATH_TYPES.includes(p.type));
  return region.places
    .filter((p) => p.type === "lodging")
    .sort((a, b) => Number(b.hasOnsen || b.hasSauna) - Number(a.hasOnsen || a.hasSauna));
}

/** 목록과 같은 번호로 지도 점을 만든다 */
export function placePoints(list: Place[]): MapPoint[] {
  return list.map((p, i) => ({
    id: p.id,
    label: String(i + 1),
    name: p.name,
    kind: stopKind(p),
    lat: p.lat,
    lng: p.lng,
    sigungu: p.sigungu,
  }));
}

/**
 * 한 장소 한 줄 — 지도 앱 검색 결과처럼 이름·종류·주소·한 줄 설명, 그 아래 동작.
 * 고르기는 별도 버튼, 지도·홈페이지는 링크다(버튼 안에 링크를 넣지 않는다).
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
  const kind = stopKind(p);
  const facilities = [
    p.type === "lodging" && p.hasOnsen ? "온천 보유" : null,
    p.type === "lodging" && p.hasSauna ? "사우나 보유" : null,
  ].filter(Boolean) as string[];
  const located = typeof p.lat === "number" && typeof p.lng === "number";

  return (
    <li
      id={`place-${p.id}`}
      className={`grid grid-cols-[28px_minmax(0,1fr)] gap-x-3 px-5 py-4 transition-colors duration-150 sm:px-6 ${
        selected ? "bg-brand-soft/60" : ""
      }`}
    >
      <span
        aria-hidden
        className={`tnum mt-0.5 grid h-6 w-6 place-items-center rounded-full text-[12px] font-bold text-white ${KIND_BG[kind]}`}
      >
        {no}
      </span>
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-[16px] font-semibold leading-snug text-ink">{p.name}</h3>
            <p className="mt-0.5 text-[13px] text-ink-3">
              {placeTypeLabel(p.type)}
              <span aria-hidden className="mx-1.5 text-line-strong">
                |
              </span>
              {p.city}
              {!located && <span className="text-ink-3"> 일대</span>}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelect(p)}
            aria-pressed={selected}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full px-3.5 text-[13px] font-semibold transition-colors duration-150 sm:min-h-[36px] ${
              selected
                ? "bg-brand text-white hover:bg-brand-deep"
                : "border border-line-strong bg-surface text-ink hover:border-ink-3"
            }`}
          >
            {selected && <CheckIcon className="h-4 w-4" />}
            {selected ? "중심으로 고름" : "이곳을 중심으로"}
          </button>
        </div>

        {p.summary && <p className="mt-2 text-[14px] leading-relaxed text-ink-2">{p.summary}</p>}
        {(facilities.length > 0 || p.address) && (
          <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[13px] text-ink-3">
            {facilities.map((f) => (
              <span key={f} className="meta-tag">
                {f}
              </span>
            ))}
            {p.address && <span>{p.address}</span>}
          </p>
        )}

        <div className="-ml-2 mt-1.5 flex flex-wrap items-center">
          <a href={kakaoMapUrl(p)} target="_blank" rel="noopener noreferrer" className="action-link">
            카카오맵 <ExternalIcon className="h-3.5 w-3.5 text-ink-3" />
          </a>
          <a href={naverMapUrl(p)} target="_blank" rel="noopener noreferrer" className="action-link">
            네이버맵 <ExternalIcon className="h-3.5 w-3.5 text-ink-3" />
          </a>
          {p.homepage && (
            <a href={p.homepage} target="_blank" rel="noopener noreferrer" className="action-link">
              홈페이지 <ExternalIcon className="h-3.5 w-3.5 text-ink-3" />
            </a>
          )}
          {p.tel && (
            <a href={`tel:${p.tel.replace(/[^0-9+]/g, "")}`} className="action-link tnum">
              <PhoneIcon className="h-3.5 w-3.5 text-ink-3" />
              {p.tel}
            </a>
          )}
        </div>
      </div>
    </li>
  );
}

export function PlaceList({
  region,
  tab,
  onTab,
  selectedId,
  onSelect,
}: {
  region: RegionData;
  tab: PlaceTab;
  onTab: (t: PlaceTab) => void;
  selectedId?: string;
  onSelect: (p: Place) => void;
}) {
  const tabsId = useId();
  const bath = placesFor(region, "bath");
  const stay = placesFor(region, "stay");
  const list = tab === "bath" ? bath : stay;
  const stayWithOnsen = stay.filter((p) => p.hasOnsen || p.hasSauna);

  if (bath.length === 0 && stay.length === 0) {
    return (
      <p className="mx-5 rounded-ctl bg-sunken px-4 py-3.5 text-[14px] text-ink-2 sm:mx-6">
        이 지역에는 등록된 사우나·온천이 아직 없어요. 건너뛰면 지역 전체에서 골라 코스를 짭니다.
      </p>
    );
  }

  const tabs: { id: PlaceTab; label: string; count: number }[] = [
    { id: "bath", label: "사우나·온천", count: bath.length },
    { id: "stay", label: "숙소", count: stay.length },
  ];

  return (
    <div>
      <div role="tablist" aria-label="장소 종류" className="flex gap-1 border-b border-line px-5 sm:px-6">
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
              onClick={() => onTab(t.id)}
              className={`-mb-px inline-flex min-h-[44px] items-center gap-1.5 border-b-2 px-2 text-[15px] transition-colors duration-150 ${
                active
                  ? "border-ink font-semibold text-ink"
                  : "border-transparent font-medium text-ink-3 hover:text-ink"
              }`}
            >
              {t.label}
              <span className="tnum text-[13px] font-medium text-ink-3">{t.count}</span>
            </button>
          );
        })}
      </div>

      <div id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${tab}`}>
        {tab === "stay" && stayWithOnsen.length > 0 && (
          <p className="px-5 pt-3 text-[13px] text-ink-3 sm:px-6">
            위쪽 {stayWithOnsen.length}곳은 온천이나 사우나를 갖춘 숙소예요.
          </p>
        )}
        {list.length === 0 ? (
          <p className="mx-5 mt-4 rounded-ctl bg-sunken px-4 py-3.5 text-[14px] text-ink-2 sm:mx-6">
            {tab === "stay" ? "이 지역에는 아직 등록된 숙소가 없어요." : "이 지역에는 사우나·온천이 아직 없어요."}
          </p>
        ) : (
          <ol className="divide-y divide-line">
            {list.map((p, i) => (
              <PlaceRow key={p.id} p={p} no={i + 1} selected={p.id === selectedId} onSelect={onSelect} />
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
