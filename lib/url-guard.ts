import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

function ipv4Bytes(address: string): number[] {
  return address.split(".").map(Number);
}

function ipv6Bytes(address: string): number[] | null {
  let text = address.split("%")[0];
  const tail = text.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (tail) {
    const [a, b, c, d] = ipv4Bytes(tail[1]);
    text =
      text.slice(0, -tail[1].length) +
      ((a << 8) | b).toString(16) +
      ":" +
      ((c << 8) | d).toString(16);
  }
  const halves = text.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const rest = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - rest.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill("0"), ...rest];
  const bytes: number[] = [];
  for (const group of groups) {
    const value = parseInt(group, 16);
    if (Number.isNaN(value)) return null;
    bytes.push(value >> 8, value & 0xff);
  }
  return bytes;
}

function isBlockedIpv4([a, b, c]: number[]): boolean {
  return (
    a === 0 || // 0.0.0.0/8
    a === 10 || // 사설망
    a === 127 || // 루프백
    (a === 100 && b >= 64 && b <= 127) || // CGNAT
    (a === 169 && b === 254) || // 링크 로컬(클라우드 메타데이터 포함)
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && c === 0) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224 // 멀티캐스트와 예약 대역
  );
}

/** 사설망, 루프백, 링크 로컬 등 공개 인터넷이 아닌 IP 주소인지 판별한다. */
export function isBlockedIp(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return isBlockedIpv4(ipv4Bytes(address));
  if (version !== 6) return true; // 해석할 수 없으면 막는다.
  const bytes = ipv6Bytes(address);
  if (!bytes) return true;
  if (bytes.every((byte) => byte === 0)) return true; // ::
  if (bytes.slice(0, 15).every((byte) => byte === 0) && bytes[15] === 1) return true; // ::1
  const first = bytes[0];
  if ((first & 0xfe) === 0xfc) return true; // fc00::/7
  if (first === 0xff) return true; // 멀티캐스트
  if (first === 0xfe && (bytes[1] & 0xc0) >= 0x80) return true; // fe80::/10, fec0::/10
  const embedded = bytes.slice(12);
  const mapped = bytes.slice(0, 10).every((byte) => byte === 0) && bytes[10] === 0xff && bytes[11] === 0xff;
  const compatible = bytes.slice(0, 12).every((byte) => byte === 0);
  const nat64 = bytes[0] === 0 && bytes[1] === 0x64 && bytes[2] === 0xff && bytes[3] === 0x9b && bytes.slice(4, 12).every((byte) => byte === 0);
  if (mapped || compatible || nat64) return isBlockedIpv4(embedded);
  return false;
}

function isBlockedHostname(hostname: string): boolean {
  const name = hostname.toLowerCase().replace(/\.$/, "");
  return (
    name === "localhost" ||
    name.endsWith(".localhost") ||
    name.endsWith(".local") ||
    name.endsWith(".internal")
  );
}

export type Resolver = (hostname: string) => Promise<string[]>;

const defaultResolver: Resolver = async (hostname) =>
  (await lookup(hostname, { all: true, verbatim: true })).map((entry) => entry.address);

/**
 * 가져오기 전에 호스트가 공개 주소로만 해석되는지 확인한다.
 * 리다이렉트마다 다시 호출해야 한다. 막아야 하면 true를 돌려준다.
 */
export async function isBlockedUrl(
  url: URL,
  resolve: Resolver = defaultResolver,
): Promise<boolean> {
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(hostname)) return isBlockedIp(hostname);
  if (isBlockedHostname(hostname)) return true;
  const addresses = await resolve(hostname);
  return addresses.length === 0 || addresses.some(isBlockedIp);
}
