import Link from "next/link";
import { Search } from "lucide-react";
import { ClinicLogo } from "@/components/shared/brand-logos";
import { StaffAvatar } from "@/components/shared/staff-avatar";
import { ProfilePhotoTrigger } from "@/features/auth/components/profile-photo-dialog";
import { LogoutIconButton } from "@/features/auth/components/session-buttons";
import { NotificationsButton } from "./notifications-button";
import { PrintScreenButton } from "./print-screen-button";
import { BILLING_ENABLED } from "@backend/config/features";

interface TopBarProps {
  userName: string;
  roleLabel: string;
  photo: string | null;
  /** Whether Mia (crwdForce) can draft replies; null hides the pill for people without crwdForce. */
  miaConnected: boolean | null;
}

export function TopBar({ userName, roleLabel, photo, miaConnected }: TopBarProps) {
  return (
    <header className="flex items-center gap-2 text-[#0E2A47] sm:gap-3 print:hidden">
      <Link
        href="/dashboard"
        aria-label="iSmile Dental Home dashboard"
        className="glass-pill inline-flex h-11 shrink-0 items-center rounded-full px-3.5 sm:h-[52px] sm:px-[18px]"
      >
        <ClinicLogo className="h-8 w-auto min-[360px]:w-auto sm:h-10 sm:w-auto desk:w-auto" />
      </Link>

      {/* Global search needs the Patients, Leads and Billing modules; disabled until they exist. */}
      <div className="glass-pill relative hidden h-[52px] max-w-[460px] min-w-0 flex-1 items-center rounded-full lg:flex">
        <Search className="pointer-events-none absolute left-[18px] size-[18px] text-[#5E6B7E]" strokeWidth={2} aria-hidden />
        <label htmlFor="topsearch" className="sr-only">
          Search the CRM
        </label>
        <input
          id="topsearch"
          disabled
          title={BILLING_ENABLED ? "Search arrives with the Patients, Leads and Billing modules" : "Search arrives with the Patients, Leads and Calendar modules"}
          placeholder={BILLING_ENABLED ? "Search patients, leads, invoices" : "Search patients, leads, bookings"}
          className="size-full rounded-full bg-transparent pr-5 pl-12 text-[15px] placeholder:text-[#5E6B7E] focus:outline-none disabled:cursor-not-allowed"
        />
      </div>

      <div className="flex-1" />

      <PrintScreenButton />

      <NotificationsButton />

      {miaConnected === null ? null : (
        <Link href="/crwdforce" className="glass-pill hidden h-[52px] items-center gap-2 rounded-full px-[18px] text-sm text-[#46566B] hover:brightness-[0.98] xl:inline-flex">
          <span className={miaConnected ? "size-2 rounded-full bg-[#2E9E63]" : "size-2 rounded-full bg-[#9AA6B6]"} aria-hidden />
          {miaConnected ? "Mia is drafting replies" : "Mia not connected"}
        </Link>
      )}

      <div className="glass-pill inline-flex h-11 shrink-0 items-center gap-2.5 rounded-full pr-1.5 pl-1 sm:h-[52px] sm:pr-2 sm:pl-1.5">
        <ProfilePhotoTrigger name={userName} photo={photo} className="rounded-full focus-visible:outline-2 focus-visible:outline-[#1D5296]">
          <StaffAvatar name={userName} photo={photo} className="size-9 sm:size-10" />
        </ProfilePhotoTrigger>
        <Link href="/profile" title="My profile" className="hidden flex-col rounded-lg leading-[1.15] hover:text-[#1D5296] sm:flex">
          <span className="text-[11px] text-[#5E6B7E]">{roleLabel}</span>
          <span className="max-w-[160px] truncate text-[15px] font-medium">{userName}</span>
        </Link>
        <LogoutIconButton />
      </div>
    </header>
  );
}
