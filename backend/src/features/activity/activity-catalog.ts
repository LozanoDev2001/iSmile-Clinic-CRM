import type { Permission } from "@backend/config/permissions";
import type { AuditAction } from "@backend/lib/logging/audit";

/** CRM areas an activity belongs to; a viewer sees an area's activity only with its read permission. */
export const ACTIVITY_MODULES = {
  sign_in: { label: "Sign-in", permission: "audit.read", href: "/settings/team?view=logs" },
  users: { label: "Users & Roles", permission: "users.read", href: "/settings/team" },
  settings: { label: "Settings", permission: "settings.read", href: "/settings/clinic" },
  services: { label: "Services", permission: "settings.read", href: "/settings/services" },
  leads: { label: "Leads", permission: "leads.read", href: "/leads" },
  contacts: { label: "Contacts", permission: "contacts.read", href: "/contacts" },
  patients: { label: "Patients", permission: "patients.read", href: "/patients" },
  clinical: { label: "Clinical records", permission: "patients.medical.read", href: "/patients" },
  calendar: { label: "Calendar", permission: "appointments.read", href: "/calendar" },
  messaging: { label: "Messaging", permission: "messaging.read", href: "/messaging" },
  mia: { label: "crwdForce (Mia)", permission: "crwdforce.read", href: "/crwdforce" },
  billing: { label: "Billing", permission: "billing.read", href: "/billing" },
  reports: { label: "Reports", permission: "reports.read", href: "/reports" },
} as const satisfies Record<string, { label: string; permission: Permission; href: string }>;

export type ActivityModule = keyof typeof ACTIVITY_MODULES;
export const ACTIVITY_MODULE_KEYS = Object.keys(ACTIVITY_MODULES) as ActivityModule[];

interface ActionInfo {
  module: ActivityModule;
  label: string;
  /** Sign-ins and record views: kept in the history, left out of the dashboard feed. */
  access?: true;
  failed?: true;
}

const CURRENT: Record<AuditAction, ActionInfo> = {
  "auth.login.succeeded": { module: "sign_in", label: "Signed in", access: true },
  "auth.login.failed": { module: "sign_in", label: "Failed sign-in attempt", access: true, failed: true },
  "auth.logout": { module: "sign_in", label: "Signed out", access: true },
  "auth.password.changed": { module: "sign_in", label: "Changed their password" },
  "auth.password_reset.requested": { module: "sign_in", label: "Requested a password reset" },
  "auth.password_reset.completed": { module: "sign_in", label: "Reset their password" },
  "auth.sessions.revoked": { module: "sign_in", label: "Signed out of all devices" },
  "user.profile.updated": { module: "users", label: "Updated a profile" },
  "user.profile_photo.updated": { module: "users", label: "Updated a profile photo" },
  "user.invited": { module: "users", label: "Invited a user" },
  "user.activated": { module: "users", label: "Activated a user" },
  "user.deactivated": { module: "users", label: "Deactivated a user" },
  "user.role.changed": { module: "users", label: "Changed a user's role" },
  "user.access.changed": { module: "users", label: "Changed a user's permissions" },
  "user.title.changed": { module: "users", label: "Changed a user's title" },
  "user.locked": { module: "users", label: "Account locked after wrong passwords", failed: true },
  "user.unlocked": { module: "users", label: "Unlocked an account" },
  "clinic.sign_in_rules.updated": { module: "settings", label: "Updated the sign-in rules" },
  "clinic.profile.updated": { module: "settings", label: "Updated the clinic profile" },
  "clinic.specialties.updated": { module: "settings", label: "Updated the clinical specialties" },
  "clinic.positions.updated": { module: "settings", label: "Updated the clinical positions" },
  "clinic.treatment_categories.updated": { module: "settings", label: "Updated the treatment categories" },
  "provider.profile.updated": { module: "users", label: "Updated a clinical profile" },
  "provider.schedule.updated": { module: "users", label: "Updated working hours" },
  "provider.schedule_override.saved": { module: "users", label: "Set special working hours" },
  "provider.schedule_override.removed": { module: "users", label: "Removed special working hours" },
  "service.created": { module: "services", label: "Created a service" },
  "service.updated": { module: "services", label: "Updated a service" },
  "service.archived": { module: "services", label: "Archived a service" },
  "service.defaults_restored": { module: "services", label: "Restored the default services" },
  "service.defaults_synced": { module: "services", label: "Synced the default services" },
  "patient.created": { module: "patients", label: "Registered a patient" },
  "patient.updated": { module: "patients", label: "Updated patient details" },
  "patient.primary_dentist.changed": { module: "patients", label: "Changed a patient's primary dentist" },
  "patient.medical.viewed": { module: "clinical", label: "Viewed medical records", access: true },
  "patient.medical.updated": { module: "clinical", label: "Updated medical records" },
  "patient.assessment.saved": { module: "clinical", label: "Saved an initial assessment" },
  "patient.treatment.requested": { module: "clinical", label: "Requested a treatment" },
  "patient.treatment.dentist_assigned": { module: "clinical", label: "Assigned a dentist to a treatment" },
  "patient.treatment.cancelled": { module: "clinical", label: "Cancelled a treatment" },
  "tooth_finding.recorded": { module: "clinical", label: "Recorded a dental chart finding" },
  "tooth_finding.ended": { module: "clinical", label: "Closed a dental chart finding" },
  "lead.created": { module: "leads", label: "Created a lead" },
  "lead.updated": { module: "leads", label: "Updated a lead" },
  "contact.created": { module: "contacts", label: "Created a contact" },
  "contact.updated": { module: "contacts", label: "Updated a contact" },
  "message.received": { module: "messaging", label: "Received a message" },
  "broadcast.sent": { module: "messaging", label: "Sent a broadcast" },
  "mia.drafted": { module: "mia", label: "Mia drafted a reply" },
  "mia.settings_updated": { module: "mia", label: "Updated Mia's settings" },
  "appointment.booked": { module: "calendar", label: "Booked an appointment" },
  "appointment.rescheduled": { module: "calendar", label: "Rescheduled an appointment" },
  "appointment.status_changed": { module: "calendar", label: "Updated an appointment" },
  "appointment.cancelled": { module: "calendar", label: "Cancelled an appointment" },
  "invoice.issued": { module: "billing", label: "Issued an invoice" },
  "invoice.adjusted": { module: "billing", label: "Adjusted an invoice" },
  "invoice.void_requested": { module: "billing", label: "Asked to cancel an invoice" },
  "invoice.void_declined": { module: "billing", label: "Declined an invoice cancellation" },
  "invoice.voided": { module: "billing", label: "Cancelled an invoice" },
  "payment.recorded": { module: "billing", label: "Recorded a payment" },
  "payment.corrected": { module: "billing", label: "Corrected a payment" },
  "claim.updated": { module: "billing", label: "Updated an HMO claim" },
  "payment_plan.created": { module: "billing", label: "Created a payment plan" },
  "payment_plan.cancelled": { module: "billing", label: "Cancelled a payment plan" },
  "installment.paid": { module: "billing", label: "Recorded an instalment payment" },
  "bank_account.added": { module: "billing", label: "Added a bank account" },
  "bank_transaction.added": { module: "billing", label: "Added a bank transaction" },
  "bank_transaction.matched": { module: "billing", label: "Matched a bank transaction" },
  "bank_transaction.unmatched": { module: "billing", label: "Unmatched a bank transaction" },
  "expense.recorded": { module: "billing", label: "Recorded an expense" },
  "expense.deleted": { module: "billing", label: "Deleted an expense" },
  "report.exported": { module: "reports", label: "Exported a report" },
};

