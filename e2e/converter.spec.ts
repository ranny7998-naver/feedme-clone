import { expect, test } from "@playwright/test";

const data = { ok: true, title: "테스트 글", author: "", site: "example.com", domain: "example.com", wordCount: 12, markdown: "## 소제목\n\n본문입니다." };

test("URL을 변환하면 결과와 내보내기 패널이 보인다", async ({ page }) => {
  await page.route("**/api/convert", (route) => route.fulfill({ json: data }));
  await page.goto("/");
  await expect(page).toHaveTitle("URL → Markdown");
  await page.getByLabel("웹 페이지 주소").fill("https://example.com/post");
  await page.getByRole("button", { name: "변환" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "테스트 글" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Claude로 열기" })).toBeVisible();
  await page.getByRole("button", { name: "지우기" }).click();
  await expect(page.getByText("1. 주소 붙여넣기")).toBeVisible();
});

test("390px 화면에서 가로 스크롤이 없고 내보내기 패널이 본문 위에 온다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/convert", (route) => route.fulfill({ json: data }));
  await page.goto("/");
  await page.getByLabel("웹 페이지 주소").fill("https://example.com/post");
  await page.getByRole("button", { name: "변환" }).click();
  const panel = page.getByRole("complementary", { name: "내보내기" });
  await expect(panel).toBeVisible();
  const [panelBox, articleBox] = [await panel.boundingBox(), await page.getByRole("article").boundingBox()];
  expect(panelBox!.y).toBeLessThan(articleBox!.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("선택한 테마는 새로고침 뒤에도 유지된다", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "다크모드 전환" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
});
