import { describe, expect, it } from "vitest";
import { isBathCategory, kakaoToPlace } from "./kakao";

const d = (place_name: string, category_name: string, category_group_code = "") => ({
  id: "77", place_name, category_name, category_group_code, x: "129.08", y: "35.22", road_address_name: "부산 동래구 어느로 1",
});

describe("카카오 검색 결과 고르기", () => {
  it("'스파'로 딸려 온 피부관리실·병원·네일숍은 뺀다", () => {
    expect(isBathCategory(d("더스파 피부관리", "가정,생활 > 미용 > 피부관리"))).toBe(false);
    expect(isBathCategory(d("스파네일", "가정,생활 > 미용 > 네일샵"))).toBe(false);
    expect(isBathCategory(d("스파의원", "의료,건강 > 병원", "HP8"))).toBe(false);
  });
  it("목욕탕·찜질방·온천은 남긴다", () => {
    expect(isBathCategory(d("가짜사우나", "가정,생활 > 목욕,찜질 > 사우나"))).toBe(true);
    expect(isBathCategory(d("가짜온천", "여행 > 관광,명소 > 온천"))).toBe(true);
    expect(isBathCategory({})).toBe(true);
  });
  it("호텔 안 사우나는 숙소가 아니라 탕으로 본다", () => {
    const p = kakaoToPlace(d("가짜호텔 사우나", "가정,생활 > 목욕,찜질 > 사우나"), "busan", "busan-동래구", 1);
    expect(p.type).toBe("sauna");
    expect(p.id).toBe("kk-busan-busan-동래구-s-77");
  });
});
