import { describe, expect, test } from "vitest";
import { bathScope,
  NEARBY, bathCoordProblem, closureReason, detailExclusion, listExclusion, parseFile, pickNearby, rawCommon, rawInfo, rawIntro, regionOf, renderFile, rotateByRegion,
} from "../../scripts/sync-baths-lib.mjs";

// 이름·문장은 전부 테스트용으로 지어낸 것이다
const item = (o: Record<string, string>) => ({ contentid: "1", contenttypeid: "12", title: "가짜온천", lclsSystm1: "EX", lclsSystm3: "EX050100", ...o });

describe("listExclusion", () => {
  test("분류 코드가 온천·찜질방이면 이름과 상관없이 후보", () => {
    expect(listExclusion(item({ title: "가짜랜드" }))).toBeNull();
    expect(listExclusion(item({ title: "가짜랜드", lclsSystm3: "EX050200" }))).toBeNull();
  });
  test.each([
    [{ contenttypeid: "32", title: "가짜온천호텔", lclsSystm3: "AC010100" }, "숙박 시설"],
    [{ contenttypeid: "39", title: "온천식당" }, "음식점"],
    [{ title: "가짜 족욕장" }, "족욕"],
    [{ title: "온천천 산책", lclsSystm3: "VE030500" }, "탕이 아닌 장소"],
    [{ title: "가짜온천 시민공원", lclsSystm3: "VE030500" }, "탕이 아닌 장소"],
    [{ title: "가짜 미용스파", lclsSystm3: "EX050500" }, "미용 스파"],
    [{ title: "가짜온천계곡", lclsSystm1: "NA", lclsSystm3: "NA010100" }, "분류가 탕이 아님"],
    [{ title: "가짜미술관", lclsSystm3: "VE070600" }, "이름에 탕"],
    [{ title: "가짜온천 (폐업)" }, "문 닫음"],
  ])("%o → %s", (o, reason) => expect(listExclusion(item(o as unknown as Record<string, string>))).toContain(reason));
});

describe("closureReason", () => {
  test.each(["가짜온천(폐업)", "현재 운영 중단", "임시 휴관", "잠정 휴장", "2020년 영업 종료함", "리모델링 중", "휴업"])("닫음: %s", (t) => expect(closureReason(t)).not.toBeNull());
  test.each(["영업종료 1시간 전 입장 마감", "06:00~21:00 영업 종료", "매월 둘째 주 화요일 휴업", "정기휴업 월요일", "연중무휴", ""])("닫은 것이 아님: %s", (t) => expect(closureReason(t)).toBeNull());
});

test("detailExclusion: 들어가는 탕이 있다는 설명이 있어야 한다", () => {
  const b = (o: object) => ({ contentid: "1", contenttypeid: "12", title: "가짜스파", lclsSystm3: "EX050100", info: [], fetchedAt: "", ...o });
  expect(detailExclusion(b({ overview: "전신 관리와 피부 관리를 받는 곳" }))).toContain("설명이 없음");
  expect(detailExclusion(b({ overview: "넓은 <b>노천탕</b>이 있다" }))).toBeNull();
  expect(detailExclusion(b({ title: "가짜온천" }))).toBeNull();
  expect(detailExclusion(b({ title: "가짜온천", lclsSystm3: "VE030500", overview: "옛 온천 터" }))).toContain("설명이 없음");
  expect(detailExclusion(b({ title: "가짜온천", intro: { usetime: "운영 중단" } }))).toContain("문 닫음");
  expect(detailExclusion(b({ title: "가짜온천", overview: "현재 폐업 상태이다" }))).toContain("문 닫음");
});

test("regionOf: 시도 이름으로 지역을 찾고 통합 광주·전남은 시군구로 나눈다", () => {
  expect(regionOf("경상북도 경주시 어느로 1")).toBe("gyeongbuk");
  expect(regionOf("전남광주통합특별시 북구 어느로 1")).toBe("gwangju");
  expect(regionOf("전남광주통합특별시 구례군 어느로 1")).toBe("jeonnam");
  expect(regionOf("전라남도 구례군 어느로 1")).toBe("jeonnam");
  expect(regionOf("")).toBeNull();
});

test("좌표가 없거나 한국 밖이면 탕으로 쓰지 않는다", () => {
  expect(bathCoordProblem({ addr1: "서울특별시 중구" }, {})).toBe("좌표 없음");
  expect(bathCoordProblem({ addr1: "서울특별시 중구", mapx: "117.99", mapy: "19.69" }, {})).toBe("대한민국 범위 밖");
  expect(bathCoordProblem({ addr1: "서울특별시 중구", mapx: "126.99", mapy: "37.56" }, {})).toBeNull();
});

test("rotateByRegion: 지역을 번갈아 나열한다", () => {
  const a = ["서울특별시 a", "서울특별시 b", "부산광역시 a", "제주특별자치도 a"].map((addr1) => ({ addr1 }));
  expect(rotateByRegion(a).map((x) => x.addr1)).toEqual(["서울특별시 a", "부산광역시 a", "제주특별자치도 a", "서울특별시 b"]);
});

