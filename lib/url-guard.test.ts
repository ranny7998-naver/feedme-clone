import { describe, expect, test } from "vitest";

import { parseHttpUrl } from "@/lib/parse-url";
import { isBlockedIp, isBlockedUrl } from "@/lib/url-guard";

describe("parseHttpUrl", () => {
  test("http와 https만 받는다", () => {
    expect(parseHttpUrl("https://example.com/a")?.hostname).toBe("example.com");
    expect(parseHttpUrl("  http://example.com ")?.protocol).toBe("http:");
    for (const bad of ["example.com", "ftp://example.com", "javascript:alert(1)", "file:///etc/passwd", "", "http://"]) {
      expect(parseHttpUrl(bad)).toBeNull();
    }
  });
});

describe("isBlockedIp", () => {
  test.each([
    "127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.0.1", "169.254.169.254",
    "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "::", "fe80::1", "fc00::1", "fd12::1",
    "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:192.168.1.1", "ff02::1",
    // 전이 IPv6 주소: 6to4, Teredo, 로컬 NAT64, IPv4-translated, ISATAP
    "2002:7f00:1::1", "2002:c0a8:101::", "2002:a9fe:a9fe::1", "2001:0:4136:e378:8000:63bf:3fff:fdd2",
    "64:ff9b:1::a00:1", "::ffff:0:7f00:1", "2001:db8::5efe:a00:1", "2001:db8::200:5efe:c0a8:101",
  ])("%s는 막는다", (ip) => expect(isBlockedIp(ip)).toBe(true));

  test.each([
    "93.184.216.34", "8.8.8.8", "172.32.0.1", "2606:2800:220:1:248:1893:25c8:1946", "::ffff:8.8.8.8",
    "2002:808:808::1", "2001:4860:4860::8888", "64:ff9b::808:808", "2001:db8::5efe:808:808",
  ])(
    "%s는 허용한다",
    (ip) => expect(isBlockedIp(ip)).toBe(false),
  );
});

describe("isBlockedUrl", () => {
  const publicResolver = async () => ["93.184.216.34"];
  test("IP 리터럴과 정수·16진 표기도 막는다", async () => {
    for (const href of ["http://127.0.0.1/", "http://2130706433/", "http://0x7f.1/", "http://[::1]/", "http://10.0.0.1:8080/"]) {
      expect(await isBlockedUrl(new URL(href), publicResolver)).toBe(true);
    }
  });
  test("localhost 계열 이름을 막는다", async () => {
    for (const href of ["http://localhost/", "http://a.localhost/", "http://printer.local/"]) {
      expect(await isBlockedUrl(new URL(href), publicResolver)).toBe(true);
    }
  });
  test("공개 주소만 가리키면 허용하고, 하나라도 사설이면 막는다", async () => {
    expect(await isBlockedUrl(new URL("https://example.com/"), publicResolver)).toBe(false);
    expect(await isBlockedUrl(new URL("https://example.com/"), async () => ["93.184.216.34", "10.0.0.5"])).toBe(true);
    expect(await isBlockedUrl(new URL("https://example.com/"), async () => [])).toBe(true);
  });
});
