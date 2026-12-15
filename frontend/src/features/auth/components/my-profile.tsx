"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { SaveBar } from "@/features/settings/components/team/save-bar";
import { lastSignInText } from "@/features/settings/components/team/team-routes";
import { buttonClass, useTeamWorkspace, useUnsavedChanges } from "@/features/settings/components/team/team-workspace";
import { ACCESS_LEVEL_LABELS, VISIBLE_MODULES, VISIBLE_MODULE_GROUPS, type AccessLevel, type AccessMap } from "@backend/config/access";
import { revokeAllSessionsAction, updateProfileAction } from "@backend/features/auth/auth.controller";
import type { MyAccount } from "@backend/features/auth/auth.types";
import { updateProfileSchema } from "@backend/features/auth/password.schema";
import { callAction } from "@/lib/call-action";

const field =
  "h-10 w-full rounded-full border border-[#D5DCE5] bg-white px-4 text-sm outline-none focus-visible:border-[#1D5296] focus-visible:ring-3 focus-visible:ring-[#1D5296]/15 aria-invalid:border-[#D9483B]";

function ReadOnly({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-[13px] text-[#46566B]">{label}</span>
      <span className="truncate text-sm">{value}</span>
    </div>
  );
}

interface ProfileDetailsProps {
  name: string;
  email: string;
  roleLabel: string;
  account: MyAccount;
}

/** Your name is yours to change; email, role and title are set by the clinic. */
export function ProfileDetails({ name, email, roleLabel, account }: ProfileDetailsProps) {
  const router = useRouter();
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const dirty = value.trim() !== name;
  useUnsavedChanges("my-details", dirty);

  const save = () =>
    startTransition(async () => {
      const parsed = updateProfileSchema.safeParse({ name: value });
      if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Check your name.");
      setError(null);
      const result = await callAction(() => updateProfileAction(parsed.data));
      if (!result.success) {
        setError(result.error.fields?.name?.[0] ?? null);
        return void toast.error(result.error.message);
      }
      toast.success(result.message ?? "Profile saved.");
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col">
        <h3 className="text-[15px] font-medium">Details</h3>
        <p className="text-[13px] text-[#5E6B7E]">Your email, role and job title are managed by your clinic administrator in Team &amp; roles.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex min-w-0 flex-col gap-1">
          <span className="text-[13px] text-[#46566B]">Full name</span>
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            autoComplete="name"
            maxLength={255}
            disabled={pending}
            aria-invalid={!!error}
            aria-describedby={error ? "my-name-error" : undefined}
            className={field}
          />
          {error ? (
            <span id="my-name-error" className="text-xs text-[#A1301F]">
              {error}
            </span>
          ) : null}
        </label>
        <ReadOnly label="Work email" value={email} />
        <ReadOnly label="Role" value={roleLabel} />
        <ReadOnly label="Job title" value={account.jobTitle ?? "Not set"} />
        {account.staffCode ? <ReadOnly label="Staff code" value={account.staffCode} /> : null}
      </div>
      <SaveBar
        dirty={dirty}
        pending={pending}
        saveLabel="Save details"
        onSave={save}
        onDiscard={() => {
          setValue(name);
          setError(null);
        }}
      />
    </div>
  );
}

/** Ends every session, this one included; the server then sends the user to sign in again. */
export function SignOutEverywhere({ account }: { account: MyAccount }) {
  const { confirm } = useTeamWorkspace();
  const [pending, startTransition] = useTransition();
  const others = Math.max(0, account.activeSessions - 1);

  const run = () =>
    startTransition(async () => {
      const ok = await confirm({
        title: "Sign out of all devices?",
        body: "Every device you are signed in on, including this one, is signed out now. You will need your password to sign in again.",
        confirmLabel: "Sign out everywhere",
        danger: true,
      });
      if (!ok) return;
      const result = await callAction(() => revokeAllSessionsAction());
      if (result && !result.success) toast.error(result.error.message);
    });

  return (
    <section aria-label="Sessions" className="flex flex-col gap-3">
      <h3 className="text-[15px] font-medium">Sessions</h3>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="flex flex-col gap-0.5 rounded-2xl bg-[#F4F6F9]/80 px-3.5 py-2.5">
          <span className="text-xs text-[#5E6B7E]">Previous sign-in</span>
          <span className="text-sm">{account.previousSignInAt ? lastSignInText(account.previousSignInAt) : "This is your first sign-in"}</span>
        </div>
        <div className="flex flex-col gap-0.5 rounded-2xl bg-[#F4F6F9]/80 px-3.5 py-2.5">
          <span className="text-xs text-[#5E6B7E]">Signed in elsewhere</span>
          <span className="text-sm">{others ? `${others} other session${others === 1 ? "" : "s"}` : "Only this device"}</span>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F1C9C3] bg-[#FDF6F5] px-3.5 py-3">
        <span className="flex min-w-0 flex-[1_1_240px] flex-col">
          <span className="text-sm">Sign out of all devices</span>
          <span className="text-xs text-[#5E6B7E]">Lost a phone or used a shared computer? End every session now.</span>
        </span>
        <button type="button" disabled={pending} onClick={run} className={buttonClass.danger}>
          {pending ? "Signing out…" : "Sign out everywhere"}
        </button>
      </div>
    </section>
  );
}

const LEVEL_STYLES: Record<AccessLevel, string> = {
  NONE: "bg-[#EEF1F5] text-[#5E6B7E]",
  VIEW: "bg-[#DCEAFB] text-[#0E2A47]",
  FULL: "btn-navy text-white",
};

/** Read-only view of the windows and tabs this account can open, as granted in Team & roles. */
export function MyAccess({ access, firstName }: { access: AccessMap; firstName: string }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col">
        <h3 className="text-[15px] font-medium">My access</h3>
        <p className="text-[13px] text-[#5E6B7E]">What you can open, {firstName}. View allows reading only; Full allows changes. Ask an owner or manager if you need more.</p>
      </div>
      {VISIBLE_MODULE_GROUPS.map((group) => (
        <section key={group} aria-label={group} className="overflow-hidden rounded-2xl border border-[#E3E7ED] bg-white/70">
          <h4 className="bg-[#F4F6F9]/80 px-3.5 py-2 text-xs font-medium tracking-[0.08em] text-[#46566B] uppercase">{group}</h4>
          <ul className="flex flex-col px-3.5">
            {VISIBLE_MODULES.filter((m) => m.group === group).map((m) => {
              const value = access[m.key];
              const tabs: readonly { key: string; label: string }[] = "tabs" in m ? m.tabs : [];
              const shownTabs = tabs.filter((t) => value.tabs.includes(t.key));
              return (
                <li key={m.key} className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F4] py-2.5 last:border-0">
                  <span className="flex min-w-0 flex-[1_1_220px] flex-col">
                    <span className={cn("text-sm", value.level === "NONE" && "text-[#5E6B7E]")}>{m.label}</span>
                    {tabs.length && value.level !== "NONE" ? (
                      <span className="text-xs text-[#5E6B7E]">Tabs: {shownTabs.map((t) => t.label).join(", ") || "none"}</span>
                    ) : null}
                  </span>
                  <span className={cn("inline-flex h-7 items-center gap-1 rounded-full px-3 text-xs", LEVEL_STYLES[value.level])}>
                    {value.level === "NONE" ? null : <Check className="size-3" strokeWidth={3} aria-hidden />}
                    {ACCESS_LEVEL_LABELS[value.level]}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
