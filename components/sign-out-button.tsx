"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

export function SignOutButton() {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  const signOut = async () => {
    setIsPending(true);
    await createClient().auth.signOut();
    router.push("/");
    // 서버 레이아웃의 헤더가 새 로그인 상태를 반영하도록 서버 UI를 다시 그린다.
    router.refresh();
    setIsPending(false);
  };

  return (
    <Button variant="ghost" size="sm" onClick={signOut} disabled={isPending}>
      로그아웃
    </Button>
  );
}
