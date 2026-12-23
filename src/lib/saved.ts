/** 저장한 코스 — 이 브라우저에만 둔다. 코스는 공유 주소(쿼리)로 완전히 되살아나므로 주소만 적는다. */
export type SavedCourse = { q: string; title: string; sub: string; at: string };

export const SAVED_KEY = "sauna-planner:saved:v1";
const MAX = 30;

const isSaved = (x: unknown): x is SavedCourse =>
  !!x && typeof x === "object" && ["q", "title", "sub", "at"].every((k) => typeof (x as Record<string, unknown>)[k] === "string");

export function readSaved(storage: Pick<Storage, "getItem">): SavedCourse[] {
  try {
    const raw = JSON.parse(storage.getItem(SAVED_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter(isSaved).slice(0, MAX) : [];
  } catch {
    return [];
  }
}

/** 저장하거나(맨 앞) 이미 있으면 뺀다. 저장 공간이 막혀 있으면 null */
export function toggleSaved(storage: Pick<Storage, "getItem" | "setItem">, course: SavedCourse): SavedCourse[] | null {
  const list = readSaved(storage);
  const rest = list.filter((c) => c.q !== course.q);
  const next = rest.length < list.length ? rest : [course, ...rest].slice(0, MAX);
  try {
    storage.setItem(SAVED_KEY, JSON.stringify(next));
    return next;
  } catch {
    return null;
  }
}
