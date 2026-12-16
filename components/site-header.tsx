import Link from "next/link";

import { SignOutButton } from "@/components/sign-out-button";
import { buttonVariants } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";

export async function SiteHeader() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const isSignedIn = Boolean(data?.claims);

  return (
    <nav
      aria-label="계정"
      className="mx-auto flex w-full max-w-5xl items-center justify-end gap-1 px-4 pt-3 sm:px-6"
    >
      {isSignedIn ? (
        <>
          <Link href="/saved" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            저장한 글
          </Link>
          <Link href="/settings" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            설정
          </Link>
          <SignOutButton />
        </>
      ) : (
        <Link href="/auth/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          로그인
        </Link>
      )}
    </nav>
  );
}
