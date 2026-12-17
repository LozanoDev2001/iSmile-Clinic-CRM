import { z } from "zod";
import { addDays } from "@backend/config/clinic";
import { CITY_OPTIONS } from "@backend/features/leads/lead.schema";

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export const TIME_WINDOWS = ["Morning (before 12 NN)", "Early afternoon (12 NN – 3 PM)", "Late afternoon (after 3 PM)", "Any time"] as const;
export const NO_PREFERENCE = "";
export const CONSULTATION_ONLY = "consultation";
export const PATIENT_TYPES = ["new_private", "new_hmo", "existing"] as const;
export type PatientType = (typeof PATIENT_TYPES)[number];
export const PATIENT_TYPE_LABELS: Record<PatientType, string> = { new_private: "New patient – Private (non-HMO)", new_hmo: "New patient – Intellicare (HMO)", existing: "Existing – Returning patient" };
/** How each type is offered to the patient on the website. */
export const PATIENT_TYPE_CHOICES: Record<PatientType, { title: string; description: string }> = {
  new_private: { title: "Private patient", description: "New patient, not using an HMO" },
  new_hmo: { title: "Intellicare patient", description: "New patient with Intellicare HMO" },
  existing: { title: "Existing patient", description: "You have visited us before" },
};
export const isNewPatient = (type: string) => type === "new_private" || type === "new_hmo";
export const AGE_GROUPS = ["0-18", "19+"] as const;
/** The age group that answers the child Initial Assessment. */
export const CHILD_AGE_GROUP = AGE_GROUPS[0];
export const AGE_GROUP_LABELS: Record<(typeof AGE_GROUPS)[number], string> = { "0-18": "0–18 years old", "19+": "19 years old and above" };

export const BOOKING_WINDOW_DAYS = 180;
const ADULT_AGE = 18;

const name = z.string().trim().min(2, "Please enter your full name.").max(100, "Please keep your name under 100 characters.");
const phone = z
  .string()
  .trim()
  .regex(/^\+?[\d\s()-]{7,20}$/, "Enter a phone number we can reach you on, e.g. 0917 123 4567.");
const optionalEmail = z.union([z.literal(""), z.email("Enter a valid email address, e.g. name@example.com.")]);
const consent = z.literal(true, { error: "Please confirm you agree so we can contact you." });
const patientType = z.enum(PATIENT_TYPES, "Choose the option that describes you.");

/** Weekday name of a calendar date (YYYY-MM-DD). */
export const weekdayOf = (date: string) => WEEKDAYS[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7];

/** Appointment request rules; `today` is the clinic's date and `closedDays` the days it does not open. */
export function bookingSchema({ today, closedDays }: { today: string; closedDays: string[] }) {
  return z.object({
    fullName: name,
    phone: z.union([z.literal(""), phone]),
    email: optionalEmail,
    city: z.union([z.literal(""), z.enum(CITY_OPTIONS, "Choose a city from the list.")]),
    patientType,
    ageGroup: z.union([z.literal(""), z.enum(AGE_GROUPS)]),
    service: z.string().min(1, "Choose a treatment, or select a general consultation."),
    dentist: z.string(),
    date: z.iso
      .date("Choose your preferred date.")
      .refine((d) => d >= today, "Choose today or a later date.")
      .refine((d) => d <= addDays(today, BOOKING_WINDOW_DAYS), "Choose a date within the next six months.")
      .refine((d) => !closedDays.includes(weekdayOf(d)), "The clinic is closed on that day. Please choose another date."),
    timeWindow: z.enum(TIME_WINDOWS, "Choose a preferred time."),
    concerns: z.string().trim().max(1000, "Please keep this under 1,000 characters."),
    consent,
  })
    .refine((v) => !isNewPatient(v.patientType) || v.ageGroup, {
      path: ["ageGroup"],
      message: "Choose the patient's age group.",
      // Check alongside the other fields instead of only once they all pass.
      when: () => true,
    })
    .refine((v) => !isNewPatient(v.patientType) || v.phone, { path: ["phone"], message: "Enter a phone number we can reach you on, e.g. 0917 123 4567.", when: () => true })
    .refine((v) => !isNewPatient(v.patientType) || v.email, { path: ["email"], message: "Enter your email address.", when: () => true })
    // Returning patients are reached on the details already in their record.
    .transform((v) => (isNewPatient(v.patientType) ? v : { ...v, ageGroup: "" as const, phone: "", email: "", city: "" as const }));
}