/** Every action the activity history shows, including ones from features since retired that remain in the log. */
export const ACTIVITY_ACTIONS: Readonly<Record<string, ActionInfo>> = {
  ...CURRENT,
  "service.duplicated": { module: "services", label: "Duplicated a service" },
};

// Lead updates record which step was taken; these read better than "Updated a lead".
const LEAD_STEPS: Record<string, string> = {
  assign: "Reassigned a lead",
  book_consult: "Booked a consultation for a lead",
  follow_up: "Logged a lead follow-up",
  lost: "Marked a lead as lost",
  won: "Marked a lead as won",
  note: "Added a note to a lead",
  plan_sent: "Sent a treatment plan to a lead",
  reopen: "Reopened a lead",
  set_service: "Changed a lead's treatment",
  set_services: "Changed a lead's treatments",
};

const APPOINTMENT_STATUSES: Record<string, string> = {
  confirmed: "Confirmed an appointment",
  checked_in: "Checked in a patient",
  in_progress: "Started an appointment",
  completed: "Completed an appointment",
  no_show: "Marked an appointment as no-show",
};

/** The activity's wording, refined by the small facts stored with it. */
export function activityLabel(action: string, meta: Record<string, unknown>): string {
  const info = ACTIVITY_ACTIONS[action];
  if (!info) return action;
  if (action === "lead.updated" && meta.via === "website") return "Website request added to a lead";
  if (action === "lead.updated" && typeof meta.type === "string") return LEAD_STEPS[meta.type] ?? info.label;
  if (action === "lead.created" && meta.via === "website") return "Website request created a lead";
  if (action === "appointment.status_changed" && typeof meta.status === "string") return APPOINTMENT_STATUSES[meta.status] ?? info.label;
  return info.label;
}

/** Actions in the modules the viewer may read, optionally narrowed to one module or one kind. */
export function visibleActions(canRead: (p: Permission) => boolean, filter: { module?: ActivityModule; changesOnly?: boolean } = {}): string[] {
  return Object.entries(ACTIVITY_ACTIONS)
    .filter(([, info]) => canRead(ACTIVITY_MODULES[info.module].permission))
    .filter(([, info]) => !filter.module || info.module === filter.module)
    .filter(([, info]) => !filter.changesOnly || !info.access)
    .map(([action]) => action);
}
