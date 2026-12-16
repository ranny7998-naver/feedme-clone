"use client";

import { useState } from "react";
import { BookmarkIcon } from "lucide-react";
import { toast } from "sonner";

import { Button, buttonVariants } from "@/components/ui/button";
import type { ConvertSuccess } from "@/lib/convert";
import { saveArticle } from "@/lib/saved-articles";
import { createClient } from "@/lib/supabase/client";

const LABEL = "저장한 글에 저장";

/** 로그인 뒤 방금 변환하던 주소를 첫 화면 입력칸에 되돌려 받도록 `next`에 실어 보낸다. */
function loginHref(sourceUrl: string) {
  const next = `/?url=${encodeURIComponent(sourceUrl)}`;
  return `/auth/login?next=${encodeURIComponent(next)}`;
}

export function SaveSection({
  data,
  sourceUrl,
  isSignedIn,
}: {
  data: ConvertSuccess;
  sourceUrl: string;
  isSignedIn: boolean;
}) {
  const [signedIn, setSignedIn] = useState(isSignedIn);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (saving) return;
    setSaving(true);
    const outcome = await saveArticle(createClient(), { ...data, sourceUrl });
    setSaving(false);
    switch (outcome.status) {
      case "created":
        toast.success("저장했습니다. 저장한 글 목록에서 다시 볼 수 있습니다.");
        break;
      case "updated":
        toast.success("이미 저장한 글이라 최신 내용으로 바꿨습니다.");
        break;
      case "limit":
        toast.error("저장 한도(200개)에 도달했습니다. 글을 삭제한 뒤 저장하세요.");
        break;
      case "unauthenticated":
        setSignedIn(false);
        toast.error("로그인이 필요합니다. 로그인한 뒤 다시 저장하세요.");
        break;
      default:
        toast.error("저장하지 못했습니다. 잠시 뒤 다시 시도하세요.");
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-[13px] font-medium text-muted-foreground">저장한 글</h3>
      {signedIn ? (
        <Button size="sm" onClick={save} disabled={saving}>
          <BookmarkIcon />
          {LABEL}
        </Button>
      ) : (
        <a href={loginHref(sourceUrl)} className={buttonVariants({ size: "sm" })}>
          <BookmarkIcon />
          {LABEL}
        </a>
      )}
      {!signedIn && <p className="text-xs text-muted-foreground">로그인하면 이 글을 저장해 다시 볼 수 있습니다.</p>}
    </div>
  );
}
