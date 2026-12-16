import { describe, expect, test, vi } from "vitest";

import { convertUrl } from "@/lib/convert";

const publicResolver = async () => ["93.184.216.34"];
const page = (body: string) =>
  `<html><head><title>테스트 글</title><meta name="author" content="김서연"></head><body><article><h1>테스트 글</h1>${body}</article></body></html>`;
const long = "<p>" + "본문 문장입니다. ".repeat(60) + "</p>";

function html(body: string, init: ResponseInit = {}) {
  return new Response(body, { status: 200, headers: { "content-type": "text/html; charset=utf-8" }, ...init });
}

describe("convertUrl", () => {
  test("본문을 Markdown으로 추출하고 메타데이터를 채운다", async () => {
    const fetchImpl = vi.fn(async () => html(page(long)));
    const result = await convertUrl("https://www.example.com/a", { fetchImpl, resolve: publicResolver });
    expect(result).toMatchObject({ ok: true, title: "테스트 글", author: "김서연", domain: "example.com" });
    if (result.ok) {
      expect(result.markdown).toContain("본문 문장입니다.");
      expect(result.wordCount).toBeGreaterThan(0);
    }
  });

  test("형식이 틀린 입력은 가져오지 않는다", async () => {
    const fetchImpl = vi.fn();
    expect(await convertUrl("ftp://example.com", { fetchImpl })).toEqual({ ok: false, code: "invalid-url" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test("HTTP 4xx·5xx는 본문으로 변환하지 않고 상태를 돌려준다", async () => {
    for (const status of [404, 403, 500]) {
      const fetchImpl = vi.fn(async () => html(page(long), { status }));
      expect(await convertUrl("https://example.com/", { fetchImpl, resolve: publicResolver })).toEqual({
        ok: false, code: "http-error", status,
      });
    }
  });

  test("사설 주소는 fetch 없이 막는다", async () => {
    const fetchImpl = vi.fn();
    expect(await convertUrl("http://127.0.0.1:3000/", { fetchImpl })).toEqual({ ok: false, code: "blocked" });
    expect(await convertUrl("http://internal.example/", { fetchImpl, resolve: async () => ["10.0.0.2"] })).toEqual({ ok: false, code: "blocked" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test("리다이렉트로 사설 주소에 닿으면 막는다", async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 302, headers: { location: "http://169.254.169.254/latest" } }));
    expect(await convertUrl("https://example.com/", { fetchImpl, resolve: publicResolver })).toEqual({ ok: false, code: "blocked" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  test("공개 주소로의 리다이렉트는 따라간다", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 301, headers: { location: "/next" } }))
      .mockResolvedValueOnce(html(page(long)));
    const result = await convertUrl("https://example.com/", { fetchImpl, resolve: publicResolver });
    expect(result.ok).toBe(true);
    expect(String(fetchImpl.mock.calls[1][0])).toBe("https://example.com/next");
  });

  test("리다이렉트가 끝없이 이어지면 가져오기 실패로 본다", async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 302, headers: { location: "/again" } }));
    expect(await convertUrl("https://example.com/", { fetchImpl, resolve: publicResolver })).toEqual({ ok: false, code: "fetch-failed" });
  });

  test("시간 초과는 timeout으로 구분한다", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new DOMException("timed out", "TimeoutError");
    });
    expect(await convertUrl("https://example.com/", { fetchImpl, resolve: publicResolver })).toEqual({ ok: false, code: "timeout" });
  });

  test("네트워크 오류는 fetch-failed", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    expect(await convertUrl("https://example.com/", { fetchImpl, resolve: publicResolver })).toEqual({ ok: false, code: "fetch-failed" });
  });

  test("본문이 비었거나 HTML이 아니면 empty", async () => {
    const empty = vi.fn(async () => html("<html><body></body></html>"));
    expect(await convertUrl("https://example.com/", { fetchImpl: empty, resolve: publicResolver })).toEqual({ ok: false, code: "empty" });
    const pdf = vi.fn(async () => new Response("%PDF", { headers: { "content-type": "application/pdf" } }));
    expect(await convertUrl("https://example.com/a.pdf", { fetchImpl: pdf, resolve: publicResolver })).toEqual({ ok: false, code: "empty" });
  });

  test("응답이 상한보다 크면 empty", async () => {
    const big = vi.fn(async () => html("x", { headers: { "content-type": "text/html", "content-length": String(50 * 1024 * 1024) } }));
    expect(await convertUrl("https://example.com/", { fetchImpl: big, resolve: publicResolver })).toEqual({ ok: false, code: "empty" });
  });
});
