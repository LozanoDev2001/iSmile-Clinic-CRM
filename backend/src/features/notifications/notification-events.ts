import { CLINIC_TIME_ZONE } from "@backend/config/clinic";
import type { Permission } from "@backend/config/permissions";
import type { StaffAccess } from "@backend/features/users/staff-access";
import type { EntityType } from "./notification-access";
import type { NotificationCategory, NotificationPriority } from "./notifications.types";

/**
 * The notification registry: every event the app can raise, who receives it, what they must still
 * be allowed to see for it to stay visible, and what it says. Services only name the event and pass
 * the facts; recipient rules live here, in one place.
 *
 * Privacy rules applied to every entry:
 * - In-app text may name a patient or lead only when the recipient can open that record; the access
 *   gate hides the notice as soon as they can't. Never diagnoses, treatment notes, message text,
 *   amounts or contact details.
 * - Email text is generic (no names, numbers or IDs) and only points people to sign in.
 * - The person who acted is not notified, except for security notices about their own account.
 */

export interface EventContext {
  clinicId: string;
  /** Who did it; null for the scheduler. */
  actorId: string | null;
  /** Active staff of the clinic with their current permissions (loaded once per event). */
  staff: () => Promise<StaffAccess[]>;
}

interface Rendered {
  title: string;
  body: string | null;
  link: string | null;
  entityId: string | null;
}

export interface EventDefinition<P> {
  category: NotificationCategory;
  priority: (payload: P) => NotificationPriority;
  /** Permission the recipient must hold now to see it; null for personal security notices. */
  permission: Permission | null;
  entity: EntityType | null;
  /** Visible only while the recipient is still the record's assignee (e.g. call reminders). */
  assigneeBound?: boolean;
  /** Security notices: always shown, always emailed, and sent to the actor when it is their account. */
  mandatory?: boolean;
  /** One unread notice per record and person: a new event refreshes it instead of adding another. */
  collapse?: boolean;
  /** Same key for the same recipient is stored once, so repeats of one event can't duplicate. */
  dedupeKey?: (payload: P) => string;
  expiresInDays?: number;
  recipients: (payload: P, ctx: EventContext) => Promise<string[]>;
  render: (payload: P) => Rendered;
  email: { subject: string; text: string };
}

const when = new Intl.DateTimeFormat("en-PH", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: CLINIC_TIME_ZONE });
const timeOnly = new Intl.DateTimeFormat("en-PH", { hour: "numeric", minute: "2-digit", timeZone: CLINIC_TIME_ZONE });
const dayOnly = new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const calendarLink = (appointmentId: string, startsAt: Date) => `/calendar?date=${new Intl.DateTimeFormat("en-CA", { timeZone: CLINIC_TIME_ZONE }).format(startsAt)}&appt=${appointmentId}`;

const withPermission = (permission: Permission) => async (_: unknown, ctx: EventContext) => (await ctx.staff()).filter((s) => s.permissions.includes(permission)).map((s) => s.id);
const only = (id: string | null | undefined) => (id ? [id] : []);
const genericEmail = (subject: string) => ({ subject, text: `${subject}. Sign in to iSmile to see the details.` });

interface InvoiceVoidRequested { invoiceId: string; number: string; requestId: string; requesterName: string }
interface InvoiceVoidDecided { invoiceId: string; number: string; requestId: string; requesterId: string; approved: boolean; deciderName: string }
interface LeadAssigned { leadId: string; leadName: string; assigneeId: string; hot: boolean; actorName: string }
interface LeadHot { leadId: string; sourceName: string | null }
interface WebRequest { leadId: string; existingLead: boolean }
interface LeadCall { leadId: string; leadName: string; assigneeId: string; dueAt: Date }
interface AppointmentEvent { appointmentId: string; dentistId: string | null; startsAt: Date; patientName: string; actorName: string }
interface AppointmentTransferred { appointmentId: string; previousDentistId: string; previousStartsAt: Date }
interface ConversationAssigned { conversationId: string; contactName: string; channel: string; assigneeId: string; actorName: string }
interface MessageReceived { conversationId: string; contactName: string; channel: string; assigneeId: string | null }
interface MiaHandover { conversationId: string; assigneeId: string | null }
interface InstallmentOverdue { installmentId: string; planId: string; patientName: string; dueOn: Date }
interface OwnAccount { userId: string }
interface SessionsRevoked { userId: string; byAdmin: boolean }
interface AccountLocked { userId: string; userName: string }

