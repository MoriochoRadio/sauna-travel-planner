"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { escapeHtml } from "@/lib/html";
import { addOsmTiles, areaHtml, areaLabel, loadLeaflet, numberedPin, pinSpec } from "@/lib/leaflet";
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
  /** 번호 없는 작은 점 — 목록에 안 나온 탕. 누를 수는 있다 */
  mini?: boolean;
};

type AreaItem = { id: string; label: string; name: string; kind?: StopKind };
type Area = { key: string; lat: number; lng: number; name: string; items: AreaItem[] };
type Seg = { a: [number, number]; b: [number, number]; approx: boolean };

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
const hasCoord = (p: MapPoint): p is MapPoint & { lat: number; lng: number } =>
  typeof p.lat === "number" && typeof p.lng === "number";

const pinName = (p: MapPoint) => (p.label ? `${p.label}. ${p.name}` : p.name);

const overlaps = (a: DOMRect, b: DOMRect) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/**
 * 동네 표지("① 수영구 일대")가 핀이나 다른 표지와 겹치면 이름을 접고 번호만 남긴다.
 * 고른 장소가 든 표지를 먼저 놓아, 그 표지는 이름이 남게 한다.
 */
function declutter(root: HTMLElement | null) {
  if (!root) return;
  const labels = [...root.querySelectorAll<HTMLElement>(".area")];
  if (labels.length === 0) return;
  for (const el of labels) el.classList.remove("area--compact");
  const kept = [...root.querySelectorAll<HTMLElement>(".pin:not(.pin--dim) span")].map((el) =>
    el.getBoundingClientRect(),
  );
  labels.sort((a, b) => Number(!!b.querySelector(".area-no--sel")) - Number(!!a.querySelector(".area-no--sel")));
  for (const el of labels) {
    let r = el.getBoundingClientRect();
    if (kept.some((k) => overlaps(k, r))) {
      el.classList.add("area--compact");
      r = el.getBoundingClientRect();
    }
    kept.push(r);
  }
}

/**
 * 장소·코스 지도. 사우나 고르기(번호 핀)와 완성된 코스(번호 핀 + 하루 동선)가 함께 쓴다.
 *
 * 카카오 지도 키(NEXT_PUBLIC_KAKAO_MAP_KEY)가 있으면 카카오 지도를, 없으면 키가 필요 없는
 * Leaflet + OpenStreetMap으로 같은 핀을 그린다.
 *
 * 지도는 한 번만 만들고, 점·선택이 바뀌면 핀 층만 다시 그린다. 경계 맞춤(fitBounds)은 점 목록이
 * 바뀔 때만 하고, 선택만 바뀌면 그 핀으로 옮기기만 한다. 목록에 마우스를 올린 장소(hoverId)는
 * 다시 그리지 않고 그 핀의 class만 바꾼다.
 *
 * 좌표가 없는 장소(손수 고른 동네 사우나 등)는 지어낸 위치에 핀을 꽂지 않는다. 시군구 중심에
 * 점선 표지 "① ④ 수영구 일대"로 묶어 보여 주고, 동선은 그 표지를 옅은 선으로만 지난다.
 */
