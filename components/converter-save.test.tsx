import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { Converter } from "@/components/converter";

const { rpc, toast } = vi.hoisted(() => ({
  rpc: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ rpc }) }));

const data = { ok: true, title: "테스트 글", author: "김서연", site: "devlog.example.kr", domain: "devlog.example.kr", wordCount: 2847, markdown: "## 소제목\n\n본문입니다." };

beforeEach(() => {
  rpc.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(data)));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const input = () => screen.getByLabelText("웹 페이지 주소") as HTMLInputElement;

async function convert(url = "https://devlog.example.kr/post?id=1#intro") {
  fireEvent.change(input(), { target: { value: url } });
  fireEvent.click(screen.getByRole("button", { name: "변환" }));
  await screen.findByRole("heading", { level: 2, name: "테스트 글" });
}

const saveButton = () => screen.getByRole("button", { name: "저장한 글에 저장" });

test("로그인한 사용자가 저장하면 # 이후를 뗀 주소와 본문 전체를 저장하고 완료를 알린다", async () => {
  rpc.mockResolvedValue({ data: "created", error: null });
  render(<Converter isSignedIn />);
  await convert();
  fireEvent.click(saveButton());
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("저장했습니다. 저장한 글 목록에서 다시 볼 수 있습니다."));
  expect(rpc).toHaveBeenCalledWith("save_article", expect.objectContaining({
    p_source_url: "https://devlog.example.kr/post?id=1",
    p_title: "테스트 글",
    p_markdown: "## 소제목\n\n본문입니다.",
  }));
});

test("이미 저장한 주소를 다시 저장하면 갱신했다고 알린다", async () => {
  rpc.mockResolvedValue({ data: "updated", error: null });
  render(<Converter isSignedIn />);
  await convert();
  fireEvent.click(saveButton());
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("이미 저장한 글이라 최신 내용으로 바꿨습니다."));
});

test("저장 한도에 닿으면 한도 안내를 보여 주고 변환 결과는 그대로 남는다", async () => {
  rpc.mockResolvedValue({ data: null, error: { message: "saved_articles_limit" } });
  render(<Converter isSignedIn />);
  await convert();
  fireEvent.click(saveButton());
  await waitFor(() =>
    expect(toast.error).toHaveBeenCalledWith("저장 한도(200개)에 도달했습니다. 글을 삭제한 뒤 저장하세요."),
  );
  expect(screen.getByRole("heading", { level: 2, name: "테스트 글" })).toBeInTheDocument();
});

test("저장에 실패하면 실패했다고 알리고 변환 결과 화면을 유지하며 다시 저장할 수 있다", async () => {
  rpc.mockResolvedValueOnce({ data: null, error: { message: "connection reset" } });
  render(<Converter isSignedIn />);
  await convert();
  fireEvent.click(saveButton());
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("저장하지 못했습니다. 잠시 뒤 다시 시도하세요."));
  expect(screen.getByRole("heading", { level: 2, name: "테스트 글" })).toBeInTheDocument();
  expect(saveButton()).toBeEnabled();
  rpc.mockResolvedValueOnce({ data: "created", error: null });
  fireEvent.click(saveButton());
  await waitFor(() => expect(toast.success).toHaveBeenCalled());
});

test("저장하는 동안 저장 버튼이 잠겨 같은 글이 두 번 전송되지 않는다", async () => {
  let resolve: (value: unknown) => void = () => {};
  rpc.mockReturnValue(new Promise((r) => (resolve = r)));
  render(<Converter isSignedIn />);
  await convert();
  fireEvent.click(saveButton());
  expect(saveButton()).toBeDisabled();
  fireEvent.click(saveButton());
  expect(rpc).toHaveBeenCalledTimes(1);
  resolve({ data: "created", error: null });
  await waitFor(() => expect(saveButton()).toBeEnabled());
});

test("세션이 만료되어 저장이 거절되면 로그인하라고 알리고 저장 버튼이 로그인 링크로 바뀐다", async () => {
  rpc.mockResolvedValue({ data: null, error: { message: "not_authenticated" } });
  render(<Converter isSignedIn />);
  await convert();
  fireEvent.click(saveButton());
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("로그인이 필요합니다. 로그인한 뒤 다시 저장하세요."));
  expect(screen.getByRole("link", { name: "저장한 글에 저장" })).toHaveAttribute("href", expect.stringContaining("/auth/login"));
});

test("로그아웃 상태의 저장은 로그인 화면으로 가는 링크이고, 돌아올 때 방금 변환한 주소를 되돌려 받는다", async () => {
  render(<Converter />);
  await convert("https://devlog.example.kr/post?id=1#intro");
  const link = screen.getByRole("link", { name: "저장한 글에 저장" });
  const href = new URL(link.getAttribute("href")!, "http://localhost");
  expect(href.pathname).toBe("/auth/login");
  const next = new URL(href.searchParams.get("next")!, "http://localhost");
  expect(next.pathname).toBe("/");
  expect(next.searchParams.get("url")).toBe("https://devlog.example.kr/post?id=1#intro");
  expect(rpc).not.toHaveBeenCalled();
});

test("initialUrl이 있으면 주소 입력칸에 채워 두고, 없으면 비워 둔다", () => {
  const { unmount } = render(<Converter initialUrl="https://devlog.example.kr/post" />);
  expect(input()).toHaveValue("https://devlog.example.kr/post");
  unmount();
  render(<Converter />);
  expect(input()).toHaveValue("");
});
