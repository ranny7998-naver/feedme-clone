// @vitest-environment node
import type { LookupAddress } from "node:dns";
import type { LookupFunction } from "node:net";

import { describe, expect, test } from "vitest";

import { BlockedAddressError, createGuardedLookup, isBlockedAddressError, type Resolver } from "@/lib/url-guard";

function run(resolve: Resolver, hostname: string, options: Parameters<LookupFunction>[1]) {
  return new Promise<{ error: NodeJS.ErrnoException | null; args: unknown[] }>((done) => {
    createGuardedLookup(resolve)(hostname, options, (error, ...args: unknown[]) => done({ error, args }));
  });
}

describe("createGuardedLookup", () => {
  test("검사를 통과한 주소를 그대로 돌려준다", async () => {
    const resolve = async () => ["93.184.216.34", "2606:2800:220:1:248:1893:25c8:1946"];
    expect(await run(resolve, "example.com", {})).toEqual({ error: null, args: ["93.184.216.34", 4] });
    const all = await run(resolve, "example.com", { all: true });
    expect(all.args[0] as LookupAddress[]).toEqual([
      { address: "93.184.216.34", family: 4 },
      { address: "2606:2800:220:1:248:1893:25c8:1946", family: 6 },
    ]);
    expect(await run(resolve, "example.com", { family: 6 })).toEqual({
      error: null,
      args: ["2606:2800:220:1:248:1893:25c8:1946", 6],
    });
  });

  test("연결마다 다시 조회하고, 그 결과가 사설이면 막는다", async () => {
    let calls = 0;
    const resolve = async () => (calls++ === 0 ? ["93.184.216.34"] : ["10.0.0.5"]);
    expect((await run(resolve, "rebind.example", {})).error).toBeNull();
    expect((await run(resolve, "rebind.example", {})).error).toBeInstanceOf(BlockedAddressError);
  });

  test("하나라도 사설이거나, 결과가 없거나, localhost 계열이면 막는다", async () => {
    for (const [hostname, addresses] of [
      ["mixed.example", ["93.184.216.34", "127.0.0.1"]],
      ["empty.example", []],
      ["a.localhost", ["93.184.216.34"]],
    ] as const) {
      const { error } = await run(async () => [...addresses], hostname, {});
      expect(error).toBeInstanceOf(BlockedAddressError);
    }
  });

  test("cause 사슬 안의 차단 오류를 찾는다", () => {
    const wrapped = new TypeError("fetch failed", { cause: new BlockedAddressError("x.example") });
    expect(isBlockedAddressError(wrapped)).toBe(true);
    expect(isBlockedAddressError(new TypeError("fetch failed", { cause: new Error("ECONNREFUSED") }))).toBe(false);
  });
});
