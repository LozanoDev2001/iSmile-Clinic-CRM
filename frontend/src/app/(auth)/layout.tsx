import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ClinicLogo, VendorLogo } from "@/components/shared/brand-logos";
import { HOME_HERO, PHOTO_QUALITY } from "@/features/site/content/photos";
import { siteSans } from "@/features/site/lib/fonts";
import { cn } from "@/lib/utils";

/**
 * Auth shell (login, forgot / reset password) in the public website's theme.
 * Below lg: logo, form and footer stacked. lg+: the same column left, the clinic photo with the tagline right.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main
      className={cn(
        siteSans.variable,
        "site grid min-h-dvh flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]",
        // Shared CRM components (buttons, focus rings) pick up the website's indigo here.
        "[--primary:var(--color-brand-700)] [--ring:var(--color-brand-700)]",
      )}
    >
      <div className="flex min-w-0 flex-col px-5 pt-[max(20px,env(safe-area-inset-top))] pb-[max(20px,env(safe-area-inset-bottom))] sm:px-10 lg:px-[clamp(2.5rem,5vw,5.5rem)] lg:py-8">
        <header className="flex items-center justify-between gap-4">
          <Link href="/" aria-label="iSmile Dental Home website" className="rounded-soft">
            <ClinicLogo className="w-[150px] min-[360px]:w-[160px] sm:w-[180px] desk:w-[200px]" />
          </Link>
          <Link href="/" className="group inline-flex items-center gap-2 text-sm font-medium text-ink-soft transition-colors hover:text-brand-700">
            <span aria-hidden="true" className="inline-block transition-transform duration-200 group-hover:-translate-x-1">
              ←
            </span>
            Back to website
          </Link>
        </header>

        <div className="flex flex-1 items-center py-10 sm:py-14">
          <div className="mx-auto w-full max-w-[440px] desk:max-w-[480px]">
            <p className="site-label mb-4 text-clay-ink">Staff portal</p>
            {children}
          </div>
        </div>

        <footer className="flex flex-col items-center gap-3 border-t border-line pt-5 text-sm text-subtle sm:flex-row sm:flex-wrap sm:justify-between">
          <p>Need help? Contact your clinic administrator.</p>
          <p className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap">
            Custom CRM by <VendorLogo className="h-5 lg:h-6" />
          </p>
        </footer>
      </div>

      <aside aria-label="About iSmile CRM" className="relative hidden overflow-hidden lg:sticky lg:top-4 lg:m-4 lg:ml-0 lg:block lg:h-[calc(100dvh-2rem)] lg:self-start lg:rounded-soft">
        <Image src={HOME_HERO.src} alt="" fill priority sizes="55vw" quality={PHOTO_QUALITY} className="object-cover" />
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(to_top,rgb(18_32_86/0.92)_0%,rgb(18_32_86/0.55)_45%,rgb(18_32_86/0.05)_80%)]" />
        <div className="absolute inset-x-0 bottom-0 p-[clamp(2.5rem,4vw,4rem)] text-white">
          <p className="site-label text-brand-200">iSmile CRM</p>
          <p className="mt-5 text-[clamp(2.25rem,1rem+2.6vw,4rem)] leading-[1.04] font-medium tracking-[-0.035em]">
            Every patient answered.
            <br />
            <em className="text-brand-200">Every chair filled.</em>
          </p>
          <p className="mt-6 max-w-[34rem] text-lead text-white/85">
            A simpler way to manage your clinic, team, and patient relationships.
          </p>
        </div>
      </aside>
    </main>
  );
}
