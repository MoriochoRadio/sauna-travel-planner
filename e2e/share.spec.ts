import { expect, test } from "@playwright/test";

// 예전에 공유한 주소(?region=daegu&days=2&prefs=premium)도 그대로 열린다
test("공유 URL로 진입하면 그 조건으로 코스가 바로 뜬다", async ({ page }) => {
  await page.goto("/?region=daegu&days=2&prefs=premium");
  await expect(page.getByRole("heading", { level: 1, name: "대구 1박 2일 코스" })).toBeVisible();
  await expect(page.getByRole("button", { name: /코스 공유 URL 복사/ })).toBeVisible();
});

test("지도 링크가 모든 장소에 있고 그 자리를 바로 연다", async ({ page }) => {
  await page.goto("/?region=jeju&days=1");
  await expect(page.getByRole("heading", { level: 1, name: "제주 당일 코스" })).toBeVisible();
  const stops = page.locator("section[aria-labelledby=course-title] ol > li button[aria-expanded=false]:not([aria-label])");
  const count = await stops.count();
  expect(count).toBeGreaterThan(0); // 근처에 등록된 곳이 없는 칸은 비어 있을 수 있다
  for (let i = 0; i < count; i++) {
    await stops.nth(i).click();
    await expect(page.locator('a[href^="https://map.kakao.com/link/map/"]')).toHaveCount(1);
    await expect(page.locator('a[href^="https://map.kakao.com/link/to/"]')).toHaveCount(1);
    await page.locator("section[aria-labelledby=course-title] ol > li button[aria-expanded=true]:not([aria-label])").click();
  }
});

test("저장한 코스가 첫 화면에 남고, 눌러 다시 열고, 지울 수 있다", async ({ page }) => {
  await page.goto("/?region=gyeongbuk&days=2&date=2027-01-09");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("button", { name: "저장됨" })).toHaveAttribute("aria-pressed", "true");

  await page.goto("/");
  await expect(page.getByRole("heading", { name: /저장한 코스/ })).toBeVisible();
  await page.getByRole("link", { name: /경북 1박 2일 코스/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "경북 1박 2일 코스" })).toBeVisible();
  await page.goBack();
  await page.getByRole("button", { name: /저장 지우기/ }).click();
  await expect(page.getByRole("heading", { name: /저장한 코스/ })).toHaveCount(0);
});
