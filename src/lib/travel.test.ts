import { describe, expect, it } from "vitest";
import { legBetween, legText, minutesText, totalTravel } from "./travel";

const a = { lat: 35.22, lng: 129.08 };
describe("이동 어림", () => {
  it("아주 가까우면 걸어서, 멀면 차로 적는다", () => {
    expect(legBetween(a, { lat: 35.2225, lng: 129.08 })!.walk).toBe(true);
    const far = legBetween(a, { lat: 35.32, lng: 129.08 })!;
    expect(far.walk).toBe(false);
    expect(far.km).toBeCloseTo(14.5, 0); // 직선 11.1km × 1.3
    expect(legText(far)).toBe("차로 약 30분");
  });
  it("위치를 모르면 지어내지 않는다", () => expect(legBetween(a, {})).toBeUndefined());
  it("위치를 모르는 칸은 건너뛰고 앞뒤를 잇는다", () => {
    const b = { lat: 35.32, lng: 129.08 };
    expect(totalTravel([a, undefined, b])).toEqual(totalTravel([a, b]));
  });
  it("시간을 읽기 좋게 적는다", () => {
    expect(minutesText(45)).toBe("45분");
    expect(minutesText(60)).toBe("1시간");
    expect(minutesText(95)).toBe("1시간 35분");
  });
});
