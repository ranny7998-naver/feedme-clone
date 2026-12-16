import { expect, test, vi } from "vitest";

import {
  deleteSavedArticle,
  getSavedArticle,
  listSavedArticles,
  saveArticle,
  sourceKey,
  type SavedArticleInput,
  type SavedArticlesClient,
} from "@/lib/saved-articles";

const input: SavedArticleInput = {
  sourceUrl: "https://devlog.example.kr/post?id=1#intro",
  title: "테스트 글",
  author: "김서연",
  site: "devlog.example.kr",
  domain: "devlog.example.kr",
  wordCount: 2847,
  markdown: "## 소제목\n\n본문입니다.",
};

function clientWith(overrides: Partial<SavedArticlesClient>): SavedArticlesClient {
  return {
    rpc: vi.fn(),
    from: vi.fn(),
    ...overrides,
  } as unknown as SavedArticlesClient;
}

test("sourceKey는 # 이후만 떼고 경로와 쿼리는 그대로 둔다", () => {
  expect(sourceKey("https://a.com/post?id=1#intro")).toBe("https://a.com/post?id=1");
  expect(sourceKey("https://a.com/post#a")).toBe(sourceKey("https://a.com/post#b"));
  expect(sourceKey("https://a.com/post?id=1")).not.toBe(sourceKey("https://a.com/post?id=2"));
  expect(sourceKey("https://a.com/a")).not.toBe(sourceKey("https://a.com/b"));
});

test("saveArticle은 # 이후를 뗀 주소와 본문 전체를 save_article에 넘기고 생성 결과를 돌려준다", async () => {
  const rpc = vi.fn().mockResolvedValue({ data: "created", error: null });
  const result = await saveArticle(clientWith({ rpc }), input);
  expect(result).toEqual({ status: "created" });
  expect(rpc).toHaveBeenCalledWith("save_article", {
    p_source_url: "https://devlog.example.kr/post?id=1",
    p_title: "테스트 글",
    p_author: "김서연",
    p_site: "devlog.example.kr",
    p_domain: "devlog.example.kr",
    p_word_count: 2847,
    p_markdown: "## 소제목\n\n본문입니다.",
  });
});

test("saveArticle은 이미 저장한 주소면 갱신 결과를 돌려준다", async () => {
  const rpc = vi.fn().mockResolvedValue({ data: "updated", error: null });
  expect(await saveArticle(clientWith({ rpc }), input)).toEqual({ status: "updated" });
});

test.each([
  [{ message: "saved_articles_limit" }, "limit"],
  [{ message: "not_authenticated" }, "unauthenticated"],
  [{ message: "connection reset" }, "failed"],
])("saveArticle은 서버 오류 %j를 %s로 구분한다", async (error, status) => {
  const rpc = vi.fn().mockResolvedValue({ data: null, error });
  expect(await saveArticle(clientWith({ rpc }), input)).toEqual({ status });
});

test("saveArticle은 요청이 던져져도 failed로 돌려준다", async () => {
  const rpc = vi.fn().mockRejectedValue(new Error("network"));
  expect(await saveArticle(clientWith({ rpc }), input)).toEqual({ status: "failed" });
});

test("listSavedArticles는 본문 없이 목록용 열만 요청하고 저장 시각 최신순으로 요청한다", async () => {
  const order = vi.fn().mockResolvedValue({
    data: [
      {
        id: "a1",
        source_url: "https://a.com/1",
        title: "첫 글",
        site: "a.com",
        domain: "a.com",
        word_count: 10,
        updated_at: "2026-12-16T10:00:00Z",
      },
    ],
    error: null,
  });
  const select = vi.fn().mockReturnValue({ order });
  const from = vi.fn().mockReturnValue({ select });

  const list = await listSavedArticles(clientWith({ from }));

  expect(from).toHaveBeenCalledWith("saved_articles");
  expect(select.mock.calls[0][0]).not.toContain("markdown");
  expect(order).toHaveBeenCalledWith("updated_at", { ascending: false });
  expect(list).toEqual([
    {
      id: "a1",
      sourceUrl: "https://a.com/1",
      title: "첫 글",
      site: "a.com",
      domain: "a.com",
      wordCount: 10,
      savedAt: "2026-12-16T10:00:00Z",
    },
  ]);
});

test("listSavedArticles는 조회에 실패하면 오류를 던진다", async () => {
  const order = vi.fn().mockResolvedValue({ data: null, error: { message: "boom" } });
  const from = vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ order }) });
  await expect(listSavedArticles(clientWith({ from }))).rejects.toThrow();
});

test("getSavedArticle은 id로 본문 전체를 포함해 돌려주고, 없으면 null이다", async () => {
  const maybeSingle = vi
    .fn()
    .mockResolvedValueOnce({
      data: {
        id: "a1",
        source_url: "https://a.com/1",
        title: "첫 글",
        author: "",
        site: "a.com",
        domain: "a.com",
        word_count: 10,
        markdown: "본문",
        updated_at: "2026-12-16T10:00:00Z",
      },
      error: null,
    })
    .mockResolvedValueOnce({ data: null, error: null });
  const eq = vi.fn().mockReturnValue({ maybeSingle });
  const from = vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ eq }) });
  const client = clientWith({ from });

  expect(await getSavedArticle(client, "a1")).toEqual({
    id: "a1",
    sourceUrl: "https://a.com/1",
    title: "첫 글",
    author: "",
    site: "a.com",
    domain: "a.com",
    wordCount: 10,
    markdown: "본문",
    savedAt: "2026-12-16T10:00:00Z",
  });
  expect(eq).toHaveBeenCalledWith("id", "a1");
  expect(await getSavedArticle(client, "missing")).toBeNull();
});

test("deleteSavedArticle은 지운 행이 있으면 true, 없으면 false, 오류면 던진다", async () => {
  const select = vi
    .fn()
    .mockResolvedValueOnce({ data: [{ id: "a1" }], error: null })
    .mockResolvedValueOnce({ data: [], error: null })
    .mockResolvedValueOnce({ data: null, error: { message: "boom" } });
  const eq = vi.fn().mockReturnValue({ select });
  const from = vi.fn().mockReturnValue({ delete: vi.fn().mockReturnValue({ eq }) });
  const client = clientWith({ from });

  expect(await deleteSavedArticle(client, "a1")).toBe(true);
  expect(eq).toHaveBeenCalledWith("id", "a1");
  expect(await deleteSavedArticle(client, "a1")).toBe(false);
  await expect(deleteSavedArticle(client, "a1")).rejects.toThrow();
});