/** A returning patient finds their record with their name and the email or phone number they gave the clinic. */
export const returningPatientSchema = z.object({
  fullName: name,
  lookup: z
    .string()
    .trim()
    .min(1, "Enter the email address or phone number you gave us.")
    .max(254)
    .refine((v) => (v.includes("@") ? z.email().safeParse(v).success : phone.safeParse(v).success), "Enter a valid email address or phone number."),
});

/** The lookup as an email (lower case) or the phone number's digits. */
export function parseLookup(lookup: string): { email: string } | { digits: string } {
  const value = lookup.trim();
  return value.includes("@") ? { email: value.toLowerCase() } : { digits: value.replace(/\D/g, "") };
}

/** Age in whole years on a calendar date (both YYYY-MM-DD). */
export function ageOn(dob: string, today: string) {
  const [y, m, d] = dob.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
}

export const isMinor = (dob: string, today: string) => /^\d{4}-\d{2}-\d{2}$/.test(dob) && ageOn(dob, today) < ADULT_AGE;

/** The assessment's "About you" step; a parent or guardian is required for patients under 18. */
export function intakeSchema(today: string) {
  return z
    .object({
      fullName: name,
      dob: z.iso
        .date("Enter your date of birth.")
        .refine((d) => d >= "1900-01-01" && d <= today, "Enter a date of birth in the past."),
      phone,
      email: optionalEmail,
      patientType,
      guardianName: z.string().trim().max(120),
      guardianRelationship: z.string().trim().max(60),
      guardianPhone: z.union([z.literal(""), phone]),
    })
    .superRefine((v, ctx) => {
      if (!isMinor(v.dob, today)) return;
      if (v.guardianName.length < 2) ctx.addIssue({ code: "custom", path: ["guardianName"], message: "Enter the parent or guardian's name." });
      if (!v.guardianRelationship) ctx.addIssue({ code: "custom", path: ["guardianRelationship"], message: "Enter their relationship to the patient." });
      if (!v.guardianPhone) ctx.addIssue({ code: "custom", path: ["guardianPhone"], message: "Enter a phone number for the parent or guardian." });
    });
}

/** The booking form as typed; the server validates it with bookingSchema. `website` is a hidden field that people leave empty. */
export interface BookingRequestInput {
  fullName: string;
  phone: string;
  email: string;
  city: string;
  patientType: string;
  ageGroup: string;
  service: string;
  dentist: string;
  date: string;
  timeWindow: string;
  concerns: string;
  consent: boolean;
  /** New patients only: the Initial Assessment answers and consent to keep them. */
  assessment?: Record<string, unknown>;
  healthConsent?: boolean;
  /** Returning patients only: the email or phone number that found their record. */
  lookup?: string;
  website?: string;
}

export const contactSchema = z.object({
  fullName: name,
  email: z.email("Enter a valid email address, e.g. name@example.com."),
  phone: z.union([z.literal(""), phone]),
  service: z.string().trim().max(100),
  message: z.string().trim().min(10, "Please tell us a little more (at least 10 characters).").max(2000, "Please keep your message under 2,000 characters."),
  consent,
});

export type FieldErrors = Partial<Record<string, string>>;

/** First error per field from a failed parse. */
export function fieldErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0]);
    errors[key] ??= issue.message;
  }
  return errors;
}
