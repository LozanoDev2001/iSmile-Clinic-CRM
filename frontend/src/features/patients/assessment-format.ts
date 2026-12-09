import { ASSESSMENT_REQUIRED, type AssessmentValues } from "@backend/features/assessments/assessment.schema";
import type { AssessmentState } from "@backend/features/assessments/assessment.types";

export type AnswerKey = keyof AssessmentValues;

interface Option {
  id: string;
  label: string;
}

/** One question as both the read-only view and the edit form render it. */
export type Question =
  | { kind: "yesno"; key: AnswerKey; label: string; detail?: { key: AnswerKey; label: string }; choice?: { key: AnswerKey; label: string; options: readonly Option[] } }
  | { kind: "date"; key: AnswerKey; label: string }
  | { kind: "text" | "textarea"; key: AnswerKey; label: string; placeholder?: string }
  | { kind: "multi"; key: AnswerKey; label: string; options: readonly Option[]; other?: { key: AnswerKey; label: string } }
  | { kind: "phone"; key: AnswerKey; label: string; notApplicableKey?: AnswerKey };

export interface Group {
  title?: string;
  note?: string;
  questions: Question[];
}

export interface Section {
  id: string;
  title: string;
  groups: Group[];
}

const yesno = (key: AnswerKey, label: string, detailLabel?: string, detailKey?: AnswerKey): Question => ({
  kind: "yesno",
  key,
  label,
  detail: detailLabel && detailKey ? { key: detailKey, label: detailLabel } : undefined,
});

const CONDITIONS: readonly Option[] = [
  { id: "arthritis", label: "Arthritis or rheumatism" },
  { id: "blood_disorder", label: "Blood disorders (anaemia or leukaemia)" },
  { id: "liver", label: "Liver problems" },
  { id: "fainting", label: "Fainting or dizzy spells" },
  { id: "artificial_joints", label: "Artificial joints or prosthetics" },
  { id: "stomach", label: "Stomach problems" },
  { id: "asthma", label: "Asthma" },
  { id: "diabetes", label: "Diabetes" },
  { id: "epilepsy", label: "Epilepsy or seizure disorder" },
  { id: "other", label: "Other" },
  { id: "none", label: "None" },
];

export const SECTIONS: Section[] = [
  {
    id: "emergency",
    title: "Person to notify in case of emergency",
    groups: [
      {
        questions: [
          { kind: "text", key: "emergencyName", label: "Name of spouse, family member or significant other" },
          { kind: "text", key: "emergencyRelationship", label: "Relationship", placeholder: "e.g. Spouse" },
          { kind: "phone", key: "emergencyMobile", label: "Mobile number" },
          { kind: "phone", key: "emergencyLandline", label: "Landline number", notApplicableKey: "landlineNotApplicable" },
        ],
      },
    ],
  },
  {
    id: "medical",
    title: "Medical history",
    groups: [
      {
        title: "General medical history",
        questions: [
          yesno("healthChanged", "Any changes in your health within the past year?", "What changed?", "healthChangedDetails"),
          { kind: "date", key: "lastPhysicalExam", label: "When was your last physical examination?" },
          yesno("physicianCare", "Are you under a physician's care?", "Physician and reason for care", "physicianDetails"),
          yesno("takingMedication", "Are you taking any medication?", "Medicines and dosage, if known", "medicationDetails"),
          yesno("hasAllergies", "Do you have allergies?", "Allergens and known reactions", "allergyDetails"),
          yesno("diagnosedDisease", "Have you been treated for or told you have a disease?", "Which condition?", "diseaseDetails"),
          yesno("pacemaker", "Do you have a pacemaker or heart valve implant?", "Details", "pacemakerDetails"),
          yesno("rheumaticFever", "Have you had rheumatic fever or been diagnosed with a heart murmur?"),
          yesno("cardiovascular", "Do you have cardiovascular disease?"),
          yesno("seriousIllness", "Have you had any serious illness, major surgery or hospitalisation?", "Details", "seriousIllnessDetails"),
        ],
      },
      {
        title: "Existing medical conditions",
        questions: [{ kind: "multi", key: "conditions", label: "Do you have any of the following? Select all that apply.", options: CONDITIONS, other: { key: "conditionsOther", label: "Please specify your medical condition" } }],
      },
      {
        title: "Bleeding, infections and lifestyle",
        note: "Infectious disease answers are visible to clinical staff only.",
        questions: [
          yesno("excessiveBleeding", "Do you experience excessive bleeding after being cut or injured?", "Details", "bleedingDetails"),
          {
            kind: "multi",
            key: "infectious",
            label: "Do you have any of the following?",
            options: [
              { id: "std", label: "STD / STI" },
              { id: "hiv", label: "HIV / AIDS" },
              { id: "hepatitis", label: "Hepatitis" },
              { id: "tb", label: "Tuberculosis (TB)" },
              { id: "none", label: "None" },
            ],
          },
          yesno("cancer", "Do you have or have you previously had cancer?", "Details", "cancerDetails"),
          {
            kind: "yesno",
            key: "smokeOrDrink",
            label: "Do you smoke or drink alcohol?",
            choice: {
              key: "smokeDrinkKind",
              label: "Which?",
              options: [
                { id: "smoking", label: "Smoking" },
                { id: "alcohol", label: "Alcohol" },
                { id: "both", label: "Both" },
              ],
            },
            detail: { key: "smokeDrinkDetails", label: "How much or how often" },
          },
        ],
      },
    ],
  },
  {
    id: "dental",
    title: "Dental history",
    groups: [
      {
        title: "General dental history",
        questions: [
          { kind: "textarea", key: "reasonForVisit", label: "Reason for visit" },
          { kind: "date", key: "lastDentalVisit", label: "Date of last visit with the dentist" },
          { kind: "date", key: "lastXray", label: "Date of last dental X-ray" },
        ],
      },
      {
        title: "Previous treatment and symptoms",
        questions: [
          {
            kind: "multi",
            key: "previousTreatments",
            label: "What was your previous treatment?",
            options: [
              { id: "root_canal", label: "Root canal" },
              { id: "xray", label: "X-ray" },
              { id: "extraction", label: "Extraction" },
              { id: "prophylaxis", label: "Oral prophylaxis" },
              { id: "restoration", label: "Restoration" },
              { id: "other", label: "Other" },
              { id: "none", label: "None" },
            ],
            other: { key: "treatmentsOther", label: "Other treatment" },
          },
          {
            kind: "multi",
            key: "symptoms",
            label: "Do you have or have you previously experienced any of the following?",
            options: [
              { id: "bleeding_gums", label: "Bleeding gums" },
              { id: "bad_breath", label: "Bad breath" },
              { id: "unpleasant_taste", label: "Unpleasant taste" },
              { id: "burning_tongue", label: "Burning tongue or lips" },
              { id: "blisters", label: "Blisters or swelling" },
              { id: "sensitivity", label: "Sensitivity to hot or cold" },
              { id: "gum_surgery", label: "Gum surgery" },
              { id: "food_impaction", label: "Food impaction" },
              { id: "shifting_teeth", label: "Shifting of teeth" },
              { id: "none", label: "None" },
            ],
          },
        ],
      },
      {
        title: "Additional dental questions",
        questions: [
          yesno("jawClicking", "Any jaw clicking, popping or pain in your facial muscles or around your ear?"),
          yesno("headaches", "Do you have frequent headaches, neck pain or shoulder pain?"),
          yesno("lostTeeth", "Have you lost any teeth or had any teeth removed?", "Which teeth, and why", "lostTeethDetails"),
          yesno("orthodontic", "Have you had any orthodontic work?", "What and when", "orthodonticDetails"),
          yesno("unpleasantExperience", "Have you had any unpleasant dental experiences?", "What happened", "unpleasantDetails"),
        ],
      },
    ],
  },
  {
    id: "hygiene",
    title: "Oral hygiene and habits",
    groups: [
      {
        questions: [
          { kind: "text", key: "brushing", label: "How often and how long do you brush?", placeholder: "e.g. Twice a day, 2 minutes" },
          yesno("flossTongue", "Do you floss or brush your tongue?"),
          yesno("fluoride", "Do you use fluoride toothpaste or fluoride rinse?"),
          {
            kind: "multi",
            key: "habits",
            label: "Do you have any of the following oral habits?",
            options: [
              { id: "cheek_lip_biting", label: "Cheek or lip biting" },
              { id: "snoring", label: "Snoring" },
              { id: "mouth_breathing", label: "Mouth breathing" },
              { id: "grinding", label: "Grinding" },
              { id: "other", label: "Other" },
              { id: "none", label: "None" },
            ],
            other: { key: "habitsOther", label: "Other habit" },
          },
        ],
      },
    ],
  },
  {
    id: "comments",
    title: "Additional comments",
    groups: [{ note: "Patient-provided information not covered above. Dentist notes belong on the dental chart.", questions: [{ kind: "textarea", key: "comments", label: "Comments" }] }],
  },
];