export function MapEmbed({
  points,
  selectedId,
  hoverId,
  onSelect,
  route = false,
  emptyHint = true,
  padTop = 0,
  ariaLabel,
  className = "",
}: {
  points: MapPoint[];
  selectedId?: string;
  hoverId?: string;
  onSelect?: (id: string) => void;
  route?: boolean;
  /** 그릴 점이 하나도 없을 때 안내문을 띄울지 — 코스를 받는 중에는 끈다 */
  emptyHint?: boolean;
  /** 지도 위쪽에 떠 있는 것(날짜 버튼)의 높이 — 경계를 맞출 때 그만큼 비운다 */
  padTop?: number;
  ariaLabel: string;
  className?: string;
}) {
  const key = process.env.NEXT_PUBLIC_KAKAO_MAP_KEY;
  const ref = useRef<HTMLDivElement>(null);
  const engineRef = useRef<any>(null);
  const lastFitKey = useRef<string>("");
  // 지도 칸이 숨어 있거나 막 커진 때에는 경계를 잘못 맞춘다. 사람이 움직이기 전까지는 칸 크기가 바뀔 때마다 다시 맞춘다
  const refit = useRef<(() => void) | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const pointsKey = points.map((p) => `${p.id}:${p.label}:${p.kind ?? ""}:${p.dim ? 1 : p.mini ? 2 : 0}`).join("|");
  // 부모가 매 렌더 새 배열을 넘겨도 내용이 같으면 다시 그리지 않는다
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stable = useMemo(() => points, [pointsKey]);

  const areas: Area[] = useMemo(() => {
    const groups = new Map<string, AreaItem[]>();
    for (const p of stable) {
      if (hasCoord(p) || !p.sigungu || p.dim) continue;
      const g = groups.get(p.sigungu) ?? [];
      g.push({ id: p.id, label: p.label, name: p.name, kind: p.kind });
      groups.set(p.sigungu, g);
    }
    const out: Area[] = [];
    for (const [id, items] of groups) {
      const s = findSigunguById(id);
      if (s) out.push({ key: id, lat: s.lat, lng: s.lng, name: s.name, items });
    }
    return out;
  }, [stable]);

  // 하루 동선 — 순서대로 잇는다. 한쪽이라도 동네 표지면 옅은 선(approx)
  const segs: Seg[] = useMemo(() => {
    if (!route) return [];
    const pos = stable
      .filter((p) => !p.dim)
      .map((p) => {
        if (hasCoord(p)) return { at: [p.lat, p.lng] as [number, number], approx: false };
        const a = areas.find((x) => x.items.some((it) => it.id === p.id));
        return a ? { at: [a.lat, a.lng] as [number, number], approx: true } : null;
      })
      .filter((x): x is { at: [number, number]; approx: boolean } => x !== null);
    const out: Seg[] = [];
    for (let i = 0; i + 1 < pos.length; i++) {
      const a = pos[i];
      const b = pos[i + 1];
      if (a.at[0] === b.at[0] && a.at[1] === b.at[1]) continue;
      out.push({ a: a.at, b: b.at, approx: a.approx || b.approx });
    }
    return out;
  }, [stable, areas, route]);

  const located = stable.filter(hasCoord);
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
          kakao.maps.event.addListener(map, "zoom_changed", () => declutter(ref.current));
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
          map.on("zoomend", () => declutter(ref.current));
          const stopRefit = () => (refit.current = null);
          map.on("dragstart", stopRefit);
          map.getContainer().addEventListener("click", (e: MouseEvent) => {
            if ((e.target as HTMLElement).closest(".leaflet-control-zoom")) stopRefit();
          });
          ro = new ResizeObserver(() => {
            map.invalidateSize({ pan: false });
            refit.current?.();
          });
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
    const pts = stable.filter(hasCoord);
    const routePts = pts.filter((p) => !p.dim);
    const fitPts: [number, number][] = [
      ...(routePts.length || areas.length ? routePts : pts).map((p) => [p.lat, p.lng] as [number, number]),
      ...areas.map((a) => [a.lat, a.lng] as [number, number]),
    ];
    const shouldFit = lastFitKey.current !== pointsKey;
    lastFitKey.current = pointsKey;
    const sel = pts.find((p) => p.id === selectedId);
    const selArea = sel ? undefined : areas.find((a) => a.items.some((it) => it.id === selectedId));
    const selAt: [number, number] | undefined = sel ? [sel.lat, sel.lng] : selArea ? [selArea.lat, selArea.lng] : undefined;
    const areaMarkup = (a: Area) =>
      areaHtml(
        escapeHtml(a.name),
        a.items.map((it) => ({
          id: escapeHtml(it.id),
          label: escapeHtml(it.label),
          kind: it.kind,
          selected: it.id === selectedId,
        })),
      );
    // 표지 안의 번호를 눌렀으면 그 장소, 글자를 눌렀으면 첫 장소
    const areaClick = (a: Area, target: EventTarget | null) => {
      const hit = (target as HTMLElement | null)?.closest?.("[data-id]")?.getAttribute("data-id");
      onSelectRef.current?.(a.items.find((it) => it.id === hit)?.id ?? a.items[0].id);
    };

    if (eng.type === "leaflet") {
      const { L, map, layer } = eng;
      layer.clearLayers();
      for (const s of segs) {
        L.polyline([s.a, s.b], {
          color: ROUTE_COLOR,
          weight: 3,
          opacity: s.approx ? 0.38 : 0.7,
          dashArray: "1 7",
          lineCap: "round",
          interactive: false,
        }).addTo(layer);
      }
      for (const a of areas) {
        const names = a.items.map((it) => `${it.label}. ${it.name}`).join(", ");
        const marker = L.marker([a.lat, a.lng], {
          icon: areaLabel(L, areaMarkup(a)),
          title: `${a.name} 일대 — ${names}`,
          alt: `${a.name} 일대 — ${names}`,
          keyboard: false,
          zIndexOffset: a === selArea ? 900 : -50,
        }).addTo(layer);
        marker.on("click", (e: any) => areaClick(a, e.originalEvent?.target ?? null));
      }
      // 흐린 핀을 먼저, 선택 핀을 맨 위에
      const ordered = [...pts].sort((a, b) => Number(!!b.dim) - Number(!!a.dim));
      for (const p of ordered) {
        const isSel = p.id === selectedId;
        const marker = L.marker([p.lat, p.lng], {
          icon: numberedPin(L, p.mini && !isSel ? "" : escapeHtml(p.label), { kind: p.kind, selected: isSel, dim: p.dim, mini: p.mini }),
          title: pinName(p),
          alt: pinName(p),
          zIndexOffset: isSel ? 1000 : p.dim ? -100 : p.mini ? -50 : 0,
          keyboard: !p.dim && !p.mini,
        }).addTo(layer);
        marker.getElement()?.setAttribute("data-id", p.id);
        marker.bindTooltip(escapeHtml(pinName(p)), { direction: "top", offset: [0, -16] });
        marker.on("click", () => onSelectRef.current?.(p.id));
      }
      if (shouldFit && fitPts.length) {
        const fit = () => {
          const size = map.getSize();
          if (!size.x || !size.y) return; // 숨어 있는 칸 — 보일 때 다시 불린다
          // 작은 지도(전화기)에서는 여백을 줄여 한 단계 더 가까이 본다
          const pad = Math.round(Math.max(28, Math.min(56, Math.min(size.x, size.y) * 0.16)));
          if (fitPts.length === 1) map.setView(fitPts[0], 12, { animate: false });
          else
            map.fitBounds(fitPts, {
              paddingTopLeft: [Math.max(pad, 44), pad + padTop],
              paddingBottomRight: [Math.max(pad, 44), pad],
              maxZoom: route ? 15 : 13,
              animate: false,
            });
        };
        map.invalidateSize({ pan: false });
        refit.current = fit;
        fit();
      } else if (selAt && !map.getBounds().pad(-0.12).contains(selAt)) {
        // 이미 보이는 핀이면 지도를 움직이지 않는다 — 다른 핀이 화면 밖으로 밀려나지 않게
        map.panTo(selAt);
      }
    } else {
      const { kakao, map } = eng;
      for (const l of eng.layers) l.setMap(null);
      eng.layers = [];
      for (const s of segs) {
        const line = new kakao.maps.Polyline({
          path: [new kakao.maps.LatLng(s.a[0], s.a[1]), new kakao.maps.LatLng(s.b[0], s.b[1])],
          strokeWeight: 3,
          strokeColor: ROUTE_COLOR,
          strokeOpacity: s.approx ? 0.38 : 0.7,
          strokeStyle: "shortdot",
        });
        line.setMap(map);
        eng.layers.push(line);
      }
      for (const a of areas) {
        const el = document.createElement("div");
        el.className = "area-label";
        el.innerHTML = areaMarkup(a);
        el.addEventListener("click", (e) => areaClick(a, e.target));
        const ov = new kakao.maps.CustomOverlay({
          position: new kakao.maps.LatLng(a.lat, a.lng),
          content: el,
          clickable: true,
          zIndex: a === selArea ? 9 : 1,
        });
        ov.setMap(map);
        eng.layers.push(ov);
      }
      for (const p of pts) {
        const isSel = p.id === selectedId;
        const spec = pinSpec({ kind: p.kind, selected: isSel, dim: p.dim, mini: p.mini });
        const el = document.createElement("button");
        el.type = "button";
        el.className = spec.className;
        el.style.cssText = `width:${spec.box}px;height:${spec.box}px;padding:0;cursor:pointer`;
        el.title = pinName(p);
        el.setAttribute("aria-label", pinName(p));
        el.setAttribute("data-id", p.id);
        el.innerHTML = `<span style="--d:${spec.d}px">${p.mini && !isSel ? "" : escapeHtml(p.label)}</span>`;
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
          map.setBounds(b, 48 + padTop, 48, 48, 48);
        }
      } else if (selAt) {
        const at = new kakao.maps.LatLng(selAt[0], selAt[1]);
        if (!map.getBounds().contain(at)) map.panTo(at);
      }
    }
    const raf = requestAnimationFrame(() => declutter(ref.current));
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, stable, pointsKey, areas, segs, selectedId]);

  // 목록에 마우스를 올린 장소 — 다시 그리지 않고 그 핀(또는 표지 속 번호)만 돋운다
  useEffect(() => {
    const root = ref.current;
    if (!ready || !root) return;
    root.querySelectorAll(".is-hover").forEach((el) => el.classList.remove("is-hover"));
    if (!hoverId) return;
    for (const el of root.querySelectorAll("[data-id]")) {
      if (el.getAttribute("data-id") === hoverId) el.classList.add("is-hover");
    }
  }, [ready, hoverId, pointsKey, selectedId, areas]);

  return (
    <div className={`relative isolate overflow-hidden bg-sunken ${className}`}>
      <div ref={ref} className="absolute inset-0 z-0" role="region" aria-label={ariaLabel} />
      {(failed || (ready && nothingToDraw && emptyHint)) && (
        <div className="absolute inset-x-3 top-3 z-[500] rounded-ctl bg-surface px-3.5 py-3 text-[13px] leading-relaxed text-ink-2 shadow-float">
          {failed
            ? "지도를 불러오지 못했어요. 각 장소의 카카오맵·네이버맵 링크로 위치를 확인하세요."
            : "이 목록에는 위치 정보가 있는 장소가 없어요. 각 장소의 지도 링크로 위치를 확인하세요."}
        </div>
      )}
    </div>
  );
}
