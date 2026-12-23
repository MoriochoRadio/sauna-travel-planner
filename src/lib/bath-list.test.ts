import { describe, expect, it } from "vitest";
import { fake, OPEN, world } from "@/ai/fixture";
import { createAtlas } from "@/ai/plan";
import { DEFAULT_FILTERS, inputFor, listBaths, type Filters } from "./bath-list";

const atlas = createAtlas(world());
const ids = (f: Partial<Filters>, near?: { lat: number; lng: number }) => listBaths(atlas, { ...DEFAULT_FILTERS, ...f }, near).map((r) => r.bath.id);

describe("첫 화면 목록", () => {
  it("전국은 지역을 번갈아 보여 준다", () => {
    const rows = listBaths(atlas, DEFAULT_FILTERS);
    const n = new Set(rows.map((r) => r.region)).size;
    expect(new Set(rows.slice(0, n).map((r) => r.region)).size).toBe(n);
  });
  it("내 위치를 알면 가까운 순이다", () => {
    const b = atlas.find("b-late")!;
    const rows = listBaths(atlas, DEFAULT_FILTERS, { lat: b.lat!, lng: b.lng! });
    expect(rows[0].bath.id).toBe("b-late");
    for (let i = 1; i < rows.length; i++) expect(rows[i].km!).toBeGreaterThanOrEqual(rows[i - 1].km!);
  });
  it("그날 쉬는 곳은 빼지 않고 맨 뒤로, 쉴 수 있는 곳은 그 앞으로 보낸다", () => {
    expect(ids({ region: "busan", date: "2026-12-28" }).slice(-1)).toEqual(["b-mon"]); // 월
    expect(ids({ region: "busan", date: "2026-12-29" }).slice(-1)).toEqual(["b-raw"]); // 화
    expect(ids({ region: "busan", date: "2026-12-28" })).toHaveLength(4);
  });
  it("조건은 확인된 것만 통과시킨다", () => {
    expect(ids({ preferences: ["budget"] })).toEqual(["b-mon"]); // 주말 11,000원과 요금을 모르는 곳은 빠진다
    expect(ids({ preferences: ["outdoor_spa"] })).toEqual(["b-spa"]);
    expect(ids({ preferences: ["jjimjil"] }).sort()).toEqual(["b-raw", "s-2"]);
    expect(ids({ onsenFocus: true }).every((id) => atlas.find(id)!.type === "spa")).toBe(true);
    // 예전 공유 주소에만 있는 취향은 목록을 비우지 않는다
    expect(ids({ preferences: ["quiet", "premium", "foodie"] })).toHaveLength(atlas.baths.length);
  });
  it("탕이 없는 지역도 옆 동네로 채우고, 코스 주소는 고른 지역으로 만든다", () => {
    const f: Filters = { ...DEFAULT_FILTERS, region: "sejong" };
    const [row] = listBaths(atlas, f);
    expect(row.bath.region).not.toBe("sejong");
    expect(inputFor(f, row.region, row.bath.id)).toMatchObject({ region: "sejong", anchorSaunaId: row.bath.id });
  });
  it("새 탕이 데이터에 들어오면 목록에 바로 나온다", () => {
    const more = createAtlas([...world(), fake("spa", "ulsan", 0, { id: "new", ...OPEN })]);
    expect(listBaths(more, { ...DEFAULT_FILTERS, region: "ulsan" })[0].bath.id).toBe("new");
  });
});
