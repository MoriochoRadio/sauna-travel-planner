import { describe, expect, it } from "vitest";
import { josa, withJosa } from "./josa";

describe("josa", () => {
  it("받침이 없으면 를·가·는·와·예요", () => {
    expect(withJosa("바다 사우나", "을/를")).toBe("바다 사우나를");
    expect(josa("바다 시티", "이/가")).toBe("가");
    expect(josa("온천 (본사)", "과/와")).toBe("와");
    expect(withJosa("사우나", "이에요/예요")).toBe("사우나예요");
  });
  it("받침이 있으면 을·이·은·과·이에요", () => {
    expect(withJosa("산온천", "을/를")).toBe("산온천을");
    expect(withJosa("산마을", "은/는")).toBe("산마을은");
    expect(withJosa("찜질방", "이에요/예요")).toBe("찜질방이에요");
  });
  it("한글로 끝나지 않으면 받침 없는 쪽을 쓴다", () => {
    expect(withJosa("Spa 24", "을/를")).toBe("Spa 24를");
    expect(josa("", "을/를")).toBe("를");
  });
});
