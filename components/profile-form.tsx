"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";

export function ProfileForm({ email, fullName }: { email: string; fullName: string }) {
  const router = useRouter();
  const [name, setName] = useState(fullName);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setMessage(null);
    setError(null);

    const supabase = createClient();
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      setError("로그인이 필요합니다.");
      setIsSaving(false);
      return;
    }
    // RLS가 본인 행만 허용한다. 일치하는 행이 없으면 data가 비어 있다.
    const { data, error } = await supabase
      .from("profiles")
      .update({ full_name: name.trim() })
      .eq("id", userData.user.id)
      .select("id");

    if (error || !data?.length) {
      setError(error?.message ?? "저장하지 못했습니다.");
    } else {
      setMessage("저장했습니다.");
      router.refresh();
    }
    setIsSaving(false);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-medium text-lg tracking-normal">설정</CardTitle>
        <CardDescription>프로필 정보를 확인하고 표시 이름을 바꿉니다.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={save} className="flex flex-col gap-6">
          <div className="grid gap-2">
            <Label htmlFor="email">이메일</Label>
            <Input id="email" type="email" value={email} readOnly disabled />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="full-name">표시 이름</Label>
            <Input
              id="full-name"
              value={name}
              maxLength={80}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
          <Button type="submit" disabled={isSaving}>
            {isSaving ? "저장하는 중..." : "저장"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
