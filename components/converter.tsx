"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  AlertCircleIcon,
  ClockIcon,
  CopyIcon,
  DownloadIcon,
  FileXIcon,
  ShieldAlertIcon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";

import { MarkdownView } from "@/components/markdown-view";
import { ThemeToggle } from "@/components/theme-toggle";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { ConvertError, ConvertResult, ConvertSuccess } from "@/lib/convert";
import {
  buildClipboardText,
  CUSTOM_PROMPT,
  LLM_TARGETS,
  markdownFilename,
  PROMPT_PRESETS,
  type LlmTarget,
} from "@/lib/llm";
import { parseHttpUrl } from "@/lib/parse-url";

const URL_ERROR = "http:// 또는 https://로 시작하는 웹 페이지 주소를 입력하세요.";

function errorCopy(error: ConvertError | { code: "network" }) {
  switch (error.code) {
    case "http-error":
      return error.status === 404
        ? { icon: AlertCircleIcon, title: "페이지를 찾을 수 없습니다 (404)", body: "주소가 맞는지 확인하세요. 페이지가 삭제되었거나 옮겨졌을 수 있습니다." }
        : { icon: AlertCircleIcon, title: `페이지가 오류로 응답했습니다 (${error.status})`, body: "접근이 막혔거나 서버에 문제가 있을 수 있습니다. 잠시 뒤 다시 시도하세요." };
    case "timeout":
      return { icon: ClockIcon, title: "페이지가 응답하지 않습니다", body: "15초 안에 응답이 없어 중단했습니다. 잠시 뒤 다시 시도하세요." };
    case "empty":
      return { icon: FileXIcon, title: "본문을 찾지 못했습니다", body: "로그인이 필요하거나, 스크립트로 내용을 그리는 페이지일 수 있습니다." };
    case "blocked":
      return { icon: ShieldAlertIcon, title: "가져올 수 없는 주소입니다", body: "내부 네트워크나 이 컴퓨터를 가리키는 주소는 변환하지 않습니다." };
    default:
      return { icon: AlertCircleIcon, title: "페이지를 가져오지 못했습니다", body: "주소를 확인하고 네트워크 상태를 본 뒤 다시 시도하세요." };
  }
}

type Phase =
  | { name: "idle" }
  | { name: "loading" }
  | { name: "error"; error: ConvertError | { code: "network" } }
  | { name: "result"; data: ConvertSuccess };

