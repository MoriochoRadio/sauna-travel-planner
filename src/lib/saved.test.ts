import { describe, expect, it } from "vitest";
import { readSaved, SAVED_KEY, toggleSaved } from "./saved";

const store = (init?: string) => {
  const m = new Map<string, string>(init === undefined ? [] : [[SAVED_KEY, init]]);
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const course = (q: string) => ({ q, title: "부산 당일 코스", sub: "가짜 온천", at: "2026-12-23" });

describe("저장한 코스", () => {
  it("저장하면 맨 앞에 오고, 한 번 더 누르면 빠진다", () => {
    const s = store();
    toggleSaved(s, course("a"));
    toggleSaved(s, course("b"));
    expect(readSaved(s).map((c) => c.q)).toEqual(["b", "a"]);
    toggleSaved(s, course("b"));
    expect(readSaved(s).map((c) => c.q)).toEqual(["a"]);
  });

  it("깨진 값이 들어 있어도 빈 목록으로 연다", () => {
    expect(readSaved(store("{not json"))).toEqual([]);
    expect(readSaved(store('{"a":1}'))).toEqual([]);
    expect(readSaved(store('[{"q":"a"},null]'))).toEqual([]);
  });

  it("저장 공간이 막혀 있으면 null로 알린다", () => {
    const s = { getItem: () => null, setItem: () => { throw new Error("QuotaExceededError"); } };
    expect(toggleSaved(s, course("a"))).toBeNull();
  });
});
