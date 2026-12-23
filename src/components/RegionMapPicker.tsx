"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Region } from "@/data/schema";
import { getSigungus, getAllSigungus, findSigunguById, nearestSigunguInRegion, type Sigungu } from "@/data/sigungu";
import { addOsmTiles, loadLeaflet, loadMarkerCluster } from "@/lib/leaflet";

function dotPin(L: any, selected: boolean) {
  const size = selected ? 18 : 12;
  return L.divIcon({
    className: `dot-pin${selected ? " dot-pin--sel" : ""}`,
    html: "<span></span>",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

// region 종속 모드(세부지역) 또는 전국 모드(nationwide)
export function RegionMapPicker({
  mode = "region",
  region,
  selectedId,
  onSelect,
  className = "",
}: {
  mode?: "region" | "nationwide";
  region?: Region;
  selectedId?: string;
  onSelect: (s: Sigungu) => void;
  className?: string;
}) {
  // useMemo로 참조를 안정시켜, region/mode가 그대로인데 부모가 리렌더될 때마다
  // 지도 전체가 파괴·재생성되는 것을 막는다.
  const list = useMemo(
    () => (mode === "nationwide" ? getAllSigungus() : region ? getSigungus(region) : []),
    [mode, region],
  );
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const LRef = useRef<any>(null);
  const markersRef = useRef<Record<string, any>>({});
  // 부모가 매 렌더 새 함수를 넘겨도 지도를 다시 만들지 않도록 최신 콜백만 ref로 들고 있는다.
  // (예전에는 onSelect가 effect 의존성이라 시군구를 고를 때마다 지도가 통째로 다시 그려져
  //  확대·이동 위치를 잃었다)
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  const [failed, setFailed] = useState(false);

  // 지도 만들기 — mode/list가 바뀔 때만
  useEffect(() => {
    let destroyed = false;
    let ro: ResizeObserver | undefined;
    const el = ref.current;
    if (!el || list.length === 0) return;

    loadLeaflet()
      .then((L) =>
        mode === "nationwide"
          ? loadMarkerCluster()
              .catch(() => {})
              .then(() => L)
          : L,
      )
      .then((L) => {
        if (destroyed || !ref.current) return;
        LRef.current = L;
        const initial = (selectedRef.current && findSigunguById(selectedRef.current)) || list[0];
        // 페이지를 스크롤하다 지도 위에서 휠이 지도 확대로 빨려 들어가지 않게 휠 확대는 끈다
        const map = L.map(el, { scrollWheelZoom: false, zoomControl: false }).setView(
          [initial.lat, initial.lng],
          mode === "nationwide" ? 7 : 9,
        );
        mapRef.current = map;
        L.control.zoom({ position: "bottomright" }).addTo(map);
        addOsmTiles(L, map);
        // 넓은 화면에서 지도 칸 크기가 바뀌면(창 크기·모바일 회전) 타일을 다시 맞춘다
        ro = new ResizeObserver(() => map.invalidateSize());
        ro.observe(el);

        const useCluster = mode === "nationwide" && typeof L.markerClusterGroup === "function";
        const group = useCluster ? L.markerClusterGroup({ maxClusterRadius: 60 }) : L.layerGroup();
        markersRef.current = {};
        for (const s of list) {
          const marker = L.marker([s.lat, s.lng], {
            title: s.fullName,
            icon: dotPin(L, s.id === selectedRef.current),
          });
          marker.bindTooltip(s.fullName, { direction: "top" });
          marker.on("click", () => onSelectRef.current(s));
          markersRef.current[s.id] = marker;
          group.addLayer(marker);
        }
        group.addTo(map);
        // 지역 지도는 그 지역 시군구가 모두 보이게 맞춘다(선택한 곳이 있으면 그쪽으로)
        if (mode !== "nationwide" && list.length > 1 && !selectedRef.current) {
          map.fitBounds(
            list.map((s) => [s.lat, s.lng]),
            { padding: [40, 40], maxZoom: 11, animate: false },
          );
        }

        // 지도 빈 곳 클릭 → 최근접 시군구 (전국 모드는 전체 중, region 모드는 해당 region 내)
        map.on("click", (e: any) => {
          const found =
            mode === "nationwide"
              ? nearestNationwide(e.latlng.lat, e.latlng.lng)
              : nearestSigunguInRegion(region!, e.latlng.lat, e.latlng.lng);
          if (found) onSelectRef.current(found);
        });
      })
      .catch((e) => {
        console.warn("[RegionMapPicker]", e.message);
        if (!destroyed) setFailed(true);
      });

    return () => {
      destroyed = true;
      ro?.disconnect();
      if (mapRef.current) {
        mapRef.current.stop();
        mapRef.current.off();
        mapRef.current.remove();
        mapRef.current = null;
      }
      markersRef.current = {};
    };
  }, [mode, region, list]);

  // 선택이 바뀌면 핀 모양만 바꾸고 그쪽으로 옮긴다
  useEffect(() => {
    const L = LRef.current;
    const map = mapRef.current;
    if (!L || !map) return;
    for (const [id, marker] of Object.entries(markersRef.current)) {
      marker.setIcon(dotPin(L, id === selectedId));
    }
    const sel = selectedId ? findSigunguById(selectedId) : undefined;
    if (sel && markersRef.current[sel.id]) map.panTo([sel.lat, sel.lng]);
  }, [selectedId]);

  return (
    <div className={`relative isolate overflow-hidden bg-sunken ${className}`}>
      {list.length > 0 && !failed && (
        <div ref={ref} className="absolute inset-0 z-0" role="region" aria-label="세부 지역 선택 지도" />
      )}
      <p className="pointer-events-none absolute left-3 right-3 top-3 z-[500] w-fit max-w-[calc(100%-24px)] rounded-ctl bg-surface/95 px-3 py-2 text-[13px] leading-snug text-ink-2 shadow-float">
        {list.length === 0
          ? "이 지역은 시군구를 나눠 고르지 않아요. 지역 전체로 코스를 짭니다."
          : failed
            ? "지도를 불러오지 못했어요. 목록에서 세부 지역을 골라 주세요."
            : mode === "nationwide"
              ? "전국 지도를 자유롭게 움직여 아무 동네나 누르거나, 점을 눌러 세부 지역을 고르세요."
              : "점이나 동네를 눌러 세부 지역을 골라요."}
      </p>
    </div>
  );
}

// 전국 시군구 중 최근접
function nearestNationwide(lat: number, lng: number): Sigungu | null {
  const all = getAllSigungus();
  let best: Sigungu | null = null;
  let bestD = Infinity;
  for (const s of all) {
    const dLat = s.lat - lat;
    const dLng = s.lng - lng;
    const d = dLat * dLat + dLng * dLng;
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}
