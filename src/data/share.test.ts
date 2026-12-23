import { describe, expect, it } from "vitest";
import { decodeInputFromQuery, encodeInputToQuery, shareUrl } from "./share";
import { NOTE_MAX, PlannerInputSchema, type PlannerInput } from "./schema";

const input: PlannerInput = {
  region: "busan",
  sigungu: "busan-중구",       // 시군구 id에 한글이 들어간다
  days: 2,
  preferences: ["quiet", "foodie"],
  note: "부모님과 함께 & 조용한 곳",
  onsenFocus: true,
  includeLodging: false,
};

describe("공유 URL", () => {
  it("한글 시군구 id를 인코딩한다", () => {
    // 손으로 조립하면 인코딩이 빠져 공유 링크가 깨진다.
    const qs = encodeInputToQuery(input);
    expect(qs).not.toContain("중구");
    expect(qs).toContain("busan-%EC%A4%91%EA%B5%AC");
  });

  it("인코딩 → 디코딩 왕복이 원본과 같다", () => {
    expect(decodeInputFromQuery(encodeInputToQuery(input))).toEqual(input);
  });

  it("&·# 같은 구분자가 든 메모도 깨지지 않는다", () => {
    const tricky = { ...input, note: "a&b#c=d" };
    expect(decodeInputFromQuery(encodeInputToQuery(tricky))?.note).toBe("a&b#c=d");
  });

  it("shareUrl은 절대 주소를 만든다", () => {
    const url = shareUrl("https://example.com", input);
    expect(url.startsWith("https://example.com/?")).toBe(true);
    expect(decodeInputFromQuery(new URL(url).search.slice(1))).toEqual(input);
  });

  it("입력 스키마 상한을 넘는 링크도 열린다 — 긴 메모는 자르고 중복 취향은 한 번만", () => {
    const qs = new URLSearchParams({
      region: "busan", days: "1", note: "가".repeat(NOTE_MAX + 50),
      prefs: Array(20).fill("quiet").join(","),
    }).toString();
    const decoded = decodeInputFromQuery(qs)!;
    expect(decoded.note).toHaveLength(NOTE_MAX);
    expect(decoded.preferences).toEqual(["quiet"]);
    expect(PlannerInputSchema.safeParse(decoded).success).toBe(true);
  });

  it("날짜와 바꾼 칸도 왕복한다", () => {
    const full = { ...input, date: "2026-12-26", picks: { "1-lunch": "tour-12345", "2-stay": "api-abc12" } };
    const qs = encodeInputToQuery(full);
    expect(decodeInputFromQuery(qs)).toEqual(full);
    expect(qs).toContain("picks=1-lunch%7Etour-12345.2-stay%7Eapi-abc12");
  });

  it("날짜와 바꾼 칸이 엉뚱하면 그 부분만 버리고 연다", () => {
    const d = decodeInputFromQuery("region=busan&days=1&date=2026-02-30&picks=9-lunch~x.1-lunch~ok.junk")!;
    expect(d.date).toBeUndefined();
    expect(d.picks).toEqual({ "1-lunch": "ok" });
  });

  it("없는 지역은 열지 않는다", () => expect(decodeInputFromQuery("region=tokyo&days=1")).toBeNull());
});
