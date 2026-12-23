import { expect, test, type Page } from "@playwright/test";

const list = (page: Page) => page.getByRole("list", { name: "탕과 코스" });
const region = (page: Page) => page.getByLabel("지역 선택", { exact: true });
const course = (page: Page) => page.locator("section[aria-labelledby=course-title]");

test("첫 화면에서 한 번 누르면 이번 주말 코스가 열린다", async ({ page }) => {
  await page.goto("/");
  // 아무것도 고르지 않아도 다가오는 토요일이 채워져 있고 탕마다 코스가 붙어 있다
  await expect(page.getByLabel("떠나는 날")).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);
  const picked = await page.getByLabel("떠나는 날").inputValue();
  expect(new Date(`${picked}T00:00:00Z`).getUTCDay()).toBe(6);
  await expect(list(page).getByRole("listitem").first()).toBeVisible();
  await expect(list(page).getByText(/이동 약/).first()).toBeVisible();

  await list(page).getByRole("button").first().click();
  await expect(page.getByRole("heading", { level: 1, name: /당일 코스/ })).toBeVisible();
  // 시간표: 탕 → 점심 → 볼거리 → 저녁
  for (const time of ["10:00", "13:00", "15:00", "18:00"]) await expect(course(page).getByText(time, { exact: true })).toBeVisible();
  await expect(course(page).getByText("이동", { exact: true })).toBeVisible();
  await expect(course(page).getByText("탕 입장료")).toBeVisible();
});

test("지역 · 기간 · 취향을 고르면 목록과 코스에 그대로 반영된다", async ({ page }) => {
  await page.goto("/");
  await region(page).selectOption("daegu");
  await expect(page.getByRole("heading", { name: /대구 탕/ })).toBeVisible();
  await page.getByRole("button", { name: "1박 2일" }).click();
  const heading = page.getByRole("heading", { name: /대구 탕/ });
  const before = await heading.innerText();
  await page.getByRole("button", { name: "온천만" }).click();
  await expect(page.getByRole("button", { name: "온천만" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "온천만" }).click();
  await expect(heading).toHaveText(before);
  await list(page).getByRole("button").first().click();
  await expect(page.getByRole("heading", { level: 1, name: "대구 1박 2일 코스" })).toBeVisible();
  await expect(page.getByRole("region", { name: "2일차" })).toBeVisible();
});

test("지역 목록이 전국 + 17개 시도 + 경주와 맞고, AI를 내세우지 않는다", async ({ page }) => {
  await page.goto("/");
  await expect(region(page).locator("option")).toHaveCount(19);
  for (const name of ["전국", "서울", "부산", "강원", "경주", "제주", "인천", "대전", "광주", "대구"]) {
    await expect(region(page)).toContainText(name);
  }
  // AI 코스 생성은 2026-08-24에 걷어냈다
  await expect(page.getByText(/\bAI\b/)).toHaveCount(0);
});

test("세부 지역을 고르면 가까운 순으로 바뀌고 공유 주소에 남는다", async ({ page }) => {
  await page.goto("/");
  await region(page).selectOption("daegu");
  await page.getByRole("button", { name: "세부 지역 · 숙소 · 메모" }).click();
  const sigungu = page.getByRole("combobox", { name: "세부 지역 선택" });
  await expect(sigungu).toContainText("대구 중구");
  await sigungu.selectOption("daegu-수성구");
  await expect(page.getByRole("heading", { name: /대구 수성구에서 가까운 탕/ })).toBeVisible();
  await expect(list(page).getByText(/직선/).first()).toBeVisible();

  await list(page).getByRole("button").first().click();
  await page.getByRole("button", { name: "코스 공유 URL 복사" }).click();
  // 복사한 주소를 화면에도 보여 준다 — 시군구가 인코딩되어 들어 있어야 한다
  const url = page.getByLabel("공유 URL", { exact: true });
  await expect(url).toHaveValue(new RegExp("sigungu=" + encodeURIComponent("daegu-수성구")));

  // 라운드트립: 예전 공유 주소(auto=0)로 들어와도 조건이 채워진다
  await page.goto("/?region=daegu&sigungu=daegu-수성구&days=2&auto=0");
  await expect(page.getByRole("combobox", { name: "세부 지역 선택" })).toHaveValue("daegu-수성구");
});

test("전국 지도에서 동네를 고를 수 있다", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "세부 지역 · 숙소 · 메모" }).click();
  await page.getByRole("button", { name: "지도에서 동네 고르기" }).click();
  await expect(page.locator('[aria-label="세부 지역 선택 지도"]')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText("전국 지도를 자유롭게 움직여")).toBeVisible();
  await page.getByRole("button", { name: "동네 고르기 닫기" }).click();
  await expect(page.locator('[aria-label="탕 지도"]')).toBeVisible();
});