const REQUIRED = new Set<string>(ASSESSMENT_REQUIRED);
export const isRequired = (key: AnswerKey) => REQUIRED.has(key);

/** Long answers take the full row. */
export const isWide = (q: Question) => q.kind === "multi" || q.kind === "textarea";

export const STATUS_META: Record<AssessmentState, { label: string; className: string }> = {
  not_started: { label: "Not started", className: "bg-[#EEF1F5] text-[#46566B]" },
  in_progress: { label: "In progress", className: "bg-[#FDE3BD] text-[#5A3500]" },
  completed: { label: "Completed", className: "bg-[#D7F2E5] text-[#0B3D26]" },
};

export const DATE_WORDS: Record<string, string> = { unknown: "Unknown", never: "Never" };

export const optionLabel = (options: readonly Option[], id: string) => options.find((o) => o.id === id)?.label ?? id;

export const asBool = (v: unknown): boolean | null => (typeof v === "boolean" ? v : null);
export const asText = (v: unknown): string => (typeof v === "string" ? v : "");
export const asList = (v: unknown): string[] | null => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : null);

/** Unanswered means null, an empty string or an empty list; false is an answer. */
export const isAnswered = (v: unknown) => v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && v.length === 0);

const notApplicable = (q: Question, values: Record<string, unknown>) => q.kind === "phone" && !!q.notApplicableKey && values[q.notApplicableKey] === true;

/** A required question still without an answer; a ticked "No landline" counts as answered. */
export const isMissing = (q: Question, values: Record<string, unknown>) => isRequired(q.key) && !notApplicable(q, values) && !isAnswered(values[q.key]);

/** Required questions answered vs asked in a section, so optional ones don't read as gaps. */
export function sectionProgress(section: Section, values: Record<string, unknown>) {
  const required = section.groups.flatMap((g) => g.questions).filter((q) => isRequired(q.key));
  return { answered: required.filter((q) => !isMissing(q, values)).length, total: required.length };
}

/** "Asthma, Diabetes, Other: gout" for the profile's clinical card; null when the answer is None. */
export function conditionsSummary(ids: string[], other: string | null): string | null {
  if (ids.includes("none")) return null;
  return ids.map((id) => (id === "other" && other ? `Other: ${other}` : optionLabel(CONDITIONS, id))).join(", ");
}
