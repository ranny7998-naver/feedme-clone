"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  AlertCircleIcon,
  ClockIcon,
  FileXIcon,
  ShieldAlertIcon,
  XIcon,
} from "lucide-react";

import { ArticleView } from "@/components/article-view";
import { SaveSection } from "@/components/save-section";
import { ThemeToggle } from "@/components/theme-toggle";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type { ConvertError, ConvertResult, ConvertSuccess } from "@/lib/convert";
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
  | { name: "result"; data: ConvertSuccess; sourceUrl: string };

export function Converter({
  isSignedIn = false,
  initialUrl = "",
}: {
  isSignedIn?: boolean;
  initialUrl?: string;
}) {
  const [url, setUrl] = useState(initialUrl);
  const [urlError, setUrlError] = useState(false);
  const [phase, setPhase] = useState<Phase>({ name: "idle" });
  const abortRef = useRef<AbortController | null>(null);

  const loading = phase.name === "loading";
  function clearAll() {
    abortRef.current?.abort();
    abortRef.current = null;
    setUrl("");
    setUrlError(false);
    setPhase({ name: "idle" });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (loading) return;
    const parsed = parseHttpUrl(url);
    if (!parsed) {
      setUrlError(true);
      return;
    }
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
          ? { name: "result", data: result, sourceUrl: parsed.href }
          : { name: "error", error: result },
      );
    } catch {
      if (controller.signal.aborted) return;
      setPhase({ name: "error", error: { code: "network" } });
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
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
        <ArticleView
          data={phase.data}
          saveSection={<SaveSection data={phase.data} sourceUrl={phase.sourceUrl} isSignedIn={isSignedIn} />}
        />
      )}
    </main>
  );
}