test("한 칸만 바꾸고, 되돌릴 수 있다", async ({ page }) => {
  await page.goto("/?region=busan&days=1");
  const names = () => course(page).locator("ol > li button[aria-expanded]:has(svg)").allInnerTexts();
  await expect(page.getByRole("heading", { level: 1, name: "부산 당일 코스" })).toBeVisible();
  const before = await names();

  const swap = course(page).getByRole("button", { name: /바꾸기$/ }).nth(1);
  await swap.click();
  const panel = page.getByRole("group", { name: "1일차 점심 바꾸기" });
  await expect(panel).toBeFocused();
  const option = panel.getByRole("listitem").first();
  const name = (await option.locator("span span").first().innerText()).trim();
  await option.getByRole("button").click();

  await expect(course(page).getByRole("button", { name: `${name} 바꾸기` })).toBeVisible();
  await expect(page).toHaveURL(/picks=1-lunch/);
  const after = await names();
  expect(after.filter((x, i) => x !== before[i]).length).toBeGreaterThan(0);
  expect(after[0]).toBe(before[0]); // 탕은 그대로

  await page.reload();
  await expect(course(page).getByRole("button", { name: `${name} 바꾸기` })).toBeVisible();
  await course(page).getByRole("button", { name: /바꾸기$/ }).nth(1).click();
  await page.getByRole("button", { name: "처음 추천으로 되돌리기" }).click();
  await expect(page).not.toHaveURL(/picks=/);
  expect(await names()).toEqual(before);
});

test("자고 가는 코스에는 숙소가 밤마다 하나, 당일에는 없다", async ({ page }) => {
  await page.goto("/?region=gangwon&days=2");
  await expect(page.getByRole("heading", { level: 1, name: "강원 1박 2일 코스" })).toBeVisible();
  await expect(course(page).getByText("숙소", { exact: true })).toHaveCount(1);
  await page.getByRole("button", { name: "당일" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "강원 당일 코스" })).toBeVisible();
  await expect(course(page).getByText("숙소", { exact: true })).toHaveCount(0);
});

test("고른 날에 쉬는 탕은 목록 끝으로 가고, 쉬는 날이라고 적힌다", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("떠나는 날").fill("2027-01-04"); // 월요일
  while (await page.getByRole("button", { name: /곳 더 보기/ }).count()) await page.getByRole("button", { name: /곳 더 보기/ }).click();
  // 데이터는 매주 바뀐다 — 쉬는 탕이 있으면 그 뒤에 여는 탕이 다시 나오지 않는지만 본다
  const closed = await list(page).getByRole("listitem").evaluateAll((els) => els.map((e) => e.textContent!.includes("쉬는 날이에요")));
  expect(closed[0]).toBe(false);
  expect(closed).toEqual([...closed].sort((a, b) => Number(a) - Number(b)));
});

test("등록되지 않은 동네 탕은 서버에 묻고, 끊기면 다시 해 볼 길을 준다", async ({ page }) => {
  await page.route("**/api/course", (r) => r.fulfill({ status: 502, contentType: "application/json", body: "{}" }));
  await page.goto("/?region=busan&days=1&sigungu=" + encodeURIComponent("busan-중구"));
  await expect(page.getByRole("alert").filter({ hasText: "코스를 받아 오지 못했어요" })).toBeVisible();
  await page.getByRole("button", { name: "등록된 탕으로 보기" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "부산 당일 코스" })).toBeVisible();
});

test("전화기에서는 목록과 지도를 오가고, 옆으로 밀리지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  await page.getByRole("button", { name: "지도 보기" }).click();
  await expect(page.locator('[aria-label="탕 지도"]')).toBeVisible();
  await page.getByRole("button", { name: "목록 보기" }).click();
  await list(page).getByRole("button").first().click();
  await expect(page.locator('[aria-label="코스 지도"]')).toBeVisible();
  // 지도 안에 코스 핀이 모두 들어와 있다 (숨은 지도에서 경계를 맞추면 핀이 화면 밖으로 나갔다)
  const map = (await page.locator('[aria-label="코스 지도"]').boundingBox())!;
  await expect(page.locator(".leaflet-marker-icon.pin")).not.toHaveCount(0);
  await expect
    .poll(async () => {
      const boxes = await page.locator(".leaflet-marker-icon.pin").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
      return boxes.every((b) => b.left >= map.x && b.right <= map.x + map.width && b.top >= map.y && b.bottom <= map.y + map.height);
    })
    .toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test("장소를 펼치면 관광공사 원문과 출처가 보이고, 사진은 자르지 않는다", async ({ page }) => {
  await page.goto("/?region=busan&days=1&date=2027-01-09");
  await course(page).locator("ol > li button[aria-expanded=false]").first().click();
  await expect(course(page).getByText("한국관광공사 TourAPI 정보예요")).toBeVisible();
  for (const name of ["여는 시간", "쉬는 날", "입장료", "주소"]) await expect(course(page).locator("dt", { hasText: name }).last()).toBeVisible();
  const photo = course(page).locator("figure");
  if (await photo.count()) {
    await expect(photo.getByText("사진 한국관광공사")).toBeVisible();
    expect(await photo.locator("img").evaluate((e) => getComputedStyle(e).objectFit)).toBe("contain");
  }
  await expect(page.locator("footer")).toContainText("한국관광공사 TourAPI");
});

test("상세 정보를 받지 못해도 코스는 남고, 다시 받을 수 있다", async ({ page }) => {
  await page.route("**/details.json", (r) => r.abort());
  await page.goto("/?region=busan&days=1");
  await course(page).locator("ol > li button[aria-expanded=false]").first().click();
  await expect(course(page).getByText("자세한 정보를 받지 못했어요")).toBeVisible();
  await page.unroute("**/details.json");
  await course(page).getByRole("button", { name: "다시 받기" }).click();
  await expect(course(page).getByText("한국관광공사 TourAPI 정보예요")).toBeVisible();
});
