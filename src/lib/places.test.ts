import { describe, it, expect } from "vitest";
import { stopKind, kindLabel, kakaoMapUrl, distanceKm, formatDistance } from "./places";

describe("stopKind — 코스 한 줄의 종류", () => {
  it("장소 유형으로 정한다 (식당이 사우나로 표시되던 문제)", () => {
    expect(stopKind({ type: "restaurant" })).toBe("meal");
    expect(stopKind({ type: "attraction" })).toBe("sight");
    expect(stopKind({ type: "lodging" })).toBe("stay");
    expect(stopKind({ type: "spa" })).toBe("bath");
    expect(stopKind({ type: "jjimjilbang" })).toBe("bath");
  });

  it("장소 데이터가 없으면 이름과 설명으로 짐작한다", () => {
    expect(stopKind(undefined, "자유 식사")).toBe("meal");
    expect(stopKind(undefined, "동래 온천장 골목 점심")).toBe("meal");
    expect(stopKind(undefined, "영화의전당 주변 산책")).toBe("sight");
    expect(stopKind(undefined, "설악 온천")).toBe("bath");
  });

  it("라벨은 장소 유형이 있으면 그것을 쓴다", () => {
    expect(kindLabel("bath", { type: "jjimjilbang" })).toBe("찜질방");
    expect(kindLabel("stay")).toBe("숙소");
  });
});

describe("지도 링크", () => {
  it("좌표가 없으면 이름 검색으로 연다", () => {
    expect(kakaoMapUrl({ name: "허심청", city: "부산 동래구" })).toBe(
      "https://map.kakao.com/?q=" + encodeURIComponent("허심청 부산 동래구"),
    );
  });
});

describe("직선거리", () => {
  it("허심청 → 해운대 해수욕장은 약 9km", () => {
    const d = distanceKm({ lat: 35.2206, lng: 129.0828 }, { lat: 35.1587, lng: 129.1604 });
    expect(d).toBeGreaterThan(9);
    expect(d).toBeLessThan(11);
  });

  it("짧은 거리는 m, 긴 거리는 km로 쓴다", () => {
    expect(formatDistance(0.43)).toBe("450m");
    expect(formatDistance(0.01)).toBe("50m");
    expect(formatDistance(2.34)).toBe("2.3km");
    expect(formatDistance(23.6)).toBe("24km");
  });
});
