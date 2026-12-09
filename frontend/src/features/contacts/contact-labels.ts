import type { ContactType } from "@backend/features/contacts/contacts.types";

export const CONTACT_TYPE_LABELS: Record<ContactType, string> = { patient: "Patient", lead: "Lead", guardian: "Guardian", partner: "Partner", other: "Other" };
