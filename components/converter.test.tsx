import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { Converter } from "@/components/converter";

vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const data = { ok: true, title: "테스트 글", author: "김서연", site: "devlog.example.kr", domain: "devlog.example.kr", wordCount: 2847, markdown: "## 소제목\n\n본문입니다." };
let writeText: ReturnType<typeof vi.fn>;
let open: ReturnType<typeof vi.fn>;
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  open = vi.fn();
  vi.stubGlobal("open", open);
  fetchMock = vi.fn(async () => Response.json(data));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const input = () => screen.getByLabelText("웹 페이지 주소") as HTMLInputElement;

async function convert(url = "https://devlog.example.kr/post") {
  fireEvent.change(input(), { target: { value: url } });
  fireEvent.click(screen.getByRole("button", { name: "변환" }));
  await screen.findByRole("heading", { level: 2, name: "테스트 글" });
}

test("변환하면 제목, 헤더 정보, 렌더링된 Markdown을 보여 준다", async () => {
  render(<Converter />);
  await convert();
  expect(screen.getByTestId("doc-meta")).toHaveTextContent("김서연devlog.example.kr단어 2,847개");
  expect(screen.getByRole("heading", { level: 2, name: "소제목" })).toBeInTheDocument();
});

test("저자가 없으면 헤더에서 저자를 뺀다", async () => {
  fetchMock.mockResolvedValue(Response.json({ ...data, author: "" }));
  render(<Converter />);
  await convert();
  expect(screen.getByTestId("doc-meta")).toHaveTextContent("devlog.example.kr단어 2,847개");
});

test("URL이 아닌 입력은 서버에 보내지 않고 안내하며, 고치면 안내가 사라진다", () => {
  render(<Converter />);
  for (const bad of ["abc", "ftp://example.com"]) {
    fireEvent.change(input(), { target: { value: bad } });
    fireEvent.click(screen.getByRole("button", { name: "변환" }));
    expect(screen.getByText(/https:\/\/로 시작하는 웹 페이지 주소/)).toBeInTheDocument();
  }
  expect(fetchMock).not.toHaveBeenCalled();
  fireEvent.change(input(), { target: { value: "https://a.com" } });
  expect(screen.queryByText(/로 시작하는 웹 페이지 주소/)).not.toBeInTheDocument();
});

test("변환 중에는 입력창과 버튼이 잠기고, 지우기는 변환을 취소하고 빈 화면으로 돌린다", async () => {
  let signal: AbortSignal | undefined;
  fetchMock.mockImplementation((_url: string, init: RequestInit) => {
    signal = init.signal as AbortSignal;
    return new Promise(() => {});
  });
  render(<Converter />);
  fireEvent.change(input(), { target: { value: "https://a.com" } });
  fireEvent.click(screen.getByRole("button", { name: "변환" }));
  expect(await screen.findByRole("button", { name: "변환 중…" })).toBeDisabled();
  expect(input()).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "지우기" }));
  expect(signal?.aborted).toBe(true);
  expect(input()).toHaveValue("");
  expect(input()).toBeEnabled();
  expect(screen.getByText("1. 주소 붙여넣기")).toBeInTheDocument();
});

test.each([
  [{ ok: false, code: "http-error", status: 404 }, "페이지를 찾을 수 없습니다 (404)"],
  [{ ok: false, code: "http-error", status: 503 }, "페이지가 오류로 응답했습니다 (503)"],
  [{ ok: false, code: "timeout" }, "페이지가 응답하지 않습니다"],
  [{ ok: false, code: "empty" }, "본문을 찾지 못했습니다"],
  [{ ok: false, code: "fetch-failed" }, "페이지를 가져오지 못했습니다"],
  [{ ok: false, code: "blocked" }, "가져올 수 없는 주소입니다"],
])("오류 %j는 전용 문구를 보여 주고 결과를 만들지 않는다", async (body, title) => {
  fetchMock.mockResolvedValue(Response.json(body));
  render(<Converter />);
  fireEvent.change(input(), { target: { value: "https://a.com" } });
  fireEvent.click(screen.getByRole("button", { name: "변환" }));
  expect(await screen.findByText(title)).toBeInTheDocument();
  expect(screen.queryByTestId("markdown-view")).not.toBeInTheDocument();
});

