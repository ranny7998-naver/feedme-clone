"use client";

import Link from "next/link";
import { useState } from "react";
import { BookmarkIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { deleteSavedArticle, type SavedArticleSummary } from "@/lib/saved-articles";
import { createClient } from "@/lib/supabase/client";

// 서버와 브라우저의 시간대가 달라도 같은 문자열이 나오도록 시간대를 고정한다.
const savedAtFormat = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  dateStyle: "medium",
  timeStyle: "short",
});

export function SavedArticleList({ articles }: { articles: SavedArticleSummary[] }) {
  const [items, setItems] = useState(articles);
  const [pending, setPending] = useState<SavedArticleSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function confirmDelete() {
    if (!pending || deleting) return;
    const target = pending;
    setDeleting(true);
    try {
      await deleteSavedArticle(createClient(), target.id);
      setItems((current) => current.filter((item) => item.id !== target.id));
      setPending(null);
      toast.success("삭제했습니다.");
    } catch {
      setPending(null);
      toast.error("삭제하지 못했습니다. 잠시 뒤 다시 시도하세요.");
    } finally {
      setDeleting(false);
    }
  }

  if (items.length === 0) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <BookmarkIcon />
          </EmptyMedia>
          <EmptyTitle>저장한 글이 없습니다</EmptyTitle>
          <EmptyDescription>변환한 글을 저장하면 여기에서 다시 볼 수 있습니다.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Link href="/" className={buttonVariants({ size: "sm" })}>
            글 변환하러 가기
          </Link>
        </EmptyContent>
      </Empty>
    );
  }

  return (
    <>
      <ul className="flex flex-col gap-3">
        {items.map((article) => (
          <li key={article.id}>
            <Card className="flex-row items-center gap-3 p-4">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <Link
                  href={`/saved/${article.id}`}
                  className="text-base leading-snug font-medium break-words underline-offset-4 hover:underline"
                >
                  {article.title || article.domain}
                </Link>
                <p className="flex flex-wrap gap-x-2.5 text-[13px] text-muted-foreground">
                  {[
                    article.site || article.domain,
                    `단어 ${article.wordCount.toLocaleString("ko-KR")}개`,
                    savedAtFormat.format(new Date(article.savedAt)),
                  ].map((part, index) => (
                    <span key={index} className="after:ml-2.5 after:content-['·'] last:after:content-none">
                      {part}
                    </span>
                  ))}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`${article.title || article.domain} 삭제`}
                title="삭제"
                onClick={() => setPending(article)}
              >
                <Trash2Icon />
              </Button>
            </Card>
          </li>
        ))}
      </ul>

      <AlertDialog open={pending !== null} onOpenChange={(open) => !open && !deleting && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>저장한 글을 삭제할까요?</AlertDialogTitle>
            <AlertDialogDescription>
              “{pending?.title || pending?.domain}” ({pending?.site || pending?.domain})을(를) 삭제하면 되돌릴 수 없습니다.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>취소</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={confirmDelete} disabled={deleting}>
              삭제
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
