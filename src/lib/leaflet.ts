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
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 18,
  }).addTo(map);
}

/** 번호 핀. 색은 장소 종류(kind), 선택된 핀은 조금 크게, 다른 날 핀은 작고 흐리게. */
export function numberedPin(
  L: any,
  label: string,
  opts: { kind?: "bath" | "meal" | "sight" | "stay"; selected?: boolean; dim?: boolean } = {}
) {
  const size = opts.dim ? 14 : opts.selected ? 30 : 26;
  const cls = ["pin", opts.kind ? `pin--${opts.kind}` : "pin--muted", opts.selected ? "pin--sel" : "", opts.dim ? "pin--dim" : ""]
    .filter(Boolean)
    .join(" ");
  return L.divIcon({
    className: cls,
    html: `<span>${label}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

/** 좌표가 없는 장소를 시군구 중심에 "해운대구 일대 · 2, 3"처럼 표시하는 글자 표지 */
export function areaLabel(L: any, html: string) {
  return L.divIcon({ className: "area-label", html: `<span>${html}</span>`, iconSize: [0, 0] });
}
