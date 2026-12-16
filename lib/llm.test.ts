import { expect, test } from "vitest";

import { buildClipboardText, markdownFilename } from "@/lib/llm";

test("프롬프트가 있으면 빈 줄을 두고 Markdown 앞에 붙인다", () => {
  expect(buildClipboardText("# 본문", "요약해줘")).toBe("요약해줘\n\n# 본문");
});

test("프롬프트가 없거나 공백이면 Markdown만 돌려준다", () => {
  expect(buildClipboardText("# 본문", "")).toBe("# 본문");
  expect(buildClipboardText("# 본문", "   ")).toBe("# 본문");
});

test("파일 이름은 제목에서 만들고 금지 문자를 걷어 낸다", () => {
  expect(markdownFilename('A/B: "C"?', "example.com")).toBe("A B C.md");
});

test("제목이 없으면 도메인을 쓴다", () => {
  expect(markdownFilename("", "example.com")).toBe("example.com.md");
  expect(markdownFilename("///", "example.com")).toBe("example.com.md");
});