/** Every event and the facts its service must pass. */
export interface NotificationPayloads {
  "invoice.void_requested": InvoiceVoidRequested;
  "invoice.void_decided": InvoiceVoidDecided;
  "lead.assigned": LeadAssigned;
  "lead.hot_unassigned": LeadHot;
  "lead.web_request": WebRequest;
  "lead.call_due": LeadCall;
  "lead.call_overdue": LeadCall;
  "appointment.booked": AppointmentEvent;
  "appointment.rescheduled": AppointmentEvent;
  "appointment.transferred_away": AppointmentTransferred;
  "appointment.cancelled": AppointmentEvent;
  "appointment.arrived": AppointmentEvent;
  "conversation.assigned": ConversationAssigned;
  "message.received": MessageReceived;
  "mia.handover": MiaHandover;
  "installment.overdue": InstallmentOverdue;
  "security.password_changed": OwnAccount;
  "security.password_reset": OwnAccount;
  "security.sessions_revoked": SessionsRevoked;
  "security.access_changed": OwnAccount;
  "team.account_locked": AccountLocked;
}

export type NotificationType = keyof NotificationPayloads;
export type NotificationPayload<T extends NotificationType> = NotificationPayloads[T];

export const NOTIFICATION_EVENTS: { [K in NotificationType]: EventDefinition<NotificationPayloads[K]> } = {
  /** Staff without approval rights asked to cancel an invoice → everyone who can approve. */
  "invoice.void_requested": {
    category: "approvals",
    priority: () => "high",
    permission: "billing.approve",
    entity: "invoice",
    dedupeKey: (p) => `void-request:${p.requestId}`,
    recipients: withPermission("billing.approve"),
    render: (p) => ({ title: `Cancellation request · ${p.number}`, body: `${p.requesterName} asked to cancel this invoice.`, link: `/billing/invoices/${p.invoiceId}`, entityId: p.invoiceId }),
    email: genericEmail("An invoice cancellation request is waiting for you"),
  },

  /** The request was approved or declined → only the person who asked. */
  "invoice.void_decided": {
    category: "approvals",
    priority: () => "normal",
    permission: "billing.read",
    entity: "invoice",
    dedupeKey: (p) => `void-decided:${p.requestId}`,
    recipients: async (p) => only(p.requesterId),
    render: (p) => ({ title: `Cancellation ${p.approved ? "approved" : "declined"} · ${p.number}`, body: `${p.deciderName} ${p.approved ? "approved" : "declined"} your request.`, link: `/billing/invoices/${p.invoiceId}`, entityId: p.invoiceId }),
    email: genericEmail("Your invoice cancellation request has a decision"),
  },

  /** A lead now belongs to someone else than before → the new assignee. */
  "lead.assigned": {
    category: "leads",
    priority: (p) => (p.hot ? "high" : "normal"),
    permission: "leads.read",
    entity: "lead",
    recipients: async (p) => only(p.assigneeId),
    render: (p) => ({ title: `Lead assigned to you · ${p.leadName}`, body: `${p.actorName} assigned this ${p.hot ? "hot " : ""}lead to you.`, link: `/leads?lead=${p.leadId}`, entityId: p.leadId }),
    email: genericEmail("A lead was assigned to you"),
  },

  /** A hot lead came in with nobody assigned → everyone who can assign it. */
  "lead.hot_unassigned": {
    category: "leads",
    priority: () => "high",
    permission: "leads.update",
    entity: "lead",
    dedupeKey: (p) => `lead-hot:${p.leadId}`,
    recipients: withPermission("leads.update"),
    render: (p) => ({ title: `Hot lead waiting${p.sourceName ? ` · ${p.sourceName}` : ""}`, body: "A new hot lead has no one assigned yet. Call within the hour.", link: `/leads?lead=${p.leadId}`, entityId: p.leadId }),
    email: genericEmail("A hot lead is waiting to be assigned"),
  },

  /** Someone asked for an appointment on the clinic website → everyone who can follow up leads. */
  "lead.web_request": {
    category: "leads",
    priority: () => "high",
    permission: "leads.update",
    entity: "lead",
    recipients: withPermission("leads.update"),
    render: (p) => ({
      title: "Appointment request from the website",
      body: p.existingLead ? "Someone with an open lead asked for an appointment online. Call them to agree a time." : "A new visitor asked for an appointment online. Call them to agree a time.",
      link: `/leads?lead=${p.leadId}`,
      entityId: p.leadId,
    }),
    email: genericEmail("An appointment request came in from the website"),
  },

  /** Scheduler: the assignee's next call is coming up. Hidden once the lead moves on or changes hands. */
  "lead.call_due": {
    category: "leads",
    priority: () => "normal",
    permission: "leads.read",
    entity: "lead",
    assigneeBound: true,
    expiresInDays: 7,
    dedupeKey: (p) => `lead-call-due:${p.leadId}:${p.dueAt.toISOString()}`,
    recipients: async (p) => only(p.assigneeId),
    render: (p) => ({ title: `Call due at ${timeOnly.format(p.dueAt)} · ${p.leadName}`, body: "Your next call on this lead is due.", link: `/leads?lead=${p.leadId}`, entityId: p.leadId }),
    email: genericEmail("A lead call is due"),
  },

  /** Scheduler: one reminder per missed call time, never repeated. */
  "lead.call_overdue": {
    category: "leads",
    priority: () => "high",
    permission: "leads.read",
    entity: "lead",
    assigneeBound: true,
    expiresInDays: 14,
    dedupeKey: (p) => `lead-call-overdue:${p.leadId}:${p.dueAt.toISOString()}`,
    recipients: async (p) => only(p.assigneeId),
    render: (p) => ({ title: `Call overdue · ${p.leadName}`, body: `The call planned for ${when.format(p.dueAt)} hasn't been logged.`, link: `/leads?lead=${p.leadId}`, entityId: p.leadId }),
    email: genericEmail("A lead call is overdue"),
  },

  /** Someone else booked a visit into a dentist's schedule → that dentist. */
  "appointment.booked": {
    category: "schedule",
    priority: () => "normal",
    permission: "appointments.read",
    entity: "appointment",
    recipients: async (p) => only(p.dentistId),
    render: (p) => ({ title: `New booking · ${when.format(p.startsAt)}`, body: `${p.actorName} booked ${p.patientName} into your schedule.`, link: calendarLink(p.appointmentId, p.startsAt), entityId: p.appointmentId }),
    email: genericEmail("A new appointment was booked for you"),
  },

  "appointment.rescheduled": {
    category: "schedule",
    priority: () => "normal",
    permission: "appointments.read",
    entity: "appointment",
    recipients: async (p) => only(p.dentistId),
    render: (p) => ({ title: `Appointment moved · ${when.format(p.startsAt)}`, body: `${p.actorName} moved ${p.patientName}'s visit.`, link: calendarLink(p.appointmentId, p.startsAt), entityId: p.appointmentId }),
    email: genericEmail("One of your appointments was moved"),
  },

  /** The visit moved to another dentist → the previous dentist, without the patient (they may no longer see them). */
  "appointment.transferred_away": {
    category: "schedule",
    priority: () => "normal",
    permission: "appointments.read",
    entity: null,
    recipients: async (p) => only(p.previousDentistId),
    render: (p) => ({ title: "Appointment moved to another dentist", body: `The booking on ${when.format(p.previousStartsAt)} is no longer on your schedule.`, link: null, entityId: null }),
    email: genericEmail("An appointment was moved off your schedule"),
  },

  "appointment.cancelled": {
    category: "schedule",
    priority: () => "normal",
    permission: "appointments.read",
    entity: "appointment",
    recipients: async (p) => only(p.dentistId),
    render: (p) => ({ title: `Appointment cancelled · ${when.format(p.startsAt)}`, body: `${p.actorName} cancelled ${p.patientName}'s visit.`, link: calendarLink(p.appointmentId, p.startsAt), entityId: p.appointmentId }),
    email: genericEmail("One of your appointments was cancelled"),
  },

  /** The front desk checked a patient in → their dentist. */
  "appointment.arrived": {
    category: "schedule",
    priority: () => "high",
    permission: "appointments.read",
    entity: "appointment",
    dedupeKey: (p) => `arrived:${p.appointmentId}`,
    recipients: async (p) => only(p.dentistId),
    render: (p) => ({ title: `Patient arrived · ${p.patientName}`, body: `Checked in for ${timeOnly.format(p.startsAt)}.`, link: calendarLink(p.appointmentId, p.startsAt), entityId: p.appointmentId }),
    email: genericEmail("Your patient has arrived"),
  },

  "conversation.assigned": {
    category: "messages",
    priority: () => "normal",
    permission: "messaging.read",
    entity: "conversation",
    recipients: async (p) => only(p.assigneeId),
    render: (p) => ({ title: `Conversation assigned to you · ${p.contactName}`, body: `${p.actorName} handed you this ${p.channel} chat.`, link: `/messaging?c=${p.conversationId}`, entityId: p.conversationId }),
    email: genericEmail("A conversation was assigned to you"),
  },

  /** New inbound message → its assignee, or everyone who can answer when nobody has it. Never the text. */
  "message.received": {
    category: "messages",
    priority: () => "normal",
    permission: "messaging.read",
    entity: "conversation",
    collapse: true,
    recipients: async (p, ctx) => (p.assigneeId ? only(p.assigneeId) : withPermission("messaging.send")(p, ctx)),
    render: (p) => ({ title: `New ${p.channel} message · ${p.contactName}`, body: "Open the conversation to read and reply.", link: `/messaging?c=${p.conversationId}`, entityId: p.conversationId }),
    email: genericEmail("You have a new patient message"),
  },

  /** Mia flagged that a person should answer → the chat's assignee (the requester already sees it). */
  "mia.handover": {
    category: "messages",
    priority: () => "high",
    permission: "messaging.read",
    entity: "conversation",
    collapse: true,
    recipients: async (p) => only(p.assigneeId),
    render: (p) => ({ title: "Mia suggests a person takes over", body: "Open the conversation to reply yourself.", link: `/messaging?c=${p.conversationId}`, entityId: p.conversationId }),
    email: genericEmail("A conversation needs a person to reply"),
  },

  /** Scheduler: a plan instalment passed its due date unpaid → staff who record payments. Once per instalment. */
  "installment.overdue": {
    category: "billing",
    priority: () => "normal",
    permission: "billing.update",
    entity: "installment",
    expiresInDays: 30,
    dedupeKey: (p) => `installment-overdue:${p.installmentId}`,
    recipients: withPermission("billing.update"),
    render: (p) => ({ title: `Instalment overdue · ${p.patientName}`, body: `The payment due ${dayOnly.format(p.dueOn)} hasn't been recorded.`, link: `/billing?tab=plans&status=overdue&plan=${p.planId}`, entityId: p.installmentId }),
    email: genericEmail("A payment plan instalment is overdue"),
  },

  "security.password_changed": {
    category: "security",
    priority: () => "high",
    permission: null,
    entity: null,
    mandatory: true,
    recipients: async (p) => only(p.userId),
    render: () => ({ title: "Your password was changed", body: "If this wasn't you, tell the clinic owner straight away.", link: "/profile", entityId: null }),
    email: { subject: "Your iSmile password was changed", text: "The password for your iSmile account was just changed and every session was signed out. If this wasn't you, contact the clinic owner straight away." },
  },

  "security.password_reset": {
    category: "security",
    priority: () => "high",
    permission: null,
    entity: null,
    mandatory: true,
    recipients: async (p) => only(p.userId),
    render: () => ({ title: "Your password was reset", body: "A reset link was used to set a new password. If this wasn't you, tell the clinic owner.", link: "/profile", entityId: null }),
    email: { subject: "Your iSmile password was reset", text: "A password reset link was used to set a new password for your iSmile account. If this wasn't you, contact the clinic owner straight away." },
  },

  "security.sessions_revoked": {
    category: "security",
    priority: (p) => (p.byAdmin ? "high" : "normal"),
    permission: null,
    entity: null,
    mandatory: true,
    recipients: async (p) => only(p.userId),
    render: (p) => ({ title: "You were signed out everywhere", body: p.byAdmin ? "A manager ended all your sessions. Sign in again to continue." : "You ended all your sessions on every device.", link: null, entityId: null }),
    email: { subject: "Your iSmile sessions were signed out", text: "Every session of your iSmile account was signed out. If you didn't expect this, contact the clinic owner." },
  },

  "security.access_changed": {
    category: "security",
    priority: () => "normal",
    permission: null,
    entity: null,
    mandatory: true,
    recipients: async (p) => only(p.userId),
    render: () => ({ title: "Your access was updated", body: "A manager changed your role or what you can open. Some screens may look different.", link: null, entityId: null }),
    email: { subject: "Your iSmile access was updated", text: "A manager changed your role or access in iSmile. Sign in to see what changed." },
  },

  /** Repeated wrong passwords locked an account → people who can unlock it (never the locked person's inbox). */
  "team.account_locked": {
    category: "team",
    priority: () => "high",
    permission: "users.update",
    entity: "user",
    recipients: withPermission("users.update"),
    render: (p) => ({ title: `Account locked · ${p.userName}`, body: "Locked after repeated wrong passwords. Unlock it from Team & roles if it was them.", link: "/settings/team", entityId: p.userId }),
    email: genericEmail("A staff account was locked"),
  },
};

export const CATEGORY_INFO: Record<NotificationCategory, { label: string; description: string; mandatory: boolean }> = {
  approvals: { label: "Approvals", description: "Invoice cancellation requests and their decisions", mandatory: false },
  leads: { label: "Leads", description: "Leads assigned to you, hot leads and call reminders", mandatory: false },
  schedule: { label: "Schedule", description: "Bookings, changes, cancellations and arrivals for your patients", mandatory: false },
  messages: { label: "Messages", description: "New patient messages and chats handed to you", mandatory: false },
  billing: { label: "Billing", description: "Overdue payment plan instalments", mandatory: false },
  team: { label: "Team", description: "Locked staff accounts", mandatory: false },
  security: { label: "Security", description: "Password, sign-out and access changes on your account", mandatory: true },
};

/** Looks up a stored type; unknown types (e.g. from an older version) render nothing by email. */
export const eventFor = (type: string) => (type in NOTIFICATION_EVENTS ? NOTIFICATION_EVENTS[type as NotificationType] : null);
