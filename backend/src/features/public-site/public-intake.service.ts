import "server-only";
import { clinicToday } from "@backend/config/clinic";
import { SECURITY } from "@backend/config/security";
import { assessmentRepository } from "@backend/features/assessments/assessment.repository";
import { assessmentInputSchema, formForBirthDate, missingForCompletion, type AssessmentForm, type AssessmentValues } from "@backend/features/assessments/assessment.schema";
import { leadsRepository } from "@backend/features/leads/leads.repository";
import { NotificationOutbox } from "@backend/features/notifications/notifications.service";
import { Errors } from "@backend/lib/errors/app-error";
import { AUDIT_ACTIONS, audit } from "@backend/lib/logging/audit";
import { logSecurityEvent } from "@backend/lib/logging/logger";
import { prisma } from "@backend/lib/prisma";
import { rateLimitKey, rateLimiter } from "@backend/lib/security/rate-limit";
import { AGE_GROUP_LABELS, CONSULTATION_ONLY, PATIENT_TYPE_LABELS, CHILD_AGE_GROUP, bookingSchema, isNewPatient, parseLookup, returningPatientSchema, type BookingRequestInput } from "./public-intake.schema";
import { getPublicSiteData } from "./public-site.service";

const WEBSITE_SOURCE = "Website";
const TOO_MANY_FROM_CONNECTION = "Several requests were just sent from this internet connection. Please wait 30 seconds and try again.";
const TOO_MANY_FOR_NUMBER = "We have already received several requests for this phone number today, and our team will contact you.";
const TOO_MANY_LOOKUPS = "Too many attempts to find a patient record from this internet connection. Please wait 15 minutes, or call the clinic.";
const NOT_FOUND = "We couldn't find a patient with these details. Use the name and the email or phone number you gave the clinic, or call us.";

/** The clinic the public website belongs to, fixed by configuration and never taken from the request. */
function siteClinicId(): string {
  const clinicId = process.env.SITE_CLINIC_ID;
  if (!clinicId) throw new Error("SITE_CLINIC_ID is not set: add the clinic's id to the shared .env file.");
  return clinicId;
}

/**
 * New patients send the Initial Assessment with their booking: the child form for ages 0 to 18, the adult form otherwise,
 * with every required answer and consent to keep the health details.
 */
function websiteAssessment(input: BookingRequestInput, form: AssessmentForm): AssessmentValues {
  const values = assessmentInputSchema.parse(input.assessment ?? {});
  const missing = missingForCompletion(values, form);
  const ageForm = formForBirthDate(values.dob);
  if (ageForm && ageForm !== form) missing.dob = [form === "child" ? "This date of birth is 19 or older. Go back and choose 19 years old and above." : "This date of birth is 18 or younger. Go back and choose 0–18 years old."];
  if (!input.healthConsent) missing.healthConsent = ["Confirm that we may keep these health details for your care."];
  if (Object.keys(missing).length) throw Errors.validation(missing, "Some questions in the initial assessment still need an answer.");
  return values;
}

/** The returning patient's contact, found by name plus email or phone; a validation error when there is no match. Every lookup is rate limited. */
async function returningPatientContact(clinicId: string, input: { fullName: string; lookup?: string }, ipAddress: string | null) {
  await rateLimiter.enforce(rateLimitKey("patient-lookup-ip", ipAddress ?? "unknown"), SECURITY.rateLimits.patientLookupPerIp, TOO_MANY_LOOKUPS);
  const { fullName, lookup } = returningPatientSchema.parse({ fullName: input.fullName, lookup: input.lookup ?? "" });
  const contact = await leadsRepository.patientContactByLookup(clinicId, fullName, parseLookup(lookup));
  if (!contact) throw Errors.validation({ lookup: [NOT_FOUND] }, NOT_FOUND);
  return contact;
}

/** Public: confirms a returning patient is on record before they book; reveals nothing beyond found or not found. */
export async function verifyReturningPatient(input: { fullName: string; lookup: string }, ipAddress: string | null): Promise<void> {
  await returningPatientContact(siteClinicId(), input, ipAddress);
}

const longDate = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-PH", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/**
 * A visitor's appointment request from the website becomes a lead (source "Website") for staff to call back.
 * A number with an open lead gets the request added to that lead instead. Returning patients book against the record their lookup found.
 */
