import { Converter } from "@/components/converter";
import { parseHttpUrl } from "@/lib/parse-url";
import { createClient } from "@/lib/supabase/server";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ url?: string | string[] }>;
}) {
  const { url } = await searchParams;
  // 로그인하고 돌아올 때 방금 변환하던 주소를 입력칸에 채운다. http/https 주소만 받는다.
  const initialUrl = typeof url === "string" && parseHttpUrl(url) ? url.trim() : "";

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();

  return <Converter isSignedIn={Boolean(data?.claims)} initialUrl={initialUrl} />;
}
