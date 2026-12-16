import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeftIcon, ExternalLinkIcon } from "lucide-react";

import { ArticleView } from "@/components/article-view";
import { buttonVariants } from "@/components/ui/button";
import { getSavedArticle } from "@/lib/saved-articles";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function SavedArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) {
    redirect(`/auth/login?next=${encodeURIComponent(`/saved/${id}`)}`);
  }
  if (!UUID.test(id)) notFound();

  // RLS가 본인 글만 돌려준다. 남의 글이나 없는 글은 똑같이 찾을 수 없다고 안내한다.
  const article = await getSavedArticle(supabase, id);
  if (!article) notFound();

  return (
    <main className="mx-auto flex w-full max-w-[960px] flex-1 flex-col gap-4 px-4 py-6 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/saved" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          <ArrowLeftIcon />
          저장한 글
        </Link>
        <a
          href={article.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({ variant: "ghost", size: "sm" })}
        >
          원본 보기
          <ExternalLinkIcon />
        </a>
      </div>
      <ArticleView data={article} />
    </main>
  );
}
