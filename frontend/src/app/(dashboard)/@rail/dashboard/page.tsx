import { FrontDeskRail } from "@/features/dashboard/components/front-desk-rail";
import { clinicToday } from "@/config/clinic";
import { listAppointments } from "@backend/features/appointments/appointments.service";
import { getBillingOverview } from "@backend/features/billing/billing.service";
import { getFrontDeskWeek } from "@backend/features/dashboard/dashboard.service";
import { getLeadBoard } from "@backend/features/leads/leads.service";
import { can, requirePageUser } from "@backend/lib/authorization";
import { showsFrontDeskRail } from "@/features/dashboard/front-desk-access";

const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" });

/** The front desk's week and worklist, shown inside the side menu as in the design. */
export default async function DashboardRail() {
  const user = await requirePageUser();
  if (!showsFrontDeskRail(user)) return null;
  const isoDate = clinicToday();
  const [week, billing, today, dueLeads] = await Promise.all([
    getFrontDeskWeek(user),
    can(user, "billing.read") ? getBillingOverview(user) : null,
    can(user, "appointments.read") ? listAppointments(user, { from: isoDate, to: isoDate }) : null,
    can(user, "leads.read") ? getLeadBoard(user, { who: "due" }) : null,
  ]);
  const callBacks = dueLeads ? Object.values(dueLeads.columns).flat() : [];
  return (
    <FrontDeskRail
      week={week}
      money={billing ? { collectedThisMonth: billing.collectedThisMonth, unpaidBalance: billing.unpaidBalance, unpaidCount: billing.unpaid.length } : null}
      today={today}
      callBacks={callBacks}
      isoDate={isoDate}
      month={monthLabel.format(new Date(`${isoDate.slice(0, 7)}-01T00:00:00Z`))}
    />
  );
}
