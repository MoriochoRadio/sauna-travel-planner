import { expect, test, type Page } from "@playwright/test";

const list = (page: Page) => page.getByRole("list", { name: "탕과 코스" });

// 뒤로 가기·새로 고침에서 고르던 것이 사라지지 않는지
test("코스를 열면 주소가 공유 URL이 되고, 뒤로 가면 보던 목록으로 돌아간다", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("지역 선택", { exact: true }).selectOption("jeju");
  await page.getByRole("button", { name: "1박 2일" }).click();
  await list(page).getByRole("button").first().click();
  await expect(page.getByRole("heading", { level: 1, name: "제주 1박 2일 코스" })).toBeVisible();

  // 주소에 코스 조건이 적힌다 — 주소 표시줄을 그대로 복사해도 공유 링크가 된다
  await expect(page).toHaveURL(/\?region=jeju&days=2/);
  await expect(page).toHaveTitle(/제주 1박 2일 코스/);

  await page.goBack();
  await expect(page.getByRole("heading", { name: /제주 탕/ })).toBeVisible();
  await expect(page).not.toHaveURL(/region=/);
  await expect(page.getByLabel("지역 선택", { exact: true })).toHaveValue("jeju");
  await page.goForward();
  await expect(page.getByRole("heading", { level: 1, name: "제주 1박 2일 코스" })).toBeVisible();
});

test("새로 고침해도 고르던 조건이 남는다", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("지역 선택", { exact: true }).selectOption("busan");
  await page.getByRole("button", { name: "2박 3일" }).click();
  await page.getByRole("button", { name: "노천탕", exact: true }).click();

  await page.reload();

  await expect(page.getByLabel("지역 선택", { exact: true })).toHaveValue("busan");
  await expect(page.getByRole("button", { name: "2박 3일" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "노천탕", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("코스 화면에서 새로 고침하면 같은 코스가 다시 뜨고, 목록에는 그 조건이 채워진다", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("지역 선택", { exact: true }).selectOption("daegu");
  const row = list(page).getByRole("button").nth(1);
  const name = (await row.locator("span").filter({ hasText: /\S/ }).nth(1).innerText()).split("\n")[0];
  await row.click();
  await expect(page.getByRole("heading", { level: 1, name: "대구 당일 코스" })).toBeVisible();
  await expect(page.getByRole("button", { name: `${name} 바꾸기` })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: `${name} 바꾸기` })).toBeVisible();
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await expect(page.getByLabel("지역 선택", { exact: true })).toHaveValue("daegu");
  await expect(page.getByRole("button", { name: "당일" })).toHaveAttribute("aria-pressed", "true");
});
