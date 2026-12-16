// @vitest-environment node
import dns from "node:dns";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, test, vi } from "vitest";

import { convertUrl } from "@/lib/convert";

const page = `<html><head><title>내부 페이지</title></head><body><article><h1>내부</h1><p>${"비밀 문장입니다. ".repeat(60)}</p></article></body></html>`;

let server: Server | undefined;

afterEach(async () => {
  vi.restoreAllMocks();
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
  server = undefined;
});

async function startLoopbackServer() {
  const hits: string[] = [];
  server = createServer((request, response) => {
    hits.push(request.url ?? "");
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end(page);
  });
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
  return { port: (server!.address() as AddressInfo).port, hits };
}

describe("DNS rebinding", () => {
  test("검사 때는 공개 IP였다가 연결 때 사설 IP로 바뀌면 연결하지 않는다", async () => {
    const { port, hits } = await startLoopbackServer();
    let calls = 0;
    // 첫 조회(검사)에는 공개 IP, 그 뒤 조회에는 루프백을 돌려주는 rebinding 호스트.
    const resolve = async () => (calls++ === 0 ? ["93.184.216.34"] : ["127.0.0.1"]);
    // 시스템 DNS도 같은 호스트를 루프백으로 돌려준다고 가정한다.
    vi.spyOn(dns, "lookup").mockImplementation(((
      _hostname: string,
      options: unknown,
      callback?: (...args: unknown[]) => void,
    ) => {
      const cb = (typeof options === "function" ? options : callback) as (...args: unknown[]) => void;
      if (typeof options === "object" && options && (options as { all?: boolean }).all) {
        cb(null, [{ address: "127.0.0.1", family: 4 }]);
      } else {
        cb(null, "127.0.0.1", 4);
      }
    }) as never);

    const result = await convertUrl(`http://rebind.example:${port}/secret`, { resolve });

    expect(hits).toEqual([]);
    expect(result).toEqual({ ok: false, code: "blocked" });
  });
});
