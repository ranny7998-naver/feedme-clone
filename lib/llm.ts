// 두 서비스의 새 대화 주소는 서비스가 바꿀 수 있으므로 이 한곳에서만 관리한다.
export const LLM_TARGETS = {
  chatgpt: { label: "ChatGPT", url: "https://chatgpt.com/" },
  claude: { label: "Claude", url: "https://claude.ai/new" },
} as const;

export type LlmTarget = keyof typeof LLM_TARGETS;

export const PROMPT_PRESETS = ["요약해줘", "한국어로 번역해줘", "쉽게 설명해줘"] as const;
export const CUSTOM_PROMPT = "custom";

/** 프롬프트가 있으면 `프롬프트 + 빈 줄 + Markdown`, 없으면 Markdown만. */
export function buildClipboardText(markdown: string, prompt: string): string {
  const text = prompt.trim();
  return text ? `${text}\n\n${markdown}` : markdown;
}

/** 페이지 제목(없으면 도메인)으로 `.md` 파일 이름을 만든다. */
export function markdownFilename(title: string, domain: string): string {
  const cleaned = (title || domain)
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 80)
    .trim();
  return `${cleaned || domain || "page"}.md`;
}
