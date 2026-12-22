import "server-only";
import { BILLING_ENABLED } from "@backend/config/features";
import {
  CLINIC_TIME_ZONE,
  addDays,
  ageFrom,
  clinicInstant,
  clinicToday,
  daysToBirthday,
} from "@backend/config/clinic";
import { leadsRepository } from "@backend/features/leads/leads.repository";
import { NotificationOutbox } from "@backend/features/notifications/notifications.service";
import { patientIdSchema } from "@backend/features/patients/patient.schema";
import { settingsRepository } from "@backend/features/settings/settings.repository";
import { clinicProfileFrom } from "@backend/features/settings/settings.types";
import { staffWithPermission } from "@backend/features/users/staff.service";
import {
  assertPermission,
  recordScope,
  type AuthUser,
} from "@backend/lib/authorization";
import { Errors } from "@backend/lib/errors/app-error";
import { isUniqueViolation } from "@backend/lib/errors/prisma-error-handler";
import { AUDIT_ACTIONS, audit } from "@backend/lib/logging/audit";
import { logger } from "@backend/lib/logging/logger";
import { prisma, type TransactionClient } from "@backend/lib/prisma";
import { deliver, type DeliveryResult } from "./messaging.delivery";
import {
  messagingRepository,
  toSummary,
  type ConversationDetailRow,
} from "./messaging.repository";
import {
  BROADCAST_AUDIENCES,
  assignSchema,
  broadcastSchema,
  conversationIdSchema,
  birthdayAutoSchema,
  greetingSchema,
  inboxQuerySchema,
  incomingMessageSchema,
  messageIdSchema,
  replySchema,
  startViberSchema,
  savedRepliesSchema,
  statusSchema,
} from "./messaging.schema";
import {
  DEFAULT_GREETING,
  DEFAULT_SAVED_REPLIES,
  fillTemplate,
  type TemplateValues,
} from "./messaging.templates";
import type {
  AudiencePreview,
  BroadcastAudience,
  BroadcastInput,
  BroadcastSummary,
  Celebrant,
  ConversationDetail,
  ConversationStatus,
  ConversationSummary,
  GreetingSent,
  IncomingMessageInput,
  SavedReply,
  VisitRef,
} from "./messaging.types";

const KID_MAX_AGE = 12;
const SENIOR_AGE = 60;
const RECALL_MONTHS = 6;
const GREETING_WINDOW_DAYS = 7;
/** Automatic birthday greetings go out from this time on the birthday (clinic time), 9:00 AM. */
const GREETING_SEND_FROM_MINUTES = 9 * 60;
/** Lead platforms named after the chat apps a new conversation arrives on. */
const CHANNEL_SOURCE: Record<string, string> = {
  messenger: "Messenger",
  instagram: "Instagram",
  whatsapp: "WhatsApp",
  viber: "Viber",
};

const dateTime = new Intl.DateTimeFormat("en-PH", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: CLINIC_TIME_ZONE,
});

/** How a conversation is addressed on its platform: the email for email, otherwise the phone digits. */
export function externalRefFor(
  channel: string,
  phone: string | null,
  email: string | null,
): string | null {
  if (channel === "email") return email?.toLowerCase() ?? null;
  const digits = phone?.replace(/\D/g, "") ?? "";
  return digits.length >= 7 ? digits : null;
}

interface MessagingSettings {
  savedReplies?: SavedReply[];
  birthdayGreeting?: string;
  /** Send birthday greetings automatically; on unless the clinic switches it off. */
  birthdayAuto?: boolean;
}

async function clinicSettings(
  clinicId: string,
  tx: TransactionClient = prisma,
) {
  const clinic = await settingsRepository.findClinicSettings(clinicId, tx);
  if (!clinic) throw Errors.notFound("clinic");
  const settings = (clinic.settings ?? {}) as Record<string, unknown>;
  return {
    clinic,
    settings,
    messaging: (settings.messaging ?? {}) as MessagingSettings,
    profile: clinicProfileFrom(clinic.name, clinic.settings),
  };
}

