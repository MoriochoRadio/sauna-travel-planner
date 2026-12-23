// sync-baths-lib.mjs 타입 선언 (테스트에서 import할 때 tsc --noEmit가 쓰는 용도)
import type { Anchor } from "./sync-tourapi-lib.mjs";
import type { ExcludedBath, TourBath, TourPlace } from "../src/data/tour-raw";

type Raw = Record<string, string | undefined>;
export interface NearbySpec { key: "food" | "sight" | "stay"; contentTypeId: string; radius: number; rows: number; keep: number; intro: number }
export interface BathsFile {
  generatedAt: string | null;
  baths: Record<string, TourBath>;
  places: Record<string, TourPlace>;
  excluded: Record<string, ExcludedBath>;
}

export const BATH_CLASSES: { code: string; name: string }[];
export const BATH_KEYWORDS: string[];
export const NEARBY: NearbySpec[];
export function plain(s: unknown): string;
export function listExclusion(item: Raw): string | null;
export function closureReason(text: string | undefined): string | null;
export function detailExclusion(bath: Partial<TourBath>): string | null;
export function bathScope(bath: Partial<TourBath>): string | null;
export function regionOf(addr: string | undefined): string | null;
export function bathCoordProblem(item: Raw, anchors: Record<string, Anchor[]> | undefined): string | null;
export function rotateByRegion<T extends { addr1?: string }>(items: T[]): T[];
export function pickNearby(items: Raw[], spec: NearbySpec, bath: Raw, bathIds: Set<string>): { item: Raw; m: number }[];
export function rawPlace(i: Raw): Raw;
export function rawCommon(i: Raw): Raw;
export function rawIntro(i: Raw): Raw;
export function rawInfo(items: Raw[]): { infoname?: string; infotext?: string }[];
export function renderFile(data: BathsFile): string;
export function parseFile(src: string): BathsFile;
