import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { SavedArticleList } from "@/components/saved-article-list";
import type { SavedArticleSummary } from "@/lib/saved-articles";

const { selectAfterDelete, eq, toast } = vi.hoisted(() => {
  const selectAfterDelete = vi.fn();
  return {
    selectAfterDelete,
    eq: vi.fn(() => ({ select: selectAfterDelete })),
    toast: { success: vi.fn(), error: vi.fn() },
  };
});

vi.mock("sonner", () => ({ toast }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ from: () => ({ delete: () => ({ eq }) }) }),
}));

const articles: SavedArticleSummary[] = [
  { id: "id-1", sourceUrl: "https://a.com/1", title: "첫 번째 글", site: "a.com", domain: "a.com", wordCount: 1200, savedAt: "2026-12-16T10:00:00Z" },
  { id: "id-2", sourceUrl: "https://b.com/2", title: "두 번째 글", site: "b.com", domain: "b.com", wordCount: 30, savedAt: "2026-12-15T10:00:00Z" },
];

beforeEach(() => {
  selectAfterDelete.mockReset();
  eq.mockClear();
  toast.success.mockReset();
  toast.error.mockReset();
});
afterEach(cleanup);

test("저장한 글을 받은 순서대로 제목, 사이트, 단어 수와 함께 보여 주고 각 글은 상세 화면으로 이어진다", () => {
  render(<SavedArticleList articles={articles} />);
  const items = screen.getAllByRole("listitem");
  expect(items).toHaveLength(2);
  expect(within(items[0]).getByRole("link", { name: "첫 번째 글" })).toHaveAttribute("href", "/saved/id-1");
  expect(items[0]).toHaveTextContent("a.com");
  expect(items[0]).toHaveTextContent("단어 1,200개");
  expect(within(items[1]).getByRole("link", { name: "두 번째 글" })).toHaveAttribute("href", "/saved/id-2");
});

test("저장한 글이 없으면 빈 상태 안내와 변환 화면으로 가는 링크를 보여 준다", () => {
  render(<SavedArticleList articles={[]} />);
  expect(screen.getByText("저장한 글이 없습니다")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "글 변환하러 가기" })).toHaveAttribute("href", "/");
  expect(screen.queryByRole("list")).not.toBeInTheDocument();
});

test("삭제는 확인 단계를 거치고, 취소하면 글이 그대로 남는다", async () => {
  render(<SavedArticleList articles={articles} />);
  fireEvent.click(screen.getByRole("button", { name: "첫 번째 글 삭제" }));
  const dialog = await screen.findByRole("alertdialog");
  expect(dialog).toHaveTextContent("삭제하면 되돌릴 수 없습니다");
  expect(eq).not.toHaveBeenCalled();
  fireEvent.click(within(dialog).getByRole("button", { name: "취소" }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  expect(eq).not.toHaveBeenCalled();
  expect(screen.getByRole("link", { name: "첫 번째 글" })).toBeInTheDocument();
});

test("삭제를 확인하면 해당 글만 목록에서 사라진다", async () => {
  selectAfterDelete.mockResolvedValue({ data: [{ id: "id-1" }], error: null });
  render(<SavedArticleList articles={articles} />);
  fireEvent.click(screen.getByRole("button", { name: "첫 번째 글 삭제" }));
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "삭제" }));
  await waitFor(() => expect(screen.queryByRole("link", { name: "첫 번째 글" })).not.toBeInTheDocument());
  expect(eq).toHaveBeenCalledWith("id", "id-1");
  expect(screen.getByRole("link", { name: "두 번째 글" })).toBeInTheDocument();
  expect(toast.success).toHaveBeenCalledWith("삭제했습니다.");
});

test("마지막 글을 지우면 빈 상태 안내가 나타난다", async () => {
  selectAfterDelete.mockResolvedValue({ data: [{ id: "id-2" }], error: null });
  render(<SavedArticleList articles={[articles[1]]} />);
  fireEvent.click(screen.getByRole("button", { name: "두 번째 글 삭제" }));
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "삭제" }));
  expect(await screen.findByText("저장한 글이 없습니다")).toBeInTheDocument();
});

test("삭제에 실패하면 실패를 알리고 글을 목록에 남긴다", async () => {
  selectAfterDelete.mockResolvedValue({ data: null, error: { message: "boom" } });
  render(<SavedArticleList articles={articles} />);
  fireEvent.click(screen.getByRole("button", { name: "첫 번째 글 삭제" }));
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "삭제" }));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("삭제하지 못했습니다. 잠시 뒤 다시 시도하세요."));
  expect(screen.getByRole("link", { name: "첫 번째 글" })).toBeInTheDocument();
});
