import { convertUrl } from "@/lib/convert";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let url: unknown;
  try {
    ({ url } = await request.json());
  } catch {
    return Response.json({ ok: false, code: "invalid-url" }, { status: 400 });
  }
  if (typeof url !== "string") {
    return Response.json({ ok: false, code: "invalid-url" }, { status: 400 });
  }
  const result = await convertUrl(url, { signal: request.signal });
  return Response.json(result, { headers: { "cache-control": "no-store" } });
}
