import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AccessDenied } from "@/components/shared/access-denied";
import { KeyedListCard } from "@/features/settings/components/keyed-list-card";
import { PriceList } from "@/features/settings/components/price-list";
import { ServicesTable } from "@/features/settings/components/services-table";
import { SettingsShell } from "@/features/settings/components/settings-shell";
import { TabNav } from "@/features/settings/components/team/tab-nav";
import { TeamWorkspace } from "@/features/settings/components/team/team-workspace";
import { updateTreatmentCategoriesAction } from "@backend/features/catalog/catalog.controller";
import { getServicesTable, getTreatmentCategories, listServices } from "@backend/features/catalog/catalog.service";
import { getClinicProfile } from "@backend/features/settings/settings.service";
import { can, pageCan, type AuthUser } from "@backend/lib/authorization";
import { BILLING_ENABLED } from "@backend/config/features";

export const metadata: Metadata = { title: BILLING_ENABLED ? "Services & prices" : "Services" };

const SERVICES_PATH = "/settings/services";
const TABS = [
  { key: "services", label: "Services", href: SERVICES_PATH },
  { key: "categories", label: "Service categories", href: `${SERVICES_PATH}?tab=categories` },
] as const;

type SearchParams = Promise<{ tab?: string; open?: string }>;

export default async function ServicesSettingsPage({ searchParams }: { searchParams: SearchParams }) {
  const { user, allowed } = await pageCan("settings.read");
  if (!allowed) return <AccessDenied />;
  const { tab, open } = await searchParams;
  const canEdit = can(user, "settings.update");

  if (BILLING_ENABLED) return <PriceListPage user={user} canEdit={canEdit} tab={tab === "categories" ? "categories" : "services"} />;
  // The categories tab is now part of the one table; old links land on it.
  if (tab) redirect(SERVICES_PATH);

  return (
    <SettingsShell>
      <ServicesTable table={await getServicesTable(user)} canEdit={canEdit} initialOpen={open ? open.split(",").filter(Boolean) : []} />
    </SettingsShell>
  );
}

/** The price list and category editor as they were, used while billing is on. */
async function PriceListPage({ user, canEdit, tab }: { user: AuthUser; canEdit: boolean; tab: "services" | "categories" }) {
  const [services, profile, categories] = await Promise.all([listServices(user), getClinicProfile(user), getTreatmentCategories(user)]);
  // How many dental services sit under each category, so staff see what a rename or switch-off affects.
  const counts: Record<string, number> = {};
  for (const s of services) if (s.kind === "service" && s.categoryKey) counts[s.categoryKey] = (counts[s.categoryKey] ?? 0) + 1;

  return (
    <SettingsShell>
      <TeamWorkspace>
        <TabNav label="Services sections" items={[...TABS]} active={tab} />
        {tab === "services" ? (
          <PriceList services={services} categories={categories} canEdit={canEdit} vatRegistered={profile.vatRegistered} />
        ) : (
          <KeyedListCard
            title="Service Categories"
            description="Organise the dental treatments offered by your clinic. Service categories are used for booking, service assignment and reporting and are separate from dentists' professional specialties."
            noun="service category"
            nounPlural="service categories"
            usage={{ counts, noun: "service", nounPlural: "services" }}
            entries={categories}
            canEdit={canEdit}
            save={updateTreatmentCategoriesAction}
          />
        )}
      </TeamWorkspace>
    </SettingsShell>
  );
}
