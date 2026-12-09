"use client";

import { useTransition } from "react";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { logoutAction } from "@backend/features/auth/auth.controller";

export function LogoutButton() {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={() => startTransition(() => logoutAction())}
      className="w-full justify-start"
    >
      <LogOut data-icon="inline-start" />
      {pending ? "Signing out…" : "Sign out"}
    </Button>
  );
}

export function LogoutIconButton() {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => startTransition(() => logoutAction())}
      aria-label="Sign out"
      title="Sign out"
      className="grid size-9 place-items-center rounded-full text-[#0E2A47] transition-colors hover:bg-[#0E2A47]/5 disabled:opacity-50"
    >
      <LogOut className="size-[18px]" strokeWidth={1.8} aria-hidden />
    </button>
  );
}