export function Converter() {
  const [url, setUrl] = useState("");
  const [urlError, setUrlError] = useState(false);
  const [phase, setPhase] = useState<Phase>({ name: "idle" });
  const [chip, setChip] = useState<string[]>([]);
  const [customPrompt, setCustomPrompt] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  const loading = phase.name === "loading";
  const selected = chip[0] ?? "";
  const prompt = selected === CUSTOM_PROMPT ? customPrompt.trim() : selected;

  function resetPrompt() {
    setChip([]);
    setCustomPrompt("");
  }

  function clearAll() {
    abortRef.current?.abort();
    abortRef.current = null;
    setUrl("");
    setUrlError(false);
    setPhase({ name: "idle" });
    resetPrompt();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (loading) return;
    const parsed = parseHttpUrl(url);
    if (!parsed) {
      setUrlError(true);
      return;
    }
    resetPrompt();
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase({ name: "loading" });
    try {
      const response = await fetch("/api/convert", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: parsed.href }),
        signal: controller.signal,
      });
      const result = (await response.json()) as ConvertResult;
      if (controller.signal.aborted) return;
      setPhase(
        result.ok
          ? { name: "result", data: result }
          : { name: "error", error: result },
      );
    } catch {
      if (controller.signal.aborted) return;
      setPhase({ name: "error", error: { code: "network" } });
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }

  async function copyMarkdown(data: ConvertSuccess) {
    try {
      await navigator.clipboard.writeText(data.markdown);
      toast.success("Markdown을 복사했습니다.");
    } catch {
      toast.error("복사하지 못했습니다. 브라우저의 클립보드 권한을 확인하세요.");
    }
  }

  function downloadMarkdown(data: ConvertSuccess) {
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

  async function openInLlm(data: ConvertSuccess, target: LlmTarget) {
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
    <main className="mx-auto flex w-full max-w-[960px] flex-1 flex-col gap-6 px-4 py-3 text-sm">
      <header className="flex items-center justify-between gap-3 py-1">
        <div className="flex items-center gap-2 text-[15px] font-semibold">
          <span className="grid size-7 place-items-center rounded-md bg-primary font-mono text-xs text-primary-foreground">
            md
          </span>
          URL → Markdown
        </div>
        <ThemeToggle />
      </header>

      <div className="flex flex-col gap-1.5 pt-6 text-center">
        <h1 className="text-[22px] font-semibold tracking-tight sm:text-[26px]">웹 페이지를 Markdown으로</h1>
        <p className="text-muted-foreground">본문만 뽑아 ChatGPT나 Claude에 바로 넘기세요.</p>
      </div>

      <form onSubmit={submit} noValidate className="mx-auto flex w-full max-w-[680px] flex-wrap gap-2 sm:flex-nowrap">
        <div className="relative min-w-0 flex-1 basis-full sm:basis-auto">
          <Input
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder="https://example.com/article"
            aria-label="웹 페이지 주소"
            aria-invalid={urlError}
            aria-describedby={urlError ? "url-error" : undefined}
            className="h-10 pr-10"
            value={url}
            disabled={loading}
            onChange={(event) => {
              setUrl(event.target.value);
              setUrlError(false);
            }}
          />
          {(url || phase.name !== "idle") && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="지우기"
              title="지우기"
              className="absolute top-1 right-1"
              onClick={clearAll}
            >
              <XIcon />
            </Button>
          )}
        </div>
        <Button type="submit" size="lg" className="flex-1 sm:flex-none" disabled={loading}>
          {loading ? "변환 중…" : "변환"}
        </Button>
      </form>
      {urlError && (
        <p id="url-error" className="-mt-4 mx-auto w-full max-w-[680px] text-[13px] text-destructive">
          {URL_ERROR}
        </p>
      )}

      {phase.name === "idle" && (
        <div className="mx-auto grid w-full max-w-[680px] gap-3 sm:grid-cols-3">
          {[
            ["1. 주소 붙여넣기", "기사, 블로그, 문서 페이지 주소를 넣으세요."],
            ["2. 본문만 추출", "광고와 메뉴를 걷어 내고 Markdown으로 바꿉니다."],
            ["3. 복사하거나 넘기기", "복사, .md 저장, LLM으로 바로 열기."],
          ].map(([title, body]) => (
            <div key={title} className="rounded-xl border border-dashed p-3.5 text-[13px] text-muted-foreground">
              <b className="mb-0.5 block font-medium text-foreground">{title}</b>
              {body}
            </div>
          ))}
        </div>
      )}

      {phase.name === "loading" && (
        <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_280px]" aria-busy="true" aria-label="변환 중">
          <Card className="gap-0 py-0">
            <div className="flex flex-col gap-2 border-b px-6 py-5">
              <Skeleton className="h-6.5 w-[70%]" />
              <Skeleton className="h-3.5 w-[40%]" />
            </div>
            <CardContent className="flex flex-col gap-2 px-6 py-5">
              <Skeleton className="h-3.5" />
              <Skeleton className="h-3.5 w-[92%]" />
              <Skeleton className="h-3.5 w-[85%]" />
              <Skeleton className="h-3.5 w-[60%]" />
              <Skeleton className="h-3.5 w-[95%]" />
            </CardContent>
          </Card>
          <Card className="order-first gap-3 p-4 md:order-none">
            <Skeleton className="h-8" />
            <Skeleton className="h-20" />
            <Skeleton className="h-8" />
          </Card>
        </div>
      )}

      {phase.name === "error" && (() => {
        const copy = errorCopy(phase.error);
        const Icon = copy.icon;
        return (
          <Alert variant="destructive" className="mx-auto max-w-[680px]">
            <Icon />
            <AlertTitle>{copy.title}</AlertTitle>
            <AlertDescription>{copy.body}</AlertDescription>
          </Alert>
        );
      })()}

      {phase.name === "result" && (
        <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_280px]">
          <Card className="gap-0 overflow-hidden py-0" role="article">
            <header className="flex flex-col gap-1.5 border-b px-4 pt-5 pb-4 sm:px-6">
              <h2 className="text-[22px] leading-tight font-semibold tracking-tight break-words">{phase.data.title}</h2>
              <p className="flex flex-wrap gap-x-2.5 text-[13px] text-muted-foreground" data-testid="doc-meta">
                {[
                  phase.data.author,
                  phase.data.site === phase.data.author ? "" : phase.data.site,
                  `단어 ${phase.data.wordCount.toLocaleString("ko-KR")}개`,
                ]
                  .filter(Boolean)
                  .map((part, index) => (
                    <span key={index} className="after:ml-2.5 after:content-['·'] last:after:content-none">
                      {part}
                    </span>
                  ))}
              </p>
            </header>
            <MarkdownView markdown={phase.data.markdown} />
          </Card>

          <Card
            className="order-first gap-5 p-4 md:sticky md:top-4 md:order-none"
            role="complementary" aria-label="내보내기"
          >
            <div>
              <h3 className="mb-2 text-[13px] font-medium text-muted-foreground">Markdown</h3>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" className="flex-1" onClick={() => copyMarkdown(phase.data)}>
                  <CopyIcon />
                  복사하기
                </Button>
                <Button variant="outline" size="sm" className="flex-1" onClick={() => downloadMarkdown(phase.data)}>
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
                  <Button key={target} size="sm" className="flex-1" onClick={() => openInLlm(phase.data, target)}>
                    {LLM_TARGETS[target].label}로 열기
                  </Button>
                ))}
              </div>
            </div>
          </Card>
        </div>
      )}
    </main>
  );
}
