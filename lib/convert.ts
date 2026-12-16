import { Defuddle } from "defuddle/node";
import { parseHTML } from "linkedom";
import { Agent, fetch as undiciFetch } from "undici";

import { parseHttpUrl } from "@/lib/parse-url";
import { createGuardedLookup, isBlockedAddressError, isBlockedUrl, type Resolver } from "@/lib/url-guard";

export const FETCH_TIMEOUT_MS = 15_000;
export const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 5;

export type ConvertError =
  | { code: "invalid-url" }
  | { code: "blocked" }
  | { code: "http-error"; status: number }
  | { code: "timeout" }
  | { code: "empty" }
  | { code: "fetch-failed" };

export type ConvertSuccess = {
  title: string;
  author: string;
  site: string;
  domain: string;
  wordCount: number;
  markdown: string;
};

export type ConvertResult =
  | ({ ok: true } & ConvertSuccess)
  | ({ ok: false } & ConvertError);

type Options = { signal?: AbortSignal; resolve?: Resolver; fetchImpl?: typeof fetch };

class Failure extends Error {
  constructor(readonly error: ConvertError) {
    super(error.code);
  }
}

async function readLimited(response: Response): Promise<string> {
  const declared = Number(response.headers.get("content-length"));
  if (declared > MAX_RESPONSE_BYTES) throw new Failure({ code: "empty" });
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_RESPONSE_BYTES) {
      await reader.cancel();
      throw new Failure({ code: "empty" });
    }
    chunks.push(value);
  }
  const charset = /charset=([^;\s]+)/i.exec(response.headers.get("content-type") ?? "")?.[1];
  let decoder: TextDecoder;
  try {
    decoder = new TextDecoder(charset ?? "utf-8");
  } catch {
    decoder = new TextDecoder("utf-8");
  }
  return decoder.decode(Buffer.concat(chunks));
}

async function fetchPage(start: URL, options: Options): Promise<{ html: string; url: URL }> {
  // 기본 fetch는 검사를 통과한 IP로만 연결하는 Agent를 쓴다. 리다이렉트 hop도 같은 Agent를 거친다.
  const agent = options.fetchImpl
    ? undefined
    : new Agent({ connect: { lookup: createGuardedLookup(options.resolve) } });
  const fetchImpl =
    options.fetchImpl ??
    (((input: URL, init: RequestInit) =>
      undiciFetch(input, { ...(init as object), dispatcher: agent })) as unknown as typeof fetch);
  const signal = options.signal
    ? AbortSignal.any([options.signal, AbortSignal.timeout(FETCH_TIMEOUT_MS)])
    : AbortSignal.timeout(FETCH_TIMEOUT_MS);
  let url = start;
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (await isBlockedUrl(url, options.resolve)) throw new Failure({ code: "blocked" });
      const response = await fetchImpl(url, {
        redirect: "manual",
        signal,
        headers: {
          accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
          "user-agent": "Mozilla/5.0 (compatible; url-to-markdown/1.0)",
        },
      });
      const location = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && location) {
        await response.body?.cancel();
        const next = parseHttpUrl(new URL(location, url).href);
        if (!next) throw new Failure({ code: "fetch-failed" });
        url = next;
        continue;
      }
      if (response.status >= 400) {
        await response.body?.cancel();
        throw new Failure({ code: "http-error", status: response.status });
      }
      const type = response.headers.get("content-type") ?? "";
      if (type && !/html|xml/i.test(type)) {
        await response.body?.cancel();
        throw new Failure({ code: "empty" });
      }
      return { html: await readLimited(response), url };
    }
    throw new Failure({ code: "fetch-failed" }); // 리다이렉트가 너무 많다.
  } catch (error) {
    if (error instanceof Failure) throw error;
    if (options.signal?.aborted) throw error;
    if (isBlockedAddressError(error)) throw new Failure({ code: "blocked" });
    const name = (error as { name?: string } | null)?.name;
    if (name === "TimeoutError" || name === "AbortError") {
      throw new Failure({ code: "timeout" });
    }
    throw new Failure({ code: "fetch-failed" });
  } finally {
    agent?.destroy().catch(() => {});
  }
}

export async function convertUrl(input: string, options: Options = {}): Promise<ConvertResult> {
  const start = parseHttpUrl(input);
  if (!start) return { ok: false, code: "invalid-url" };
  try {
    const { html, url } = await fetchPage(start, options);
    const { document } = parseHTML(html);
    const result = await Defuddle(document as unknown as Document, url.href, { markdown: true });
    const markdown = (result.content ?? "").trim();
    if (!markdown) return { ok: false, code: "empty" };
    const domain = url.hostname.replace(/^www\./, "");
    return {
      ok: true,
      title: result.title?.trim() || domain,
      author: result.author?.trim() ?? "",
      site: result.site?.trim() || domain,
      domain,
      wordCount: result.wordCount ?? 0,
      markdown,
    };
  } catch (error) {
    if (error instanceof Failure) return { ok: false, ...error.error };
    if (options.signal?.aborted) throw error;
    return { ok: false, code: "fetch-failed" };
  }
}
