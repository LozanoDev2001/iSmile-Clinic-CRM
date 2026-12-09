"use client";

import { useState, useTransition } from "react";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { saveNotificationPreferenceAction } from "@backend/features/notifications/notifications.controller";
import type { NotificationPreferenceDto } from "@backend/features/notifications/notifications.types";
import { Switch } from "@/components/shared/switch";

/** Per-category choices for the signed-in user only; security notices are always on. */
export function NotificationPreferences({ initial }: { initial: NotificationPreferenceDto[] }) {
  const [prefs, setPrefs] = useState(initial);
  const [pending, startTransition] = useTransition();

  const change = (pref: NotificationPreferenceDto, field: "inApp" | "email", value: boolean) => {
    const next = { ...pref, [field]: value };
    setPrefs((all) => all.map((p) => (p.category === pref.category ? next : p)));
    startTransition(async () => {
      const result = await saveNotificationPreferenceAction({ category: next.category, inApp: next.inApp, email: next.email }).catch(() => null);
      if (result?.success) return;
      setPrefs((all) => all.map((p) => (p.category === pref.category ? pref : p)));
      toast.error("Couldn't save that preference.");
    });
  };

  return (
    <section aria-label="Notification preferences" className="glass-card flex flex-col gap-3 rounded-[24px] p-5 max-[720px]:p-4">
      <div>
        <h2 className="text-[15px] font-semibold text-[#0E2A47]">Preferences</h2>
        <p className="text-xs text-[#5E6B7E]">Choose what reaches you. Emails never include patient details; they just ask you to sign in.</p>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-4 gap-y-3 text-[13px]" role="table" aria-label="Notification preferences">
        <span role="columnheader" className="text-[11px] font-semibold tracking-[0.06em] text-[#5E6B7E] uppercase">
          Category
        </span>
        <span role="columnheader" className="text-[11px] font-semibold tracking-[0.06em] text-[#5E6B7E] uppercase">
          In app
        </span>
        <span role="columnheader" className="text-[11px] font-semibold tracking-[0.06em] text-[#5E6B7E] uppercase">
          Email
        </span>
        {prefs.map((p) => (
          <div key={p.category} role="row" className="contents">
            <span role="cell" className="flex min-w-0 flex-col">
              <span className="flex items-center gap-1.5 font-medium text-[#0E2A47]">
                {p.label}
                {p.mandatory ? <Lock className="size-3.5 text-[#5E6B7E]" aria-label="Always on" /> : null}
              </span>
              <span className="text-xs text-[#5E6B7E]">{p.mandatory ? `${p.description}. Always on for your account's safety.` : p.description}</span>
            </span>
            <span role="cell">
              <Switch tone="navy" label={`${p.label} in the app`} checked={p.inApp} disabled={p.mandatory || pending} onChange={(v) => change(p, "inApp", v)} />
            </span>
            <span role="cell">
              <Switch tone="navy" label={`${p.label} by email`} checked={p.email} disabled={p.mandatory || pending} onChange={(v) => change(p, "email", v)} />
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
