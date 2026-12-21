"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { ChevronDown, Eye, EyeOff, LockKeyhole, TriangleAlert, UserRound } from "lucide-react";
import { FormRootError, FormTextField } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { FieldGroup } from "@/components/ui/field";
import { Arrow, buttonClasses } from "@/features/site/components/ui/button-link";
import { useActionForm } from "@/hooks/use-action-form";
import { cn } from "@/lib/utils";
import { loginAction } from "@backend/features/auth/auth.controller";
import type { DemoAccount } from "@backend/features/auth/demo-accounts.service";
import { loginSchema } from "@backend/features/auth/login.schema";

const inputClass =
  "h-12 rounded-soft border-line bg-white px-4 text-base text-ink shadow-none transition-[border-color,box-shadow] md:text-base desk:h-[52px] placeholder:text-subtle/80 hover:border-brand-300 focus-visible:border-brand-700 focus-visible:ring-[3px] focus-visible:ring-brand-700/15";

const iconClass = "size-5 text-subtle";

interface LoginFormProps {
  callbackUrl?: string;
  /** Development-only shortcuts; null/undefined hides the section. */
  demo?: { password: string; accounts: DemoAccount[] } | null;
}

export function LoginForm({ callbackUrl, demo }: LoginFormProps) {
  const { form, onSubmit, isPending } = useActionForm({
    schema: loginSchema,
    defaultValues: { email: "", password: "", remember: true, callbackUrl },
    action: loginAction,
    sessionRequired: false,
    onError: (error) => {
      if (error.code !== "UNAUTHENTICATED") return;
      form.setValue("password", "");
      form.setFocus("password");
    },
  });
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);

  useEffect(() => form.setFocus("email"), [form]);

  const trackCapsLock = (event: KeyboardEvent<HTMLInputElement>) => setCapsLockOn(event.getModifierState("CapsLock"));

  const fillDemo = (email: string) => {
    if (!demo) return;
    form.clearErrors();
    form.setValue("email", email, { shouldDirty: true });
    form.setValue("password", demo.password, { shouldDirty: true });
  };

  return (
    <div className="animate-in duration-500 fade-in slide-in-from-bottom-2 motion-reduce:animate-none">
      <form onSubmit={onSubmit} noValidate>
        <FieldGroup className="gap-4 desk:gap-5 [&_[data-slot=field-label]]:text-sm [&_[data-slot=field-label]]:font-medium [&_[data-slot=field-label]]:text-ink">
          <FormRootError form={form} />
          <FormTextField
            form={form}
            name="email"
            label="Email or staff ID"
            type="text"
            inputMode="email"
            placeholder="Enter your email or staff ID"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            className={inputClass}
            startAdornment={<UserRound className={iconClass} />}
          />
          <FormTextField
            form={form}
            name="password"
            label="Password"
            type={showPassword ? "text" : "password"}
            placeholder="Enter your password"
            autoComplete="current-password"
            className={inputClass}
            onKeyDown={trackCapsLock}
            onKeyUp={trackCapsLock}
            description={
              capsLockOn ? (
                <span role="status" className="flex items-center gap-1.5 text-sm text-[#A15C07]">
                  <TriangleAlert className="size-4" aria-hidden />
                  Caps Lock is on
                </span>
              ) : null
            }
            startAdornment={<LockKeyhole className={iconClass} />}
            endAdornment={
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="grid size-10 place-items-center rounded-soft text-subtle transition-colors hover:bg-brand-50 hover:text-ink"
              >
                {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
              </button>
            }
          />

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <label className="flex cursor-pointer items-center gap-2.5 text-[15px] text-ink-soft select-none">
              <input
                type="checkbox"
                {...form.register("remember")}
                className="size-5 cursor-pointer accent-brand-700"
              />
              Keep me signed in
            </label>
            <Link
              href="/forgot-password"
              className="text-[15px] font-medium text-clay-ink underline-offset-4 transition-colors hover:text-brand-900 hover:underline"
            >
              Forgot password?
            </Link>
          </div>

          <SubmitButton
            pending={isPending}
            pendingLabel="Signing in…"
            className={cn(buttonClasses("primary", "lg"), "mt-2 w-full")}
          >
            Sign in
            <Arrow />
          </SubmitButton>
        </FieldGroup>
      </form>

      {demo ? (
        <div className="mt-8 border-t border-line">
          <button
            type="button"
            onClick={() => setDemoOpen((v) => !v)}
            aria-expanded={demoOpen}
            aria-controls="demo-accounts"
            className="flex w-full items-center justify-between pt-5 pb-1.5 text-left text-[15px] font-medium text-ink transition-colors hover:text-brand-700"
          >
            Explore demo accounts
            <ChevronDown className={cn("size-5 transition-transform", !demoOpen && "-rotate-90")} />
          </button>
          {demoOpen ? (
            <div id="demo-accounts" className="mt-2 animate-in duration-200 fade-in motion-reduce:animate-none">
              <p className="text-xs text-subtle">
                Password for all: <span className="font-semibold text-ink">{demo.password}</span> · tap an
                account to fill it in
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {demo.accounts.map((account) => (
                  <button
                    key={account.email}
                    type="button"
                    onClick={() => fillDemo(account.email)}
                    title={account.note ? `${account.email} · ${account.note}, cannot sign in` : account.email}
                    className={cn(
                      "rounded-soft border border-line bg-white px-3 py-1.5 text-xs transition-colors hover:border-brand-700 hover:text-brand-700",
                      account.note ? "text-subtle" : "text-ink",
                    )}
                  >
                    {account.label}
                    {account.note ? ` · ${account.note}` : ""}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
