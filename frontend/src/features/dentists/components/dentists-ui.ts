import { clinicToday } from "@backend/config/clinic";

export const DENTIST_TABS = ["overview", "schedule", "profile", "services", "patients"] as const;
export type DentistTab = (typeof DENTIST_TABS)[number];

export const TAB_LABELS: Record<DentistTab, string> = {
  overview: "Overview",
  schedule: "Schedule",
  profile: "Clinical profile",
  services: "Services",
  patients: "Patients",
};

export const toDentistTab = (value: string | undefined): DentistTab => (DENTIST_TABS as readonly string[]).includes(value ?? "") ? (value as DentistTab) : "overview";

export interface BoardLocation {
  dentist?: string;
  date: string;
  tab: DentistTab;
}

export function boardHref({ dentist, date, tab }: BoardLocation) {
  const params = new URLSearchParams();
  if (dentist) params.set("dentist", dentist);
  if (date !== clinicToday()) params.set("date", date);
  if (tab !== "overview") params.set("tab", tab);
  const qs = params.toString();
  return qs ? `/dentists?${qs}` : "/dentists";
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export const cardClass = "rounded-2xl border border-[#E1E7EF] bg-white";
export const focusRing = "outline-none focus-visible:ring-3 focus-visible:ring-[#205B99]/40";
export const outlineButtonClass = `inline-flex h-11 items-center gap-2 rounded-xl border border-[#D5DEEA] bg-white px-4 text-sm font-medium text-[#17334E] transition-colors duration-150 hover:bg-[#F3F6FA] motion-reduce:transition-none ${focusRing}`;
export const primaryButtonClass = `fill-orange inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold text-[#17334E] transition-[filter] duration-150 hover:brightness-105 motion-reduce:transition-none ${focusRing}`;
