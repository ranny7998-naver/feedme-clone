"use client";

import { useState, type ReactNode } from "react";
import { CopyIcon, DownloadIcon } from "lucide-react";
import { toast } from "sonner";

import { MarkdownView } from "@/components/markdown-view";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { ConvertSuccess } from "@/lib/convert";
import {
  buildClipboardText,
  CUSTOM_PROMPT,
  LLM_TARGETS,
  markdownFilename,
  PROMPT_PRESETS,
  type LlmTarget,
} from "@/lib/llm";

/**
 * 변환한 글(또는 저장한 글)의 본문과 내보내기 패널.
 * `saveSection`은 내보내기 패널 맨 위에 들어가는 저장 영역으로, 변환 화면에서만 넘긴다.
 */
export function ArticleView({
  data,
  saveSection,
}: {
  data: ConvertSuccess;
  saveSection?: ReactNode;
}) {
  const [chip, setChip] = useState<string[]>([]);
  const [customPrompt, setCustomPrompt] = useState("");

  const selected = chip[0] ?? "";
  const prompt = selected === CUSTOM_PROMPT ? customPrompt.trim() : selected;

  async function copyMarkdown() {
    try {
      await navigator.clipboard.writeText(data.markdown);
      toast.success("Markdown을 복사했습니다.");
    } catch {
      toast.error("복사하지 못했습니다. 브라우저의 클립보드 권한을 확인하세요.");
    }
  }

  function downloadMarkdown() {
    const blob = new Blob([data.markdown], { type: "text/markdown;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = href;
    anchor.download = markdownFilename(data.title, data.domain);
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(href);
  }

  async function openInLlm(target: LlmTarget) {
    const { label, url: destination } = LLM_TARGETS[target];
    // 클립보드 쓰기와 새 탭 열기는 같은 클릭(사용자 활성화) 안에서 시작해야 한다.
    const text = buildClipboardText(data.markdown, prompt);
    const copied = Promise.resolve().then(() => navigator.clipboard.writeText(text));
    window.open(destination, "_blank", "noopener,noreferrer");
    try {
      await copied;
      toast.success(`복사했습니다. 새로 열린 ${label} 탭에서 붙여넣으세요.`);
    } catch {
      toast.error(`복사하지 못했습니다. 본문을 직접 복사한 뒤 ${label}에 붙여넣으세요.`);
    }
  }

  return (
    <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_280px]">
      <Card className="gap-0 overflow-hidden py-0" role="article">
        <header className="flex flex-col gap-1.5 border-b px-4 pt-5 pb-4 sm:px-6">
          <h2 className="text-[22px] leading-tight font-semibold tracking-tight break-words">{data.title}</h2>
          <p className="flex flex-wrap gap-x-2.5 text-[13px] text-muted-foreground" data-testid="doc-meta">
            {[
              data.author,
              data.site === data.author ? "" : data.site,
              `단어 ${data.wordCount.toLocaleString("ko-KR")}개`,
            ]
              .filter(Boolean)
              .map((part, index) => (
                <span key={index} className="after:ml-2.5 after:content-['·'] last:after:content-none">
                  {part}
                </span>
              ))}
          </p>
        </header>
        <MarkdownView markdown={data.markdown} />
      </Card>

      <Card
        className="order-first gap-5 p-4 md:sticky md:top-4 md:order-none"
        role="complementary"
        aria-label="내보내기"
      >
        {saveSection && (
          <>
            {saveSection}
            <Separator className="-mx-4 w-[calc(100%+2rem)]" />
          </>
        )}
        <div>
          <h3 className="mb-2 text-[13px] font-medium text-muted-foreground">Markdown</h3>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" className="flex-1" onClick={copyMarkdown}>
              <CopyIcon />
              복사하기
            </Button>
            <Button variant="outline" size="sm" className="flex-1" onClick={downloadMarkdown}>
              <DownloadIcon />
              .md 저장
            </Button>
          </div>
        </div>
        <Separator className="-mx-4 w-[calc(100%+2rem)]" />
        <div className="flex flex-col gap-2">
          <h3 className="text-[13px] font-medium text-muted-foreground">LLM으로 열기</h3>
          <ToggleGroup
            variant="outline"
            size="sm"
            spacing={1.5}
            className="flex-wrap"
            aria-label="앞에 붙일 프롬프트"
            value={chip}
            onValueChange={(value) => setChip(value.slice(-1))}
          >
            {PROMPT_PRESETS.map((preset) => (
              <ToggleGroupItem key={preset} value={preset} className="rounded-full px-2.5">
                {preset}
              </ToggleGroupItem>
            ))}
            <ToggleGroupItem value={CUSTOM_PROMPT} className="rounded-full px-2.5">
              직접 입력
            </ToggleGroupItem>
          </ToggleGroup>
          {selected === CUSTOM_PROMPT && (
            <Textarea
              aria-label="직접 입력한 프롬프트"
              placeholder="예: 핵심 주장 3개와 반론을 정리해줘"
              value={customPrompt}
              onChange={(event) => setCustomPrompt(event.target.value)}
            />
          )}
          <p className="text-xs text-muted-foreground" data-testid="prompt-hint">
            {prompt ? `“${prompt}”를 본문 앞에 붙여 넘깁니다.` : "프롬프트 없이 본문만 넘깁니다."}
          </p>
          <div className="flex gap-2">
            {(Object.keys(LLM_TARGETS) as LlmTarget[]).map((target) => (
              <Button key={target} size="sm" className="flex-1" onClick={() => openInLlm(target)}>
                {LLM_TARGETS[target].label}로 열기
              </Button>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
}
