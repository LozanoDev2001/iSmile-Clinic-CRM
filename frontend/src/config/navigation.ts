import {
  CalendarDays,
  ChartLine,
  Filter,
  Headphones,
  LayoutGrid,
  MessageSquare,
  Settings,
  SquareUser,
  UserRound,
  Stethoscope,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Permission } from "@backend/config/permissions";

export interface NavModule {
  key: string;
  href: string;
  label: string;
  /** Shorter label for the phone bottom bar. */
  shortLabel?: string;
  icon: LucideIcon;
  /** URL prefix that marks the item active, when `href` is a page inside the section. */
  section?: string;
  permission?: Permission;
  /** Not built yet: served by the placeholder page with this description. */
  comingSoon?: string;
}

/** Single source of truth for the sidebar, the phone menu and the module placeholder pages. */
export const NAV_MODULES: NavModule[] = [
  { key: "dashboard", href: "/dashboard", label: "Dashboard", shortLabel: "Home", icon: LayoutGrid },
  {
    key: "crwdforce",
    href: "/crwdforce",
    label: "crwdForce",
    icon: Headphones,
    permission: "crwdforce.read",
  },
  {
    key: "leads",
    href: "/leads",
    label: "Leads",
    icon: Filter,
    permission: "leads.read",
  },
  {
    key: "contacts",
    href: "/contacts",
    label: "Contacts",
    icon: SquareUser,
    permission: "contacts.read",
  },
  {
    key: "patients",
    href: "/patients",
    label: "Patients",
    icon: Users,
    permission: "patients.read",
  },
  {
    key: "messaging",
    href: "/messaging",
    label: "Messaging",
    shortLabel: "Messages",
    icon: MessageSquare,
    permission: "messaging.read",
  },
  {
    key: "calendar",
    href: "/calendar",
    label: "Calendar",
    icon: CalendarDays,
    permission: "appointments.read",
  },
  {
    key: "dentists",
    href: "/dentists",
    label: "Dentists",
    icon: Stethoscope,
    permission: "dentists.read",
  },
  {
    key: "reports",
    href: "/reports",
    label: "Reports",
    icon: ChartLine,
    permission: "reports.read",
  },
  // Links straight to the page /settings redirects settings.read users to, saving a server round trip per click.
  { key: "settings", href: "/settings/clinic", section: "/settings", label: "Settings", icon: Settings, permission: "settings.read" },
  // Shown in place of Settings for people without Settings access, so everyone can reach their own profile.
  { key: "profile", href: "/profile", label: "My profile", shortLabel: "Profile", icon: UserRound },
];

export function findComingSoonModule(key: string): NavModule | undefined {
  return NAV_MODULES.find((m) => m.key === key && m.comingSoon);
}
