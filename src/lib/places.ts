import type { Place } from "@/data/schema";

/**
 * 코스 한 줄(stop)이 어떤 종류의 시간인지.
 * 색과 아이콘은 이 종류만 뜻한다(탕=열탕 주홍, 식사=황토, 볼거리=초록, 숙소=청색).
 */
export type StopKind = "bath" | "meal" | "sight" | "stay";

const BATH_TYPES: Place["type"][] = ["sauna", "jjimjilbang", "spa"];

export function stopKind(place: Pick<Place, "type"> | undefined, title = "", reason = ""): StopKind {
  if (place) {
    if (BATH_TYPES.includes(place.type)) return "bath";
    if (place.type === "restaurant") return "meal";
    if (place.type === "lodging") return "stay";
    return "sight";
  }
  // 장소 데이터 없이 이름만 있는 줄("자유 식사" 등)
  const text = `${title} ${reason}`;
  if (/식사|점심|저녁|아침|맛집|한 끼/.test(text)) return "meal";
  if (/숙소|호텔|리조트|펜션/.test(text)) return "stay";
  if (/온천|사우나|찜질|스파|입욕/.test(title)) return "bath";
  return "sight";
}

const PLACE_TYPE_LABEL: Record<Place["type"], string> = {
  sauna: "사우나",
  jjimjilbang: "찜질방",
  spa: "온천·스파",
  restaurant: "식사",
  attraction: "볼거리",
  lodging: "숙소",
};

export function kindLabel(kind: StopKind, place?: Pick<Place, "type">): string {
  if (place) return PLACE_TYPE_LABEL[place.type];
  return { bath: "온천·사우나", meal: "식사", sight: "볼거리", stay: "숙소" }[kind];
}

export function placeTypeLabel(type: Place["type"]): string {
  return PLACE_TYPE_LABEL[type] ?? type;
}

type Locatable = Pick<Place, "name" | "city" | "lat" | "lng">;

export function kakaoMapUrl(p: Locatable): string {
  if (typeof p.lat === "number" && typeof p.lng === "number") {
    // 이름이 붙은 핀으로 연다. 이름 속 쉼표는 주소 구분자와 헷갈려 뺀다
    return `https://map.kakao.com/link/map/${encodeURIComponent(p.name.replace(/,/g, " "))},${p.lat},${p.lng}`;
  }
  return `https://map.kakao.com/?q=${encodeURIComponent(p.name + " " + p.city)}`;
}

/** 네이버 지도는 좌표로 열면 이름 없는 점만 뜬다 — 이름과 동네로 찾는다 */
export function naverMapUrl(p: Locatable): string {
  return `https://map.naver.com/p/search/${encodeURIComponent(`${p.name} ${p.city.split(" ").slice(-1)[0]}`)}`;
}

/** 카카오맵 길찾기 — 이 장소를 도착지로 */
export function kakaoRouteUrl(p: Locatable): string | undefined {
  if (typeof p.lat !== "number" || typeof p.lng !== "number") return undefined;
  return `https://map.kakao.com/link/to/${encodeURIComponent(p.name.replace(/,/g, " "))},${p.lat},${p.lng}`;
}

/** 장소 데이터가 없는 줄은 이름으로 검색한다 */
export function kakaoSearchUrl(q: string): string {
  return `https://map.kakao.com/?q=${encodeURIComponent(q)}`;
}

/** 두 좌표 사이 직선거리(km). 길 따라 걷는 거리가 아니므로 화면에는 "직선"이라고 쓴다. */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** 1km 미만은 m 단위(50m 단위 반올림), 그 이상은 소수 한 자리 km */
export function formatDistance(km: number): string {
  if (km < 0.975) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)}m`;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)}km`;
}