async function saveMessagingSettings(
  clinicId: string,
  patch: MessagingSettings,
  tx: TransactionClient,
) {
  const { settings, messaging } = await clinicSettings(clinicId, tx);
  await settingsRepository.updateClinicSettings(
    clinicId,
    { ...settings, messaging: { ...messaging, ...patch } } as object,
    tx,
  );
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/** Finds the contact's conversation on a platform, or starts one. */
async function conversationFor(
  clinicId: string,
  contact: { id: string; phone: string | null; email: string | null },
  channel: string,
  tx: TransactionClient,
) {
  const ref = externalRefFor(channel, contact.phone, contact.email);
  const existing = ref
    ? await messagingRepository.findByRef(clinicId, channel, ref, tx)
    : null;
  return (
    existing ??
    (await messagingRepository.createConversation(
      { clinicId, contactId: contact.id, channel, externalRef: ref },
      tx,
    ))
  );
}

/** Saves an outgoing message; without a result from a real send it is simulated, or left not sent for staff to send by hand. */
async function sendOut(
  conversationId: string,
  body: string,
  senderUserId: string | null,
  kind: string,
  tx: TransactionClient,
  broadcastId: string | null = null,
  sent: DeliveryResult | null = null,
) {
  const delivery = sent ?? (await deliver());
  const message = await messagingRepository.addMessage(
    {
      conversationId,
      direction: "out",
      body,
      senderUserId,
      kind,
      deliveryStatus: delivery.status,
      providerMessageId: delivery.providerMessageId,
      broadcastId,
    },
    tx,
  );
  await messagingRepository.updateConversation(
    conversationId,
    { lastMessageAt: message.sentAt },
    tx,
  );
  return message;
}

export async function listConversations(
  user: AuthUser,
  rawQuery: unknown,
): Promise<ConversationSummary[]> {
  assertPermission(user, "messaging.read");
  return messagingRepository.listConversations(
    recordScope(user),
    inboxQuerySchema.parse(rawQuery),
    user.id,
  );
}

type VisitRow = Awaited<ReturnType<typeof messagingRepository.nextAppointment>>;
const toVisit = (v: VisitRow): VisitRef | null =>
  v
    ? {
        startsAt: v.startsAt,
        dentist: v.dentist?.fullName ?? null,
        service: v.service?.name ?? null,
      }
    : null;

async function fillValues(
  clinicId: string,
  row: ConversationDetailRow,
  next: VisitRow,
): Promise<TemplateValues> {
  const { profile } = await clinicSettings(clinicId);
  return {
    first_name: firstName(row.contact.fullName),
    clinic_name: profile.name,
    clinic_phone: profile.phone || null,
    clinic_address: profile.address || null,
    next_appointment: next
      ? `${dateTime.format(next.startsAt)}${next.dentist ? ` with ${next.dentist.fullName}` : ""}`
      : null,
  };
}

export async function getConversation(
  user: AuthUser,
  rawId: unknown,
): Promise<ConversationDetail> {
  assertPermission(user, "messaging.read");
  const row = await messagingRepository.findConversation(
    recordScope(user),
    conversationIdSchema.parse(rawId),
  );
  if (!row) throw Errors.notFound("conversation");
  const patientId = row.contact.patient?.id;
  const now = new Date();
  const [next, last] = patientId
    ? await Promise.all([
        messagingRepository.nextAppointment(patientId, now),
        messagingRepository.lastVisit(patientId, now),
      ])
    : [null, null];
  const lead = row.contact.leads[0];
  return {
    ...toSummary(row),
    messages: row.messages
      .map((m) => ({
        id: m.id,
        direction: m.direction === "in" ? ("in" as const) : ("out" as const),
        body: m.body,
        sentAt: m.sentAt,
        kind: m.kind,
        deliveryStatus: m.deliveryStatus,
        senderName: m.senderUser?.fullName ?? null,
      }))
      .reverse(),
    contactPhone: row.contact.phone,
    contactEmail: row.contact.email,
    patient: row.contact.patient,
    openLead: lead
      ? {
          id: lead.id,
          stage: lead.stage,
          interest: lead.interestedService
            ? {
                name: lead.interestedService.name,
                price: BILLING_ENABLED ? lead.interestedService.price.toNumber() : 0,
              }
            : null,
        }
      : null,
    visits: { last: toVisit(last), next: toVisit(next) },
    fill: await fillValues(user.clinicId, row, next),
  };
}

export async function getMessagingStaff(user: AuthUser) {
  assertPermission(user, "messaging.read");
  return staffWithPermission(user.clinicId, "messaging.send");
}

/** Records a message that arrived from someone; a new person becomes a contact and a lead. Shared by "Log a message", the simulator and (later) platform webhooks. */
export async function receiveMessage(
  user: AuthUser,
  input: IncomingMessageInput,
  actor: "staff" | "simulator" = "staff",
): Promise<{ conversationId: string; newLead: boolean }> {
  assertPermission(user, "messaging.send");
  const data = incomingMessageSchema.parse(input);
  const outbox = new NotificationOutbox();
  const received = await prisma.$transaction(async (tx) => {
    const digits = data.phone?.replace(/\D/g, "") ?? "";
    const known =
      digits.length >= 7
        ? await leadsRepository.contactByPhone(user.clinicId, digits, tx)
        : data.email
          ? await messagingRepository.contactByEmail(
              user.clinicId,
              data.email,
              tx,
            )
          : null;
    let contactId = known?.id;
    let newLead = false;
    if (!contactId) {
      contactId = (
        await leadsRepository.createContact(
          user.clinicId,
          {
            fullName: data.name,
            phone: data.phone,
            email: data.email,
            preferredChannel: data.channel,
          },
          tx,
        )
      ).id;
      const source = CHANNEL_SOURCE[data.channel]
        ? await messagingRepository.sourceByName(
            user.clinicId,
            CHANNEL_SOURCE[data.channel],
            tx,
          )
        : null;
      const lead = await leadsRepository.create(
        {
          clinicId: user.clinicId,
          contactId,
          sourceId: source?.id ?? null,
          interestedServiceIds: [],
          message: data.body,
          hot: false,
          assignedToId: null,
          stage: "new",
          nextActionAt: null,
        },
        tx,
      );
      await leadsRepository.addActivity(
        {
          leadId: lead.id,
          actorId: user.id,
          activityType: "created",
          content: `New conversation on ${CHANNEL_SOURCE[data.channel] ?? data.channel}`,
        },
        tx,
      );
      newLead = true;
    }
    const conversation = await conversationFor(
      user.clinicId,
      { id: contactId, phone: data.phone, email: data.email },
      data.channel,
      tx,
    );
    const message = await messagingRepository.addMessage(
      {
        conversationId: conversation.id,
        direction: "in",
        body: data.body,
        senderUserId: null,
        kind: "chat",
        deliveryStatus: null,
      },
      tx,
    );
    await messagingRepository.updateConversation(
      conversation.id,
      { lastMessageAt: message.sentAt, status: "open" },
      tx,
    );
    await audit(
      {
        action: AUDIT_ACTIONS.MESSAGE_RECEIVED,
        resourceType: "conversation",
        resourceId: conversation.id,
        actorId: user.id,
        clinicId: user.clinicId,
        metadata: { channel: data.channel, via: actor, newLead },
      },
      tx,
    );
    const thread = await messagingRepository.findConversation({ clinicId: user.clinicId }, conversation.id, tx);
    if (thread) {
      await outbox.notify(
        tx,
        "message.received",
        { conversationId: thread.id, contactName: thread.contact.fullName, channel: CHANNEL_SOURCE[thread.channel] ?? thread.channel, assigneeId: thread.assignedTo?.id ?? null },
        { clinicId: user.clinicId, actorId: user.id },
      );
    }
    return { conversationId: conversation.id, newLead };
  });
  outbox.publish();
  return received;
}

async function conversationInScope(
  user: AuthUser,
  rawId: unknown,
  tx: TransactionClient,
) {
  const row = await messagingRepository.findConversation(
    recordScope(user),
    conversationIdSchema.parse(rawId),
    tx,
  );
  if (!row) throw Errors.notFound("conversation");
  return row;
}

export async function reply(
  user: AuthUser,
  rawId: unknown,
  input: unknown,
): Promise<void> {
  assertPermission(user, "messaging.send");
  const { body } = replySchema.parse(input);
  // Sent before the transaction, so a slow platform never holds database locks.
  const target = await conversationInScope(user, rawId, prisma);
  const delivery = await deliver({ channel: target.channel, to: target.externalRef, body });
  await prisma.$transaction(async (tx) => {
    const conversation = await conversationInScope(user, rawId, tx);
    await sendOut(conversation.id, body, user.id, "chat", tx, null, delivery);
    // Whoever answers an unassigned chat takes it.
    if (!conversation.assignedTo)
      await messagingRepository.updateConversation(
        conversation.id,
        { assignedToId: user.id },
        tx,
      );
  });
}

/** Staff write to a patient first on Viber: the message is sent, then the chat opens in the inbox like any other. */
export async function startViberConversation(user: AuthUser, input: unknown): Promise<{ conversationId: string; status: DeliveryResult["status"] }> {
  assertPermission(user, "messaging.send");
  const { patientId, body } = startViberSchema.parse(input);
  const patient = await messagingRepository.patientContact(recordScope(user), patientId);
  if (!patient) throw Errors.notFound("patient");
  const to = externalRefFor("viber", patient.contact.phone, null);
  if (!to) throw Errors.validation({ patientId: ["This patient has no mobile number on file. Add one to their profile first."] });

  // Sent before the transaction, so a slow platform never holds database locks.
  const delivery = await deliver({ channel: "viber", to, body });
  const conversationId = await prisma.$transaction(async (tx) => {
    const conversation = await conversationFor(user.clinicId, { id: patient.contact.id, phone: patient.contact.phone, email: null }, "viber", tx);
    await sendOut(conversation.id, body, user.id, "chat", tx, null, delivery);
    // Whoever starts the chat looks after it, unless someone already does.
    const current = await messagingRepository.findConversation({ clinicId: user.clinicId }, conversation.id, tx);
    await messagingRepository.updateConversation(conversation.id, { status: "open", ...(current?.assignedTo ? {} : { assignedToId: user.id }) }, tx);
    return conversation.id;
  });
  return { conversationId, status: delivery.status };
}

export async function markMessageSent(
  user: AuthUser,
  rawId: unknown,
): Promise<void> {
  assertPermission(user, "messaging.send");
  await prisma.$transaction(async (tx) => {
    const message = await messagingRepository.findOutgoingMessage(
      recordScope(user),
      messageIdSchema.parse(rawId),
      tx,
    );
    if (!message) throw Errors.notFound("message");
    if (message.deliveryStatus !== "not_sent")
      throw Errors.conflict("This message is already marked as sent.");
    await messagingRepository.setDelivery(message.id, "sent_manually", tx);
  });
}

export async function assignConversation(
  user: AuthUser,
  rawId: unknown,
  input: unknown,
): Promise<void> {
  assertPermission(user, "messaging.send");
  const { assigneeId } = assignSchema.parse(input);
  const outbox = new NotificationOutbox();
  await prisma.$transaction(async (tx) => {
    const conversation = await conversationInScope(user, rawId, tx);
    if (
      assigneeId &&
      !(await staffWithPermission(user.clinicId, "messaging.send", tx)).some(
        (s) => s.id === assigneeId,
      )
    ) {
      throw Errors.validation({
        assigneeId: ["Choose someone from the team list"],
      });
    }
    await messagingRepository.updateConversation(
      conversation.id,
      { assignedToId: assigneeId },
      tx,
    );
    if (assigneeId && assigneeId !== conversation.assignedTo?.id) {
      await outbox.notify(
        tx,
        "conversation.assigned",
        { conversationId: conversation.id, contactName: conversation.contact.fullName, channel: CHANNEL_SOURCE[conversation.channel] ?? conversation.channel, assigneeId, actorName: user.name },
        { clinicId: user.clinicId, actorId: user.id },
      );
    }
  });
  outbox.publish();
}

export async function setConversationStatus(
  user: AuthUser,
  rawId: unknown,
  input: unknown,
): Promise<ConversationStatus> {
  assertPermission(user, "messaging.send");
  const { status } = statusSchema.parse(input);
  await prisma.$transaction(async (tx) => {
    const conversation = await conversationInScope(user, rawId, tx);
    await messagingRepository.updateConversation(
      conversation.id,
      { status },
      tx,
    );
  });
  return status;
}

export async function getSavedReplies(user: AuthUser): Promise<SavedReply[]> {
  assertPermission(user, "messaging.read");
  // Built-in replies that quote a price are left out while billing is off.
  return (
    (await clinicSettings(user.clinicId)).messaging.savedReplies ??
    DEFAULT_SAVED_REPLIES.filter((r) => BILLING_ENABLED || !r.body.includes("₱"))
  );
}

export async function saveSavedReplies(
  user: AuthUser,
  input: unknown,
): Promise<SavedReply[]> {
  assertPermission(user, "messaging.send");
  const savedReplies = savedRepliesSchema.parse(input);
  await prisma.$transaction((tx) =>
    saveMessagingSettings(user.clinicId, { savedReplies }, tx),
  );
  return savedReplies;
}

export async function getGreeting(user: AuthUser): Promise<string> {
  assertPermission(user, "messaging.read");
  return (
    (await clinicSettings(user.clinicId)).messaging.birthdayGreeting ??
    DEFAULT_GREETING
  );
}

export async function saveGreeting(
  user: AuthUser,
  input: unknown,
): Promise<string> {
  assertPermission(user, "messaging.send");
  const { body } = greetingSchema.parse(input);
  await prisma.$transaction((tx) =>
    saveMessagingSettings(user.clinicId, { birthdayGreeting: body }, tx),
  );
  return body;
}

const startOfYear = () => clinicInstant(`${clinicToday().slice(0, 4)}-01-01`);
const dobString = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

/** Birthday greetings go by Viber to patients who prefer it and by SMS to everyone else with a mobile number. */
export function greetingChannel(contact: { preferredChannel: string | null; phone: string | null }): "viber" | "sms" | null {
  if (!externalRefFor("sms", contact.phone, null)) return null;
  return contact.preferredChannel === "viber" ? "viber" : "sms";
}

/** Greetings sent since a week before today: enough to tell who was greeted for a birthday up to a week away. */
const recentGreetings = (clinicId: string, today: string) =>
  messagingRepository.greetingsSince(clinicId, clinicInstant(addDays(today, -GREETING_WINDOW_DAYS)));

/** Whether a greeting went out in the week before this birthday, including any sent before once-only keys existed. */
const greetedFor = (greetings: { sentAt: Date; conversation: { contactId: string } }[], contactId: string, birthday: string) =>
  greetings.some((g) => g.conversation.contactId === contactId && g.sentAt >= clinicInstant(addDays(birthday, -GREETING_WINDOW_DAYS)));

/** One greeting per patient per birthday: the key names the year of the birthday, not of the send. */
const greetingKey = (patientId: string, birthday: string) => `birthday:${patientId}:${birthday.slice(0, 4)}`;

interface GreetingTarget {
  patientId: string;
  contact: { id: string; fullName: string; phone: string | null; preferredChannel: string | null };
}

/** Sends one birthday greeting (senderUserId null = automatic); the once-only job is claimed first, so null means already claimed. */
async function greet(clinicId: string, target: GreetingTarget, birthday: string, senderUserId: string | null): Promise<{ conversationId: string } | null> {
  const channel = greetingChannel(target.contact);
  if (!channel) return null;
  let job: { id: string };
  try {
    job = await messagingRepository.claimJob(target.patientId, greetingKey(target.patientId, birthday));
  } catch (error) {
    if (isUniqueViolation(error)) return null;
    throw error;
  }
  const { messaging, profile } = await clinicSettings(clinicId);
  const body = fillTemplate(messaging.birthdayGreeting ?? DEFAULT_GREETING, {
    first_name: firstName(target.contact.fullName),
    clinic_name: profile.name,
    clinic_phone: profile.phone,
    clinic_address: profile.address,
  });
  // Sent before the transaction, so a slow platform never holds database locks.
  const delivery = await deliver({ channel, to: externalRefFor(channel, target.contact.phone, null), body });
  return prisma.$transaction(async (tx) => {
    const conversation = await conversationFor(clinicId, { id: target.contact.id, phone: target.contact.phone, email: null }, channel, tx);
    await sendOut(conversation.id, body, senderUserId, "birthday", tx, null, delivery);
    await messagingRepository.finishJob(job.id, delivery.status === "failed" ? "failed" : "done", tx);
    return { conversationId: conversation.id };
  });
}

/** Patients with a birthday from today through the next week, and whether they were greeted for it. */
export async function getCelebrants(user: AuthUser): Promise<Celebrant[]> {
  assertPermission(user, "messaging.read");
  const today = clinicToday();
  const month = Number(today.slice(5, 7));
  const [patients, greetings] = await Promise.all([
    messagingRepository.patientsBornIn(recordScope(user), [
      month,
      (month % 12) + 1,
    ]),
    recentGreetings(user.clinicId, today),
  ]);
  const upcoming = patients.flatMap((p) => {
    const dob = dobString(p.dob);
    const daysAway = daysToBirthday(dob, today);
    if (!dob || daysAway === null || daysAway >= GREETING_WINDOW_DAYS) return [];
    const birthday = addDays(today, daysAway);
    return [{ p, dob, daysAway, birthday, key: greetingKey(p.id, birthday) }];
  });
  const claimed = await messagingRepository.claimedKeys(upcoming.map((u) => u.key));
  return upcoming
    .map(({ p, dob, daysAway, birthday, key }) => ({
      patientId: p.id,
      contactId: p.contact.id,
      name: p.contact.fullName,
      patientNo: p.patientNo,
      dob,
      turning: (ageFrom(dob, today) ?? 0) + (daysAway === 0 ? 0 : 1),
      daysAway,
      channel: greetingChannel(p.contact),
      greeted: claimed.has(key) || greetedFor(greetings, p.contact.id, birthday),
    }))
    .sort((a, b) => a.daysAway - b.daysAway);
}

export async function getGreetingsSent(
  user: AuthUser,
): Promise<GreetingSent[]> {
  assertPermission(user, "messaging.read");
  const rows = await messagingRepository.greetingsSince(
    user.clinicId,
    startOfYear(),
  );
  return rows.map((r) => ({
    messageId: r.id,
    name: r.conversation.contact.fullName,
    channel: r.conversation.channel,
    sentAt: r.sentAt,
    deliveryStatus: r.deliveryStatus,
  }));
}

/** Staff greet a patient on their birthday; it then won't go out again automatically. */
export async function sendGreeting(
  user: AuthUser,
  rawPatientId: unknown,
): Promise<{ conversationId: string }> {
  assertPermission(user, "messaging.send");
  const patientId = patientIdSchema.parse(rawPatientId);
  const celebrant = (await getCelebrants(user)).find(
    (c) => c.patientId === patientId,
  );
  if (!celebrant) throw Errors.notFound("birthday");
  if (celebrant.daysAway !== 0)
    throw Errors.validation({ patientId: ["Greetings can be sent on the patient's birthday."] }, "Greetings can be sent on the patient's birthday.");
  if (celebrant.greeted)
    throw Errors.conflict(`${celebrant.name} was already greeted this year.`);
  if (!celebrant.channel)
    throw Errors.validation(
      { channel: ["Add the patient's mobile number first."] },
      "Add the patient's mobile number first.",
    );
  const patient = await messagingRepository.patientContact(recordScope(user), patientId);
  if (!patient) throw Errors.notFound("patient");
  const sent = await greet(user.clinicId, { patientId, contact: patient.contact }, addDays(clinicToday(), celebrant.daysAway), user.id);
  if (!sent) throw Errors.conflict(`${celebrant.name} was already greeted this year.`);
  return sent;
}

export async function isBirthdayAutoOn(user: AuthUser): Promise<boolean> {
  assertPermission(user, "messaging.read");
  return (await clinicSettings(user.clinicId)).messaging.birthdayAuto !== false;
}

export async function setBirthdayAuto(user: AuthUser, input: unknown): Promise<boolean> {
  assertPermission(user, "messaging.send");
  const enabled = birthdayAutoSchema.parse(input);
  await prisma.$transaction((tx) => saveMessagingSettings(user.clinicId, { birthdayAuto: enabled }, tx));
  return enabled;
}

/** Automatic greetings from 9:00 AM clinic time for today's birthdays; runs every minute, once-only keys make repeats harmless. */
export async function runBirthdayGreetings(now = new Date()): Promise<number> {
  const today = clinicToday(now);
  if (now < clinicInstant(today, GREETING_SEND_FROM_MINUTES)) return 0;
  const [year, month, day] = today.split("-").map(Number);
  const leapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const withLeapDay = month === 2 && day === 28 && !leapYear;
  let sent = 0;
  for (const clinic of await messagingRepository.clinics()) {
    const messaging = ((clinic.settings ?? {}) as { messaging?: MessagingSettings }).messaging ?? {};
    if (messaging.birthdayAuto === false) continue;
    const patients = await messagingRepository.patientsBornOn(clinic.id, month, day, withLeapDay);
    if (!patients.length) continue;
    const [claimed, greetings] = await Promise.all([messagingRepository.claimedKeys(patients.map((p) => greetingKey(p.id, today))), recentGreetings(clinic.id, today)]);
    for (const p of patients) {
      if (claimed.has(greetingKey(p.id, today)) || greetedFor(greetings, p.contact.id, today)) continue;
      try {
        if (await greet(clinic.id, { patientId: p.id, contact: p.contact }, today, null)) sent++;
      } catch (error) {
        // One patient's failure must not stop the rest; their key is claimed, so it is not retried every minute.
        logger.error("messaging.birthday_greeting_failed", { patientId: p.id, error });
      }
    }
  }
  return sent;
}

type Candidate = Awaited<
  ReturnType<typeof messagingRepository.audienceCandidates>
>[number];

function inAudience(
  audience: BroadcastAudience,
  p: Candidate,
  today: string,
): boolean {
  const dob = dobString(p.dob);
  const age = ageFrom(dob, today);
  switch (audience) {
    case "kids":
      return age !== null && age <= KID_MAX_AGE;
    case "seniors":
      return (BILLING_ENABLED && !!p.scPwdId) || (age !== null && age >= SENIOR_AGE);
    case "birthdays_month":
      return !!dob && dob.slice(5, 7) === today.slice(5, 7);
    case "recall": {
      const last = p.encounters[0]?.occurredAt;
      const cutoff = new Date(`${today}T00:00:00Z`);
      cutoff.setUTCMonth(cutoff.getUTCMonth() - RECALL_MONTHS);
      return !!last && last < cutoff;
    }
    default:
      return true;
  }
}

/** The app to reach a patient on for broadcasts: only those who agreed to clinic news and can be reached there. */
function broadcastChannel(p: Candidate): string | null {
  const channel = p.contact.preferredChannel;
  return p.contact.marketingOptIn &&
    channel &&
    externalRefFor(channel, p.contact.phone, p.contact.email)
    ? channel
    : null;
}

export async function previewAudiences(
  user: AuthUser,
): Promise<AudiencePreview[]> {
  assertPermission(user, "messaging.read");
  const today = clinicToday();
  const candidates = await messagingRepository.audienceCandidates(
    recordScope(user),
  );
  return BROADCAST_AUDIENCES.map((audience) => {
    const members = candidates.filter((p) => inAudience(audience, p, today));
    return {
      audience,
      patients: members.length,
      reachable: members.filter((p) => broadcastChannel(p) !== null).length,
    };
  });
}

export async function listBroadcasts(
  user: AuthUser,
): Promise<BroadcastSummary[]> {
  assertPermission(user, "messaging.read");
  const rows = await messagingRepository.broadcasts(user.clinicId);
  return rows.map((b) => ({
    id: b.id,
    title: b.title,
    audience: b.audience as BroadcastAudience,
    recipientCount: b.recipientCount,
    createdAt: b.createdAt,
    createdBy: b.createdBy?.fullName ?? null,
  }));
}

export async function sendBroadcast(
  user: AuthUser,
  input: BroadcastInput,
): Promise<{ id: string; recipients: number }> {
  assertPermission(user, "messaging.send");
  const data = broadcastSchema.parse(input);
  const today = clinicToday();
  const recipients = (
    await messagingRepository.audienceCandidates(recordScope(user))
  ).flatMap((p) => {
    const channel = inAudience(data.audience, p, today)
      ? broadcastChannel(p)
      : null;
    return channel ? [{ contact: p.contact, channel }] : [];
  });
  if (!recipients.length)
    throw Errors.conflict(
      "No one in this group has agreed to receive clinic news on an app yet.",
    );
  return prisma.$transaction(
    async (tx) => {
      const { profile } = await clinicSettings(user.clinicId, tx);
      const broadcast = await messagingRepository.createBroadcast(
        {
          clinicId: user.clinicId,
          title: data.title,
          body: data.body,
          audience: data.audience,
          createdById: user.id,
        },
        tx,
      );
      for (const { contact, channel } of recipients) {
        const conversation = await conversationFor(
          user.clinicId,
          contact,
          channel,
          tx,
        );
        const body = fillTemplate(data.body, {
          first_name: firstName(contact.fullName),
          clinic_name: profile.name,
          clinic_phone: profile.phone,
          clinic_address: profile.address,
        });
        await sendOut(
          conversation.id,
          body,
          user.id,
          "broadcast",
          tx,
          broadcast.id,
        );
      }
      await messagingRepository.setBroadcastCount(
        broadcast.id,
        recipients.length,
        tx,
      );
      await audit(
        {
          action: AUDIT_ACTIONS.BROADCAST_SENT,
          resourceType: "broadcast",
          resourceId: broadcast.id,
          actorId: user.id,
          clinicId: user.clinicId,
          metadata: { audience: data.audience, recipients: recipients.length },
        },
        tx,
      );
      return { id: broadcast.id, recipients: recipients.length };
    },
    { timeout: 60_000 },
  );
}
