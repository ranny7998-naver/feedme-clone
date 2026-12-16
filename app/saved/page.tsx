import { redirect } from "next/navigation";

import { SavedArticleList } from "@/components/saved-article-list";
import { listSavedArticles } from "@/lib/saved-articles";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "저장한 글 · URL → Markdown" };

export default async function SavedPage() {
  const supabase = await createClient();
  // 서버에서 검증된 신원으로만 판단한다. 클라이언트 상태는 믿지 않는다.
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) {
    redirect("/auth/login?next=/saved");
  }

  const articles = await listSavedArticles(supabase);

  return (
    <main className="mx-auto flex w-full max-w-[960px] flex-1 flex-col gap-6 px-4 py-6 text-sm">
      <div className="flex flex-col gap-1">
        <h1 className="text-[22px] font-semibold tracking-tight sm:text-[26px]">저장한 글</h1>
        <p className="text-muted-foreground">저장한 글은 나만 볼 수 있습니다. 최근에 저장한 글이 위에 옵니다.</p>
      </div>
      <SavedArticleList articles={articles} />
    </main>
  );
}
