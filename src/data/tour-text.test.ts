import { describe, expect, test } from "vitest";
import { aboutText, facilityTags, isOnsen } from "./tour-text";

// 문장은 전부 지어낸 것이다
describe("소개 문장 고르기", () => {
  test("사실을 적은 문장만 원문 그대로, 많아야 둘 고른다", () => {
    const t = aboutText("가짜탕은 지하 600m에서 끌어올린 온천수를 사용한다. 1층은 여탕, 2층은 남탕으로 구성되어 있다. 3층에는 식당이 위치해 있다.");
    expect(t).toBe("가짜탕은 지하 600m에서 끌어올린 온천수를 사용한다. 1층은 여탕, 2층은 남탕으로 구성되어 있다.");
  });
  test.each([
    "온천수는 신경통과 피부 질환에 효과가 있어 하루 두 번 사용한다.", "유황 성분이 피로를 풀어 주는 시설이 있다.", "국내 최대 규모로 시설을 갖춘 유명한 곳이다.",
    "2027년 3월 예정으로 새 시설이 위치할 계획이다.", "가족과 함께 특별한 추억을 만들 수 있는 시설이 있다.", "", undefined,
  ])("효능·자랑·지난 이야기는 싣지 않는다: %s", (s) => expect(aboutText(s)).toBeUndefined());
  test("앞 문장이 빠지면 이어 받는 문장도 빠진다", () => {
    expect(aboutText("국내 최고의 온천이다. 또한 2층에는 식당이 위치해 있다.")).toBeUndefined();
  });
});

test("시설 표시 — 없다고 적힌 줄은 세지 않는다", () => {
  expect(facilityTags("노천탕과 찜질방이 있다. 수영장은 없다.", undefined, "가족탕 30,000원")).toEqual(["노천탕", "찜질방", "가족탕"]);
  expect(facilityTags("동네 목욕탕이다.")).toEqual([]);
});

test("온천이라고 말할 때만 온천으로 본다", () => {
  expect(isOnsen("가짜온천", undefined)).toBe(true);
  expect(isOnsen("가짜랜드", "지하에서 솟는 온천수를 쓴다.")).toBe(true);
  expect(isOnsen("가짜사우나", "바닷물을 데워 쓴다.")).toBe(false);
});
