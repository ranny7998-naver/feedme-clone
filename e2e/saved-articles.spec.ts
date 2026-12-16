import { expect, test } from "@playwright/test";

const data = { ok: true, title: "테스트 글", author: "", site: "example.com", domain: "example.com", wordCount: 12, markdown: "## 소제목\n\n본문입니다." };

test("로그아웃 상태에서 저장을 누르면 로그인 화면으로 가고, 돌아올 주소가 next에 담긴다", async ({ page }) => {
  await page.route("**/api/convert", (route) => route.fulfill({ json: data }));
  await page.goto("/");
  await page.getByLabel("웹 페이지 주소").fill("https://example.com/post?id=1");
  await page.getByRole("button", { name: "변환" }).click();
  await page.getByRole("link", { name: "저장한 글에 저장" }).click();
  await expect(page).toHaveURL(/\/auth\/login\?next=/);
  const next = new URL(page.url()).searchParams.get("next")!;
  expect(new URL(next, "http://localhost").searchParams.get("url")).toBe("https://example.com/post?id=1");
});

test("로그아웃 상태에서 저장한 글 목록과 상세 주소는 로그인 화면으로 보낸다", async ({ page }) => {
  await page.goto("/saved");
  await expect(page).toHaveURL(/\/auth\/login\?next=%2Fsaved$/);
  await page.goto("/saved/00000000-0000-0000-0000-000000000000");
  await expect(page).toHaveURL(/\/auth\/login\?next=/);
});
