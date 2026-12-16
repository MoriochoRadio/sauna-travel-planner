"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { escapeHtml } from "@/lib/html";
import { addOsmTiles, areaLabel, loadLeaflet, numberedPin } from "@/lib/leaflet";
import { findSigunguById } from "@/data/sigungu";
import type { StopKind } from "@/lib/places";

/** 지도에 찍을 점 하나. label은 목록 번호와 같다. */
export type MapPoint = {
  id: string;
  label: string;
  name: string;
  kind?: StopKind;
  lat?: number;
  lng?: number;
  /** 좌표가 없을 때 "○○구 일대"로 묶어 보여 줄 시군구 id */
  sigungu?: string;
  /** 다른 날 핀 — 작고 흐리게, 경로에서 빠진다 */
  dim?: boolean;
};

type Area = { key: string; lat: number; lng: number; text: string };

// 카카오맵 SDK 로드 (한 번만)
let sdkLoading: Promise<void> | null = null;
function loadKakao(key: string): Promise<void> {
  if (typeof window === "undefined" || (window as any).kakao?.maps) return Promise.resolve();
  if (sdkLoading) return sdkLoading;
  sdkLoading = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${key}&autoload=false`;
    s.onload = () => (window as any).kakao.maps.load(() => resolve());
    s.onerror = () => {
      sdkLoading = null;
      reject(new Error("kakao map load fail"));
    };
    document.head.appendChild(s);
  });
  return sdkLoading;
}

const KOREA: [number, number] = [36.35, 127.8];
const ROUTE_COLOR = "#191F28";

/**
 * 장소·코스 지도. 사우나 고르기(번호 핀)와 완성된 코스(번호 핀 + 하루 동선)가 함께 쓴다.
 *
 * 카카오 지도 키(NEXT_PUBLIC_KAKAO_MAP_KEY)가 있으면 카카오 지도를, 없으면 키가 필요 없는
 * Leaflet + OpenStreetMap으로 같은 핀을 그린다.
 *
 * 지도는 한 번만 만들고, 점·선택이 바뀌면 핀 층만 다시 그린다. 예전에는 선택이 바뀔 때마다
 * 지도를 통째로 다시 만들어 확대·이동 위치를 잃었다. 경계 맞춤(fitBounds)은 점 목록이
 * 바뀔 때만 하고, 선택만 바뀌면 그 핀으로 옮기기만 한다.
 *
 * 좌표가 없는 장소(손수 고른 동네 사우나 등)는 지어낸 위치에 핀을 꽂지 않고,
 * 시군구 중심에 "해운대구 일대 · 2, 3" 같은 점선 표지로만 보여 준다.
 */
export function MapEmbed({
  points,
  selectedId,
  onSelect,
  route = false,
  ariaLabel,
  className = "",
}: {
  points: MapPoint[];
  selectedId?: string;
  onSelect?: (id: string) => void;
  route?: boolean;
  ariaLabel: string;
  className?: string;
}) {
  const key = process.env.NEXT_PUBLIC_KAKAO_MAP_KEY;
  const ref = useRef<HTMLDivElement>(null);
  const engineRef = useRef<any>(null);
  const lastFitKey = useRef<string>("");
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const pointsKey = points.map((p) => `${p.id}:${p.label}:${p.kind ?? ""}:${p.dim ? 1 : 0}`).join("|");
  // 부모가 매 렌더 새 배열을 넘겨도 내용이 같으면 다시 그리지 않는다
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stable = useMemo(() => points, [pointsKey]);

  const areas: Area[] = useMemo(() => {
    const groups = new Map<string, { labels: string[]; dim: boolean }>();
    for (const p of stable) {
      if (typeof p.lat === "number" && typeof p.lng === "number") continue;
      if (!p.sigungu || p.dim) continue;
      const g = groups.get(p.sigungu) ?? { labels: [], dim: false };
      g.labels.push(p.label);
      groups.set(p.sigungu, g);
    }
    const out: Area[] = [];
    for (const [id, g] of groups) {
      const s = findSigunguById(id);
      if (!s) continue;
      out.push({ key: id, lat: s.lat, lng: s.lng, text: `${s.name} 일대 · ${g.labels.join(", ")}` });
    }
    return out;
  }, [stable]);

  const located = stable.filter((p) => typeof p.lat === "number" && typeof p.lng === "number");
  const nothingToDraw = located.length === 0 && areas.length === 0;

  // 지도 만들기 — 한 번
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let destroyed = false;
    let ro: ResizeObserver | undefined;

    if (key) {
      loadKakao(key)
        .then(() => {
          if (destroyed || !ref.current) return;
          const kakao = (window as any).kakao;
          const map = new kakao.maps.Map(ref.current, { center: new kakao.maps.LatLng(KOREA[0], KOREA[1]), level: 12 });
          map.setZoomable(true);
          map.addControl(new kakao.maps.ZoomControl(), kakao.maps.ControlPosition.RIGHT);
          engineRef.current = { type: "kakao", kakao, map, layers: [] as any[] };
          ro = new ResizeObserver(() => map.relayout());
          ro.observe(el);
          setReady(true);
        })
        .catch((e) => {
          console.warn("[MapEmbed]", e.message);
          if (!destroyed) setFailed(true);
        });
    } else {
      loadLeaflet()
        .then((L) => {
          if (destroyed || !ref.current) return;
          // 페이지를 스크롤하다 휠이 지도 확대로 빨려 들어가지 않게 휠 확대는 끈다
          const map = L.map(ref.current, { scrollWheelZoom: false, zoomControl: false }).setView(KOREA, 7);
          L.control.zoom({ position: "bottomright" }).addTo(map);
          addOsmTiles(L, map);
          const layer = L.layerGroup().addTo(map);
          engineRef.current = { type: "leaflet", L, map, layer };
          ro = new ResizeObserver(() => map.invalidateSize());
          ro.observe(el);
          setReady(true);
        })
        .catch((e) => {
          console.warn("[MapEmbed]", e.message);
          if (!destroyed) setFailed(true);
        });
    }

    return () => {
      destroyed = true;
      ro?.disconnect();
      const eng = engineRef.current;
      // 움직이던 확대·이동 애니메이션을 멈추고 지운다 — 남은 애니메이션 프레임이 지워진 지도를 건드리면 _leaflet_pos 오류가 난다
      if (eng?.type === "leaflet") {
        eng.map.stop();
        eng.map.off();
        eng.map.remove();
      }
      engineRef.current = null;
      lastFitKey.current = "";
    };
  }, [key]);

  // 핀·경로 그리기 — 점이나 선택이 바뀔 때
  useEffect(() => {
    const eng = engineRef.current;
    if (!ready || !eng) return;
    const pts = stable.filter((p) => typeof p.lat === "number" && typeof p.lng === "number") as (MapPoint & {
      lat: number;
      lng: number;
    })[];
    const routePts = pts.filter((p) => !p.dim);
    const fitPts: [number, number][] = [
      ...(routePts.length ? routePts : pts).map((p) => [p.lat, p.lng] as [number, number]),
      ...areas.map((a) => [a.lat, a.lng] as [number, number]),
    ];
    const shouldFit = lastFitKey.current !== pointsKey;
    lastFitKey.current = pointsKey;
    const sel = pts.find((p) => p.id === selectedId);

    if (eng.type === "leaflet") {
      const { L, map, layer } = eng;
      layer.clearLayers();
      if (route && routePts.length > 1) {
        L.polyline(
          routePts.map((p) => [p.lat, p.lng]),
          { color: ROUTE_COLOR, weight: 3, opacity: 0.7, dashArray: "1 7", lineCap: "round", interactive: false },
        ).addTo(layer);
      }
      for (const a of areas) {
        L.marker([a.lat, a.lng], { icon: areaLabel(L, escapeHtml(a.text)), interactive: false, keyboard: false }).addTo(
          layer,
        );
      }
      // 흐린 핀을 먼저, 선택 핀을 맨 위에
      const ordered = [...pts].sort((a, b) => Number(!!b.dim) - Number(!!a.dim));
      for (const p of ordered) {
        const isSel = p.id === selectedId;
        const marker = L.marker([p.lat, p.lng], {
          icon: numberedPin(L, escapeHtml(p.label), { kind: p.kind, selected: isSel, dim: p.dim }),
          title: `${p.label}. ${p.name}`,
          alt: `${p.label}. ${p.name}`,
          zIndexOffset: isSel ? 1000 : p.dim ? -100 : 0,
          keyboard: !p.dim,
        }).addTo(layer);
        marker.bindTooltip(`${escapeHtml(p.label)}. ${escapeHtml(p.name)}`, { direction: "top", offset: [0, -14] });
        marker.on("click", () => onSelectRef.current?.(p.id));
      }
      if (shouldFit && fitPts.length) {
        if (fitPts.length === 1) map.setView(fitPts[0], 12, { animate: false });
        else map.fitBounds(fitPts, { padding: [56, 56], maxZoom: 13, animate: false });
      } else if (sel) {
        map.panTo([sel.lat, sel.lng]);
      }
    } else {
      const { kakao, map } = eng;
      for (const l of eng.layers) l.setMap(null);
      eng.layers = [];
      if (route && routePts.length > 1) {
        const line = new kakao.maps.Polyline({
          path: routePts.map((p) => new kakao.maps.LatLng(p.lat, p.lng)),
          strokeWeight: 3,
          strokeColor: ROUTE_COLOR,
          strokeOpacity: 0.7,
          strokeStyle: "shortdot",
        });
        line.setMap(map);
        eng.layers.push(line);
      }
      for (const a of areas) {
        const el = document.createElement("div");
        el.className = "area-label";
        el.innerHTML = `<span>${escapeHtml(a.text)}</span>`;
        const ov = new kakao.maps.CustomOverlay({
          position: new kakao.maps.LatLng(a.lat, a.lng),
          content: el,
          zIndex: 1,
        });
        ov.setMap(map);
        eng.layers.push(ov);
      }
      for (const p of pts) {
        const isSel = p.id === selectedId;
        const size = p.dim ? 14 : isSel ? 30 : 26;
        const el = document.createElement("button");
        el.type = "button";
        el.className = [
          "pin",
          p.kind ? `pin--${p.kind}` : "pin--muted",
          isSel ? "pin--sel" : "",
          p.dim ? "pin--dim" : "",
        ].join(" ");
        el.style.cssText = `width:${size}px;height:${size}px;padding:0;cursor:pointer`;
        el.title = `${p.label}. ${p.name}`;
        el.setAttribute("aria-label", `${p.label}. ${p.name}`);
        el.innerHTML = `<span>${escapeHtml(p.label)}</span>`;
        el.addEventListener("click", () => onSelectRef.current?.(p.id));
        const ov = new kakao.maps.CustomOverlay({
          position: new kakao.maps.LatLng(p.lat, p.lng),
          content: el,
          clickable: true,
          zIndex: isSel ? 10 : p.dim ? 2 : 5,
        });
        ov.setMap(map);
        eng.layers.push(ov);
      }
      if (shouldFit && fitPts.length) {
        if (fitPts.length === 1) {
          map.setCenter(new kakao.maps.LatLng(fitPts[0][0], fitPts[0][1]));
          map.setLevel(6);
        } else {
          const b = new kakao.maps.LatLngBounds();
          for (const [lat, lng] of fitPts) b.extend(new kakao.maps.LatLng(lat, lng));
          map.setBounds(b, 48, 48, 48, 48);
        }
      } else if (sel) {
        map.panTo(new kakao.maps.LatLng(sel.lat, sel.lng));
      }
    }
  }, [ready, stable, pointsKey, areas, selectedId, route]);

  return (
    <div className={`relative isolate overflow-hidden bg-sunken ${className}`}>
      <div ref={ref} className="absolute inset-0 z-0" role="region" aria-label={ariaLabel} />
      {(failed || (ready && nothingToDraw)) && (
        <div className="absolute inset-x-3 top-3 z-[500] rounded-ctl bg-surface px-3.5 py-3 text-[13px] leading-relaxed text-ink-2 shadow-float">
          {failed
            ? "지도를 불러오지 못했어요. 각 장소의 카카오맵·네이버맵 링크로 위치를 확인하세요."
            : "이 목록에는 위치 정보가 있는 장소가 없어요. 각 장소의 지도 링크로 위치를 확인하세요."}
        </div>
      )}
    </div>
  );
}
