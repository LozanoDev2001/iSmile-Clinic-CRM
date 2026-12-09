import { BILLING_ENABLED } from "@backend/config/features";
import type { Permission } from "@backend/config/permissions";

export interface SettingsSection {
  title: string;
  description: string;
  /** Unbuilt sections have no href and show a "Soon" tag instead of a link. */
  href?: string;
  mia?: boolean;
}

/** Every section, with the permission its page checks; My profile and Notifications are personal, so every role has them. */
export const SETTINGS_SECTIONS: (SettingsSection & { permission?: Permission })[] = [
  { title: "Clinic profile", description: "Name, hours, services", href: "/settings/clinic", permission: "settings.read" },
  { title: "Team & roles", description: "Accounts, windows and tabs", href: "/settings/team", permission: "users.read" },
  { title: "My profile", description: "Your name, password and devices", href: "/profile" },
  BILLING_ENABLED
    ? { title: "Services & prices", description: "Price list used on invoices", href: "/settings/services", permission: "settings.read" }
    : { title: "Services", description: "Services offered, durations and assigned dentists", href: "/settings/services", permission: "settings.read" },
  ...(BILLING_ENABLED ? [{ title: "Cancellation process", description: "Who can void invoices", permission: "settings.read" as const }] : []),
  { title: "Integrations", description: BILLING_ENABLED ? "Chat apps, phone, payments" : "Chat apps and phone", permission: "settings.read" },
  { title: "Notifications", description: "Your alerts and how you are told", href: "/settings/notifications" },
  { title: "Appearance", description: "Light or dark theme", permission: "settings.read" },
  { title: "crwdForce", description: "Mia’s persona, voice, handover rules", href: "/crwdforce/setup", mia: true, permission: "crwdforce.read" },
];
