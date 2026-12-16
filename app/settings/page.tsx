import { redirect } from "next/navigation";

import { ProfileForm } from "@/components/profile-form";
import { createClient } from "@/lib/supabase/server";

export default async function SettingsPage() {
  const supabase = await createClient();
  // 서버에서 검증된 신원으로만 판단한다. 클라이언트 상태는 믿지 않는다.
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) {
    redirect("/auth/login?next=/settings");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("email, full_name")
    .eq("id", claims.claims.sub)
    .single();

  return (
    <main className="mx-auto w-full max-w-md px-4 py-10">
      <ProfileForm email={profile?.email ?? ""} fullName={profile?.full_name ?? ""} />
    </main>
  );
}
