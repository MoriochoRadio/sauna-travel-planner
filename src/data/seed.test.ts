import { describe, expect, test } from "vitest";
import { packPlaces, toCore, toDetail, unpackPlaces } from "./client";
import { PlaceSchema } from "./schema";
import { regions, sitePlaces, toBath, toListed, toNearby } from "./seed";
import type { TourBath } from "./tour-raw";
import { findSigungu } from "./sigungu";

// 가짜 탕 (실제 업소 정보 아님)
const raw = (o: Partial<TourBath> = {}): TourBath => ({
  contentid: "77", contenttypeid: "12", title: "가짜온천 [우수업소]", addr1: "충청남도 아산시 어느로 1", mapx: "127.0001234567", mapy: "36.7801234567",
  lclsSystm3: "EX050100", modifiedtime: "20260407101010", firstimage: "http://example.com/a.jpg", cpyrhtDivCd: "Type3",
  overview: "가짜온천은 지하 500m에서 끌어올린 온천수를 쓴다. 피로 회복에 효과가 있다. 노천탕과 찜질방을 갖추고 있다.",
  intro: { usetime: "06:00~21:00", restdate: "매주 월요일" }, info: [{ infoname: "입장료", infotext: "성인 9,000원" }],
  fetchedAt: "2026-12-23T00:00:00Z", ...o,
});

describe("관광공사 원문 → 화면용 탕", () => {
  test("확인된 값과 원문을 함께 담고, 효능 문장은 싣지 않는다", () => {
    const p = toBath(raw())!;
    expect(p).toMatchObject({
      id: "tour-77", name: "가짜온천", type: "spa", region: "chungnam", city: "충남 아산시", lat: 36.7801, lng: 127.0001,
      closed: { days: [1] }, closedText: "매주 월요일", hoursText: "06:00~21:00", fee: { weekday: 9000, weekend: 9000 }, feeText: "성인 9,000원",
      tags: ["노천탕", "찜질방"], photo: { src: "https://example.com/a.jpg", license: "Type3" }, updated: "2026-04-07", nearbyPending: true,
    });
    expect(p.about).not.toMatch(/피로|효과/);
    expect(PlaceSchema.safeParse(p).success).toBe(true);
  });
  test("뜻이 하나로 정해지지 않으면 값은 비우고 원문만 남긴다", () => {
    const p = toBath(raw({ intro: { usetime: "상시 영업", restdate: "시설별 상이" }, info: [{ infoname: "입장료", infotext: "성인 8,000원 ~ 12,000원" }] }))!;
    expect(p.hours ?? p.closed ?? p.fee).toBeUndefined();
    expect(p).toMatchObject({ hoursText: "상시 영업", closedText: "시설별 상이", feeText: "성인 8,000원 ~ 12,000원" });
  });
  test("이용 조건을 모르는 사진은 쓰지 않는다", () => expect(toBath(raw({ cpyrhtDivCd: "" }))!.photo).toBeUndefined());
  test("온천 지역은 탕으로 쓰지 않는다", () => {
    expect(toBath(raw({ title: "가짜온천지구", overview: "가짜 온천지구는 여러 온천이 모인 온천 관광 단지다." }))).toBeUndefined();
  });
  test("주변을 받으면 준비 중 표시가 사라진다", () => expect(toBath(raw({ nearbyAt: "2026-12-30T00:00:00Z" }))!.nearbyPending).toBeUndefined());
});

describe("주변 장소", () => {
  test("분류체계로 이름을 붙이고, 그 칸과 맞지 않는 곳은 뺀다", () => {
    const at = (o: Partial<TourBath>) => toNearby(raw({ title: "가짜 장소", ...o }));
    expect(at({ contenttypeid: "39", lclsSystm3: "FD010100" })).toMatchObject({ type: "restaurant", summary: "아산시 한식" });
    expect(at({ contenttypeid: "39", lclsSystm3: "FD030100" })).toBeUndefined();
    expect(at({ contenttypeid: "12", lclsSystm3: "VE010300" })).toBeUndefined();
    expect(at({ contenttypeid: "12", lclsSystm3: "NA020900", intro: { usetime: "상시 개방" } })!.hours!.weekday).toEqual({ opensAt: "00:00", closesAt: "24:00" });
  });
  test("지역 목록에서는 관광공사 값만 쓴다 (스크립트가 채운 소개·가격대·시설 추측은 버린다)", () => {
    const p = toListed({
      id: "seoul-hotel-api-1", name: "가짜 호텔", type: "lodging", region: "seoul", city: "서울특별시 중구", summary: "온천이 좋은 곳", tags: ["온천"], priceLevel: "mid",
      source: "tourapi", address: "서울특별시 중구 어느로 1", lat: 37.56, lng: 126.99, hasOnsen: true, openHours: "24시간", highlights: ["좋음"],
    })!;
    expect(p).toMatchObject({ summary: "중구 숙소", sigungu: "seoul-중구" });
    expect(p.hasOnsen ?? p.openHours ?? p.priceLevel ?? p.highlights).toBeUndefined();
  });
});

describe("지금 레포의 데이터 — 새 데이터가 들어와도 지켜져야 하는 것", () => {
  test("모든 장소가 스키마에 맞고 id가 겹치지 않으며, 공유 주소 구분자를 쓰지 않는다", () => {
    for (const p of sitePlaces) {
      expect(PlaceSchema.safeParse(p).success, p.id).toBe(true);
      expect(p.id).not.toMatch(/[.~]/);
    }
    expect(new Set(sitePlaces.map((p) => p.id)).size).toBe(sitePlaces.length);
  });
  test("지역 18곳이 늘 있고, 장소의 시군구는 그 지역 안에 있다", () => {
    expect(regions).toHaveLength(18);
    for (const r of regions) for (const p of r.places) {
      if (p.sigungu) expect(p.sigungu.split("-")[0], p.name).toBe(r.id === "gyeongju" ? "gyeongbuk" : r.id);
    }
  });
  test("소개 문장에 효능·치료 이야기가 없다", () => {
    for (const p of sitePlaces) expect(`${p.summary} ${p.about ?? ""}`, p.name).not.toMatch(/효능|효과|효험|치료|치유|질환|신경통|관절|피부|피로|건강|면역|혈액/);
  });
  test("첫 화면용과 상세용을 합치면 빠지는 화면 정보가 없다", () => {
    for (const p of sitePlaces) {
      const { source: _source, ...rest } = p;
      expect({ ...toCore(p), ...toDetail(p) }).toEqual(rest);
    }
  });
  test("묶어 보낸 값을 풀면 그대로다", () => {
    expect(unpackPlaces(JSON.parse(JSON.stringify(packPlaces(sitePlaces))))).toEqual(sitePlaces.map(toCore));
    expect(unpackPlaces(packPlaces([]))).toEqual([]);
  });
});

test("광주·전남 통합 주소도 시군구로 이어진다", () => {
  expect(findSigungu("전남광주통합특별시 화순군", "jeonnam")).toBe("jeonnam-화순군");
});