test("pickNearby: 가까운 순으로 고르고 다른 탕·카페·이상 좌표·반경 밖은 뺀다", () => {
  const [food, sight] = NEARBY;
  const bath = { contentid: "b", mapx: "127", mapy: "37" };
  const at = (contentid: string, dLat: number, o = {}) => ({ contentid, title: contentid, mapx: "127", mapy: String(37 + dLat), ...o });
  const foods = pickNearby([at("far", 0.02), at("cafe", 0.001, { lclsSystm2: "FD05" }), at("near", 0.01), at("out", 1), at("sea", -18)], food, bath, new Set());
  expect(foods.map((f) => [f.item.contentid, f.m])).toEqual([["near", 1112], ["far", 2224]]);
  expect(pickNearby([at("b", 0), at("bath2", 0.01), at("x", 0.01)], sight, bath, new Set(["b", "bath2"])).map((f) => f.item.contentid)).toEqual(["x"]);
  expect(pickNearby(Array.from({ length: 9 }, (_, i) => at(`f${i}`, 0.001 * (i + 1))), food, bath, new Set())).toHaveLength(food.keep);
});

test("원문 필드를 바꾸지 않고, 저장한 파일을 그대로 다시 읽는다", () => {
  const common = rawCommon({ contentid: "1", contenttypeid: "12", title: "가짜 \"온천\"", tel: "", cat1: "", overview: "첫 줄<br>\n둘째 = 줄;\n\n끝" });
  expect(common).toEqual({ contentid: "1", contenttypeid: "12", title: "가짜 \"온천\"", overview: "첫 줄<br>\n둘째 = 줄;\n\n끝" });
  expect(rawIntro({ contentid: "1", contenttypeid: "12", heritage1: "0", usetime: "06:00~<br>", restdate: "" })).toEqual({ usetime: "06:00~<br>" });
  expect(rawInfo([{ infoname: "입 장 료", infotext: "무료", fldgubun: "3" }, { infoname: "", infotext: "" }])).toEqual([{ infoname: "입 장 료", infotext: "무료" }]);
  const data = {
    generatedAt: "2026-01-01T00:00:00.000Z",
    baths: { 1: { contentid: "1", contenttypeid: "12", title: "t", ...common, info: [], fetchedAt: "x" } },
    places: {}, excluded: { 2: { title: "닫음", reason: "문 닫음" } },
  };
  expect(parseFile(renderFile(data))).toEqual(data);
});

// 문장은 전부 지어낸 것이다
describe("bathScope — 코스의 탕 한 칸에 넣을 수 있는 곳인지", () => {
  const b = (o: Record<string, unknown>) => ({
    contentid: "1", contenttypeid: "12", title: "가짜온천", lclsSystm3: "EX050100", overview: "대욕장이 있는 온천이다.",
    intro: { usetime: "06:00~21:00", restdate: "연중무휴" }, info: [{ infoname: "입장료", infotext: "성인 9,000원" }], fetchedAt: "", ...o,
  }) as unknown as Parameters<typeof bathScope>[0];

  test("탕 한 곳이면 넣는다. 이름에 지구·워터가 들어가도 설명을 보고 정한다", () => {
    expect(bathScope(b({}))).toBeNull();
    expect(bathScope(b({ title: "가짜 워터랜드", overview: "온천탕과 물놀이 시설을 함께 갖춘 곳이다.", info: [{ infoname: "입장료", infotext: "온천 대인 9,000원 / 워터 대인 30,000원" }] }))).toBeNull();
  });
  test("탕 여러 곳이 모인 지역은 뺀다", () => {
    expect(bathScope(b({ title: "가짜온천지구", overview: "여러 온천장이 모인 온천 관광단지다." }))).toMatch(/온천 지역/);
    expect(bathScope(b({ intro: { usetime: "업체별 상이" }, info: [] }))).toMatch(/온천 지역/);
  });
  test("탕의 시간·요금이 없는 물놀이장, 객실만 있는 숙소는 뺀다", () => {
    expect(bathScope(b({ title: "가짜파크", overview: "파도풀이 있는 워터파크이다.", info: [{ infoname: "입장료", infotext: "대인 40,000원" }] }))).toMatch(/물놀이장/);
    expect(bathScope(b({ intro: { usetime: "입실 15:00 / 퇴실 11:00" } }))).toMatch(/숙소/);
  });
  test("여는 시간·쉬는 날·요금이 모두 없으면 빼고, 하나라도 적히면 다시 넣는다", () => {
    const none = { intro: { usetime: "홈페이지 참조", restdate: "" }, info: [{ infoname: "주차요금", infotext: "2,000원" }] };
    expect(bathScope(b(none))).toMatch(/적혀 있지 않음/);
    expect(bathScope(b({ ...none, info: [{ infoname: "입장료", infotext: "성인 9,000원" }] }))).toBeNull();
  });
});
