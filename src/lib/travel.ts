import type { Place } from "@/data/schema";
import { distanceKm } from "./places";

export type Leg = { km: number; min: number; walk: boolean };

const located = (p?: Pick<Place, "lat" | "lng">): p is { lat: number; lng: number } =>
  typeof p?.lat === "number" && typeof p?.lng === "number";

/**
 * 두 곳 사이 이동을 어림한다. 길찾기 API를 쓰지 않으므로 직선거리에 1.3을 곱해 길 거리로 보고,
 * 가까우면 시내 속도, 멀면 국도 속도로 나눈다. 화면에는 늘 "약"을 붙인다.
 */
export function legBetween(a?: Pick<Place, "lat" | "lng">, b?: Pick<Place, "lat" | "lng">): Leg | undefined {
  if (!located(a) || !located(b)) return undefined;
  const km = distanceKm(a, b) * 1.3;
  if (km <= 1.2) return { km, min: Math.max(1, Math.round((km / 4) * 60)), walk: true };
  const speed = km <= 5 ? 22 : km <= 20 ? 35 : 50;
  const min = 3 + (km / speed) * 60;
  return { km, min: min < 20 ? Math.round(min) : Math.round(min / 5) * 5, walk: false };
}

export function legText(l: Leg): string {
  return `${l.walk ? "걸어서" : "차로"} 약 ${minutesText(l.min)}`;
}

export function minutesText(min: number): string {
  if (min < 60) return `${min}분`;
  const m = min % 60;
  return `${Math.floor(min / 60)}시간${m ? ` ${m}분` : ""}`;
}

/** 들르는 순서대로 이은 이동 합계 */
export function totalTravel(stops: (Pick<Place, "lat" | "lng"> | undefined)[]): { km: number; min: number } {
  let km = 0;
  let min = 0;
  let prev: Pick<Place, "lat" | "lng"> | undefined;
  for (const s of stops) {
    if (!located(s)) continue;
    const l = legBetween(prev, s);
    if (l) {
      km += l.km;
      min += l.min;
    }
    prev = s;
  }
  return { km, min };
}
