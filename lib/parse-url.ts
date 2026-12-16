/** 문자열이 http/https URL이면 URL 객체를, 아니면 null을 돌려준다. 브라우저와 서버가 함께 쓴다. */
export function parseHttpUrl(input: string): URL | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!url.hostname) return null;
  return url;
}
