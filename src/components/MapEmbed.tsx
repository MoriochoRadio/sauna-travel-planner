"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Place } from "@/data/schema";
import { escapeHtml } from "@/lib/html";
import { addOsmTiles, loadLeaflet, numberedPin } from "@/lib/leaflet";

type Coord = { lat: number; lng: number; name: string; id: string; no: number };

// 카카오맵 SDK 로드 (한 번만)
let sdkLoading: Promise<void> | null = null;
function loadKakao(key: string): Promise<void> {
  if (typeof window === "undefined" || (window as any).kakao?.maps) return Promise.resolve();
  if (sdkLoading) return sdkLoading;
  sdkLoading = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${key}&autoload=false`;
    s.onload = () => (window as any).kakao.maps.load(() => resolve());
    s.onerror = () => reject(new Error("kakao map load fail"));
    document.head.appendChild(s);
  });
  return sdkLoading;
}

/**
 * 사우나·숙소 위치 지도. 핀 번호는 아래 목록 번호와 같다.
 *
 * 카카오 지도 키(NEXT_PUBLIC_KAKAO_MAP_KEY)가 있으면 카카오 지도를, 없으면 키가 필요 없는
 * Leaflet + OpenStreetMap으로 같은 핀을 그린다. 예전에는 키가 없을 때 "지도 미리보기를
 * 사용할 수 없어요"라는 회색 상자만 떠서 고장 난 화면처럼 보였다.
 */
export function MapEmbed({
  places,
  selectedId,
  onSelect,
}: {
  places: Place[];
  selectedId?: string;
  onSelect?: (p: Place) => void;
}) {
  const key = process.env.NEXT_PUBLIC_KAKAO_MAP_KEY;
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const coords: Coord[] = useMemo(
    () =>
      places
        .map((p, i) => ({ p, no: i + 1 }))
        .filter(({ p }) => typeof p.lat === "number" && typeof p.lng === "number")
        .map(({ p, no }) => ({ lat: p.lat!, lng: p.lng!, name: p.name, id: p.id, no })),
    [places]
  );
  const byId = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);

  useEffect(() => {
    if (!ref.current || coords.length === 0) return;
    let destroyed = false;
    let cleanup: (() => void) | undefined;
    setFailed(false);

    if (key) {
      loadKakao(key)
        .then(() => {
          if (destroyed || !ref.current) return;
          const kakao = (window as any).kakao;
          const map = new kakao.maps.Map(ref.current, {
            center: new kakao.maps.LatLng(coords[0].lat, coords[0].lng),
            level: coords.length > 1 ? 8 : 4,
          });
          const bounds = new kakao.maps.LatLngBounds();
          for (const c of coords) {
            const pos = new kakao.maps.LatLng(c.lat, c.lng);
            bounds.extend(pos);
            const marker = new kakao.maps.Marker({ map, position: pos });
            // 장소명은 외부 API 응답 — HTML로 해석되지 않게 이스케이프한다
            const infow = new kakao.maps.InfoWindow({
              content: `<div style="padding:4px 8px;font-size:12px">${c.no}. ${escapeHtml(c.name)}</div>`,
            });
            if (c.id === selectedId) {
              map.setCenter(pos);
              infow.open(map, marker);
            }
            kakao.maps.event.addListener(marker, "click", () => {
              infow.open(map, marker);
              const p = byId.get(c.id);
              if (p) onSelectRef.current?.(p);
            });
          }
          if (!selectedId && coords.length > 1) map.setBounds(bounds);
        })
        .catch((e) => {
          console.warn("[MapEmbed]", e.message);
          if (!destroyed) setFailed(true);
        });
    } else {
      loadLeaflet()
        .then((L) => {
          if (destroyed || !ref.current) return;
          const map = L.map(ref.current, { scrollWheelZoom: false });
          addOsmTiles(L, map);
          const latlngs: [number, number][] = [];
          for (const c of coords) {
            latlngs.push([c.lat, c.lng]);
            const sel = c.id === selectedId;
            const marker = L.marker([c.lat, c.lng], {
              icon: numberedPin(L, String(c.no), sel),
              title: `${c.no}. ${c.name}`,
              zIndexOffset: sel ? 1000 : 0,
            }).addTo(map);
            marker.bindTooltip(`${c.no}. ${escapeHtml(c.name)}`, { direction: "top", offset: [0, -10] });
            marker.on("click", () => {
              const p = byId.get(c.id);
              if (p) onSelectRef.current?.(p);
            });
          }
          const sel = coords.find((c) => c.id === selectedId);
          if (latlngs.length === 1) map.setView(latlngs[0], 14);
          else map.fitBounds(latlngs, { padding: [28, 28], maxZoom: 14 });
          if (sel) map.panTo([sel.lat, sel.lng]);
          cleanup = () => map.remove();
        })
        .catch((e) => {
          console.warn("[MapEmbed]", e.message);
          if (!destroyed) setFailed(true);
        });
    }

    return () => {
      destroyed = true;
      cleanup?.();
    };
  }, [key, coords, byId, selectedId]);

  if (coords.length === 0 || failed) {
    return (
      <p className="flex items-start gap-2 rounded border border-dashed border-rule-strong px-3.5 py-3 text-[14px] leading-relaxed text-ink-2">
        {failed
          ? "지도를 불러오지 못했어요. 각 장소의 카카오맵·네이버맵 버튼으로 위치를 확인하세요."
          : "이 목록에는 좌표가 있는 장소가 없어 지도를 그리지 않았어요. 각 장소의 지도 버튼으로 위치를 확인하세요."}
      </p>
    );
  }
  return (
    <div
      ref={ref}
      className="relative z-0 h-64 w-full overflow-hidden rounded border border-rule-strong sm:h-72"
      role="region"
      aria-label="사우나 위치 지도 — 핀 번호는 아래 목록 번호와 같습니다"
    />
  );
}