test("복사하기는 프롬프트를 골라도 Markdown 본문만 복사한다", async () => {
  render(<Converter />);
  await convert();
  fireEvent.click(screen.getByRole("button", { name: "요약해줘" }));
  fireEvent.click(screen.getByRole("button", { name: /복사하기/ }));
  await waitFor(() => expect(writeText).toHaveBeenCalledWith(data.markdown));
});

test("프롬프트 칩은 하나만 선택되고 다시 누르면 해제되며, 직접 입력 입력창이 따라 나타난다", async () => {
  render(<Converter />);
  await convert();
  const summary = screen.getByRole("button", { name: "요약해줘" });
  const custom = screen.getByRole("button", { name: "직접 입력" });
  fireEvent.click(summary);
  expect(summary).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(custom);
  expect(summary).toHaveAttribute("aria-pressed", "false");
  expect(custom).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByLabelText("직접 입력한 프롬프트")).toBeInTheDocument();
  fireEvent.click(custom);
  expect(screen.queryByLabelText("직접 입력한 프롬프트")).not.toBeInTheDocument();
  expect(screen.getByTestId("prompt-hint")).toHaveTextContent("프롬프트 없이 본문만 넘깁니다.");
});

test("ChatGPT로 열기는 프롬프트+빈 줄+본문을 복사하고 새 탭을 연다", async () => {
  render(<Converter />);
  await convert();
  fireEvent.click(screen.getByRole("button", { name: "직접 입력" }));
  fireEvent.change(screen.getByLabelText("직접 입력한 프롬프트"), { target: { value: "핵심만 정리해줘" } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "ChatGPT로 열기" }));
  });
  expect(writeText).toHaveBeenCalledWith("핵심만 정리해줘\n\n## 소제목\n\n본문입니다.");
  expect(open).toHaveBeenCalledWith("https://chatgpt.com/", "_blank", "noopener,noreferrer");
  const { toast } = await import("sonner");
  expect(toast.success).toHaveBeenCalledWith("복사했습니다. 새로 열린 ChatGPT 탭에서 붙여넣으세요.");
});

test("Claude로 열기는 프롬프트가 없으면 본문만 복사한다", async () => {
  render(<Converter />);
  await convert();
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Claude로 열기" }));
  });
  expect(writeText).toHaveBeenCalledWith(data.markdown);
  expect(open).toHaveBeenCalledWith("https://claude.ai/new", "_blank", "noopener,noreferrer");
});

test("클립보드 쓰기가 실패하면 실패했다고 알린다", async () => {
  writeText.mockRejectedValue(new Error("denied"));
  render(<Converter />);
  await convert();
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Claude로 열기" }));
  });
  const { toast } = await import("sonner");
  expect(toast.error).toHaveBeenCalled();
});

test("지우기는 결과와 프롬프트 선택, 직접 입력 텍스트를 모두 비운다", async () => {
  render(<Converter />);
  await convert();
  fireEvent.click(screen.getByRole("button", { name: "직접 입력" }));
  fireEvent.change(screen.getByLabelText("직접 입력한 프롬프트"), { target: { value: "임시" } });
  fireEvent.click(screen.getByRole("button", { name: "지우기" }));
  expect(input()).toHaveValue("");
  expect(screen.queryByTestId("markdown-view")).not.toBeInTheDocument();
  expect(screen.getByText("1. 주소 붙여넣기")).toBeInTheDocument();
  await convert();
  expect(screen.getByRole("button", { name: "직접 입력" })).toHaveAttribute("aria-pressed", "false");
});

test("직접 입력한 프롬프트는 브라우저 저장소에 남기지 않는다", async () => {
  const setItem = vi.spyOn(Storage.prototype, "setItem");
  render(<Converter />);
  await convert();
  fireEvent.click(screen.getByRole("button", { name: "직접 입력" }));
  fireEvent.change(screen.getByLabelText("직접 입력한 프롬프트"), { target: { value: "비밀 프롬프트" } });
  expect(setItem).not.toHaveBeenCalled();
  expect(document.cookie).not.toContain("비밀");
  setItem.mockRestore();
});

test("클립보드 API가 없는 환경에서도 새 탭을 열고 실패를 알린다", async () => {
  Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
  render(<Converter />);
  await convert();
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "ChatGPT로 열기" }));
  });
  const { toast } = await import("sonner");
  expect(toast.error).toHaveBeenCalled();
});
