/**
 * Leaflet(+ OpenStreetMap)을 필요할 때 한 번만 불러온다. API 키가 필요 없어,
 * 카카오 지도 키가 없을 때도 지도를 보여 줄 수 있다.
 * RegionMapPicker(시군구 고르기)와 MapEmbed(사우나 위치)가 함께 쓴다.
 */
let leafletLoading: Promise<any> | null = null;

export function loadLeaflet(): Promise<any> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  const w = window as any;
  if (w.L) return Promise.resolve(w.L);
  if (leafletLoading) return leafletLoading;
  leafletLoading = new Promise((resolve, reject) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
    link.integrity = "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=";
    link.crossOrigin = "";
    document.head.appendChild(link);
    const s = document.createElement("script");
    s.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    s.integrity = "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=";
    s.crossOrigin = "";
    s.onload = () => resolve(w.L);
    s.onerror = () => {
      leafletLoading = null; // 다음 시도에서 다시 받을 수 있게
      reject(new Error("leaflet load fail"));
    };
    document.head.appendChild(s);
  });
  return leafletLoading;
}

// 전국 모드는 마커가 230개+라 클러스터링 없이는 수도권 등에서 마커가 겹쳐 클릭이 불가능해진다.
let clusterLoading: Promise<void> | null = null;

export function loadMarkerCluster(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  const w = window as any;
  if (w.L?.markerClusterGroup) return Promise.resolve();
  if (clusterLoading) return clusterLoading;
  clusterLoading = new Promise((resolve, reject) => {
    for (const href of [
      "https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.css",
      "https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.Default.css",
    ]) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      document.head.appendChild(link);
    }
    const s = document.createElement("script");
    s.src = "https://unpkg.com/leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js";
    s.onload = () => resolve();
    s.onerror = () => {
      clusterLoading = null;
      reject(new Error("markercluster load fail"));
    };
    document.head.appendChild(s);
  });
  return clusterLoading;
}

/** OSM 타일 정책: 단일 호스트, 저작권 페이지로 링크한 출처 표기 */
export function addOsmTiles(L: any, map: any) {
  // 출처 줄에는 지도 데이터 저작권만 둔다(라이브러리 이름·깃발 접두어는 뺀다)
  map.attributionControl?.setPrefix(false);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 18,
  }).addTo(map);
}

export type PinKind = "bath" | "meal" | "sight" | "stay";

/** 핀이 차지하는 터치 상자(px). 보이는 원은 26~30px이지만 누르는 면은 40px로 둔다. */
export const PIN_BOX = 40;

/** 번호 핀의 class·보이는 지름 — Leaflet과 카카오 지도가 같은 값을 쓴다 */
export function pinSpec(opts: { kind?: PinKind; selected?: boolean; dim?: boolean; mini?: boolean } = {}) {
  const d = opts.selected ? 30 : opts.dim ? 12 : opts.mini ? 14 : 26;
  const box = opts.dim ? 14 : opts.mini && !opts.selected ? 28 : PIN_BOX;
  const className = [
    "pin",
    opts.kind ? `pin--${opts.kind}` : "pin--muted",
    opts.selected ? "pin--sel" : "",
    opts.dim ? "pin--dim" : "",
  ]
    .filter(Boolean)
    .join(" ");
  return { className, box, d };
}

/** 번호 핀. 색은 장소 종류(kind), 선택된 핀은 조금 크게, 다른 날 핀은 작고 흐리게. */
export function numberedPin(
  L: any,
  label: string,
  opts: { kind?: PinKind; selected?: boolean; dim?: boolean; mini?: boolean } = {},
) {
  const { className, box, d } = pinSpec(opts);
  return L.divIcon({
    className,
    html: `<span style="--d:${d}px">${label}</span>`,
    iconSize: [box, box],
    iconAnchor: [box / 2, box / 2],
  });
}

/**
 * 좌표가 없는 장소 표지의 안쪽 HTML — 시군구 중심에 "① ④ 수영구 일대"처럼 번호 점과 동네 이름을 함께 둔다.
 * 번호 점의 색은 장소 종류, 점선 테두리는 "정확한 위치가 아니라 동네까지만 안다"는 뜻이다.
 * items의 label·id와 name은 호출하는 쪽에서 escapeHtml을 거친 값이어야 한다.
 */
export function areaHtml(
  name: string,
  items: { id: string; label: string; kind?: PinKind; selected?: boolean }[],
): string {
  const dots = items
    .map(
      (it) =>
        `<i class="area-no ${it.kind ? `pin--${it.kind}` : "pin--muted"}${it.selected ? " area-no--sel" : ""}" data-id="${it.id}">${it.label}</i>`,
    )
    .join("");
  return `<span class="area">${dots}<b>${name} 일대</b></span>`;
}

export function areaLabel(L: any, html: string) {
  return L.divIcon({ className: "area-label", html, iconSize: [0, 0] });
}