export async function requestAppointment(input: BookingRequestInput, ipAddress: string | null): Promise<void> {
  // A filled hidden field means an automated submission: accept it quietly and store nothing.
  if (input.website) {
    logSecurityEvent("website_honeypot", { form: "booking" });
    return;
  }

  await rateLimiter.enforce(rateLimitKey("booking-ip", ipAddress ?? "unknown"), SECURITY.rateLimits.bookingRequestPerIp, TOO_MANY_FROM_CONNECTION);
  const clinicId = siteClinicId();
  const site = await getPublicSiteData(clinicId);
  const closedDays = site.clinic.hours.some((h) => !h.closed) ? site.clinic.hours.filter((h) => h.closed).map((h) => h.day) : [];
  const data = bookingSchema({ today: clinicToday(), closedDays }).parse(input);
  const form: AssessmentForm = data.ageGroup === CHILD_AGE_GROUP ? "child" : "adult";
  const newPatient = isNewPatient(data.patientType);
  const assessment = newPatient ? websiteAssessment(input, form) : null;
  // Returning patients are checked again here, since the website's earlier lookup can't be trusted.
  const returning = newPatient ? null : await returningPatientContact(clinicId, input, ipAddress);
  const digits = data.phone.replace(/\D/g, "");
  await rateLimiter.enforce(rateLimitKey("booking-phone", returning?.id ?? digits), SECURITY.rateLimits.bookingRequestPerPhone, TOO_MANY_FOR_NUMBER);

  const service = site.services.find((s) => s.slug === data.service);
  const dentist = site.dentists.find((d) => d.slug === data.dentist);
  // The visit details go in the lead's activity; the lead's message holds only what the visitor wrote.
  const details = [
    `Patient: ${PATIENT_TYPE_LABELS[data.patientType]}${data.ageGroup ? ` · ${AGE_GROUP_LABELS[data.ageGroup]}` : ""}`,
    data.city ? `City: ${data.city}` : null,
    `Treatment: ${data.service === CONSULTATION_ONLY ? "General consultation" : (service?.name ?? "Not chosen")}`,
    `Preferred dentist: ${dentist?.name ?? "No preference"}`,
    `Preferred date: ${longDate(data.date)}`,
    `Preferred time: ${data.timeWindow}`,
    "Consent to be contacted: given on the website",
    assessment ? "Initial assessment: sent with this request" : null,
  ]
    .filter(Boolean)
    .join("\n");

  const outbox = new NotificationOutbox();
  await prisma.$transaction(async (tx) => {
    const existing = returning ?? (await leadsRepository.contactByPhone(clinicId, digits, tx));
    // A returning number keeps its contact; a newly given city replaces the old one, as when staff add a lead.
    if (existing && newPatient && data.city) await leadsRepository.setContactCity(existing.id, data.city, tx);
    const openLeadId = existing?.leads[0]?.id;
    if (openLeadId) {
      if (assessment) await assessmentRepository.saveForLead(clinicId, openLeadId, form, assessment, tx);
      await leadsRepository.addActivity({ leadId: openLeadId, actorId: null, activityType: "web_request", content: ["Appointment request from the website", details, data.concerns ? `Enquiry: ${data.concerns}` : null].filter(Boolean).join("\n") }, tx);
      await audit({ action: AUDIT_ACTIONS.LEAD_UPDATED, resourceType: "lead", resourceId: openLeadId, actorId: null, clinicId, metadata: { via: "website" } }, tx);
      await outbox.notify(tx, "lead.web_request", { leadId: openLeadId, existingLead: true }, { clinicId, actorId: null });
      return;
    }

    const contactId = existing?.id ?? (await leadsRepository.createContact(clinicId, { fullName: data.fullName, phone: data.phone, email: data.email || null, preferredChannel: null, city: data.city || null }, tx)).id;
    const source = await leadsRepository.ensureSource(clinicId, WEBSITE_SOURCE, tx);
    const lead = await leadsRepository.create(
      { clinicId, contactId, sourceId: source.id, interestedServiceIds: service ? [service.id] : [], message: data.concerns || null, hot: false, assignedToId: null, stage: "new", nextActionAt: null },
      tx,
    );
    if (assessment) await assessmentRepository.saveForLead(clinicId, lead.id, form, assessment, tx);
    const patientNote = existing?.patient ? ` · already patient ${existing.patient.patientNo}` : "";
    await leadsRepository.addActivity({ leadId: lead.id, actorId: null, activityType: "created", content: `Appointment request from the website${patientNote}\n${details}` }, tx);
    await audit({ action: AUDIT_ACTIONS.LEAD_CREATED, resourceType: "lead", resourceId: lead.id, actorId: null, clinicId, metadata: { via: "website" } }, tx);
    await outbox.notify(tx, "lead.web_request", { leadId: lead.id, existingLead: false }, { clinicId, actorId: null });
  });
  outbox.publish();
}
