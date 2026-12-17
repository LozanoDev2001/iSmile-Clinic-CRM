import { ASSESSMENT_REQUIRED, type AssessmentForm, type AssessmentValues } from "@backend/features/assessments/assessment.schema";
import type { AssessmentState } from "@backend/features/assessments/assessment.types";

export type AnswerKey = keyof AssessmentValues;

interface Option {
  id: string;
  label: string;
}

/** One question as both the read-only view and the edit form render it. */
export type Question =
  | { kind: "yesno"; key: AnswerKey; label: string; detail?: { key: AnswerKey; label: string }; choice?: { key: AnswerKey; label: string; options: readonly Option[] } }
  | { kind: "date"; key: AnswerKey; label: string; /** No "Unknown" or "Never" choice, as for a date of birth. */ exact?: boolean }
  | { kind: "select"; key: AnswerKey; label: string; options: readonly Option[] }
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

const SEX_OPTIONS: readonly Option[] = [
  { id: "female", label: "Female" },
  { id: "male", label: "Male" },
];

const CIVIL_STATUS_OPTIONS: readonly Option[] = [
  { id: "single", label: "Single" },
  { id: "married", label: "Married" },
  { id: "widowed", label: "Widowed" },
  { id: "separated", label: "Separated" },
];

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

/** The adult form, for patients 19 and above. */
const ADULT_SECTIONS: Section[] = [
  {
    id: "personal",
    title: "Personal information",
    groups: [
      {
        questions: [
          { kind: "date", key: "dob", label: "Date of birth", exact: true },
          { kind: "select", key: "sex", label: "Sex", options: SEX_OPTIONS },
          { kind: "select", key: "civilStatus", label: "Marital status", options: CIVIL_STATUS_OPTIONS },
          { kind: "text", key: "heightCm", label: "Height", placeholder: "cm" },
          { kind: "text", key: "weightKg", label: "Weight", placeholder: "kg" },
          { kind: "text", key: "occupation", label: "Occupation" },
          { kind: "textarea", key: "address", label: "Address" },
        ],
      },
    ],
  },
  {
    id: "emergency",
    title: "Person to notify in case of emergency",
    groups: [
      {
        questions: [
          { kind: "text", key: "emergencyName", label: "Name of spouse, family member or significant other" },
          { kind: "phone", key: "emergencyLandline", label: "Landline number", notApplicableKey: "landlineNotApplicable" },
          { kind: "phone", key: "emergencyMobile", label: "Mobile number" },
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
        questions: [
          { kind: "textarea", key: "reasonForVisit", label: "Reason for visit" },
          { kind: "date", key: "lastDentalVisit", label: "Date of last visit with the dentist" },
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
          { kind: "date", key: "lastXray", label: "Date of last dental X-ray" },
          { kind: "text", key: "brushing", label: "How often and how long do you brush?", placeholder: "e.g. Twice a day, 2 minutes" },
          yesno("flossTongue", "Do you floss or brush your tongue?"),
          yesno("fluoride", "Do you use fluoride toothpaste or fluoride rinse?"),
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
          yesno("jawClicking", "Any jaw clicking, popping or pain in your facial muscles or around your ear?"),
          yesno("headaches", "Do you have frequent headaches, neck pain or shoulder pain?"),
          yesno("lostTeeth", "Have you lost any teeth or had any teeth removed?", "Which teeth, and why", "lostTeethDetails"),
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
          yesno("orthodontic", "Have you had any orthodontic work?", "What and when", "orthodonticDetails"),
          yesno("unpleasantExperience", "Have you had any unpleasant dental experiences?", "What happened", "unpleasantDetails"),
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

const option = (id: string, label: string): Option => ({ id, label });

/** The child form, for patients 0 to 18; a parent or guardian usually answers it. */
const CHILD_SECTIONS: Section[] = [
  {
    id: "personal",
    title: "Personal information",
    groups: [
      {
        questions: [
          { kind: "date", key: "dob", label: "Date of birth", exact: true },
          { kind: "select", key: "sex", label: "Sex", options: SEX_OPTIONS },
          { kind: "text", key: "heightCm", label: "Height", placeholder: "cm" },
          { kind: "text", key: "weightKg", label: "Weight", placeholder: "kg" },
          { kind: "textarea", key: "address", label: "Address" },
          { kind: "text", key: "gradeLevel", label: "Grade level" },
          { kind: "text", key: "school", label: "School" },
          { kind: "text", key: "parentName", label: "Parent's or guardian's name" },
          { kind: "text", key: "parentProfession", label: "Parent's profession" },
          { kind: "text", key: "financiallyResponsible", label: "Who is financially responsible for this account?" },
        ],
      },
    ],
  },
  {
    id: "emergency",
    title: "Person to notify in case of emergency",
    groups: [
      {
        questions: [
          { kind: "text", key: "emergencyName", label: "Name (relationship)", placeholder: "e.g. Maria Santos (mother)" },
          { kind: "phone", key: "emergencyLandline", label: "Landline number", notApplicableKey: "landlineNotApplicable" },
          { kind: "phone", key: "emergencyMobile", label: "Mobile number" },
        ],
      },
    ],
  },
  {
    id: "history",
    title: "Medical and dental history",
    groups: [
      {
        questions: [
          { kind: "text", key: "physician", label: "Name of physician and telephone number" },
          yesno("takingMedication", "Is your child taking any medications?", "Medicines and dosage, if known", "medicationDetails"),
          yesno("hasAllergies", "Does your child have allergies?", "Allergens and known reactions", "allergyDetails"),
          yesno("earlyIllness", "Has your child ever had surgery, been hospitalised or had a serious illness during the first years of life?", "Details", "earlyIllnessDetails"),
          {
            kind: "multi",
            key: "childConditions",
            label: "Does your child have any of the following?",
            options: [
              option("heart", "Heart problems"),
              option("hiv", "AIDS or has tested HIV+"),
              option("hepatitis", "Hepatitis"),
              option("fainting", "Fainting spells"),
              option("dizziness", "Dizziness"),
              option("seizures", "Seizures"),
              option("behavior_learning", "Behaviour or learning problem"),
              option("other", "Other"),
              option("none", "None"),
            ],
            other: { key: "childConditionsOther", label: "Please specify" },
          },
          yesno("headaches", "Does your child experience frequent headaches?"),
          yesno("immunized", "Is the child's immunisation up to date?"),
          {
            kind: "multi",
            key: "childHistory",
            label: "Has your child had a history of the following? Select all that apply.",
            options: [
              option("diabetes", "Diabetes"),
              option("rheumatic_fever", "Rheumatic fever"),
              option("epilepsy", "Epilepsy"),
              option("asthma", "Asthma"),
              option("kidney_infection", "Kidney infection"),
              option("cerebral_palsy", "Cerebral palsy"),
              option("liver", "Liver problems"),
              option("congenital", "Congenital birth defects"),
              option("intellectual_disability", "Intellectual disability"),
              option("eyesight", "Eyesight problems"),
              option("cancer", "Cancer"),
              option("infections", "Infections"),
              option("speech", "Speech impairments"),
              option("hearing", "Hearing loss"),
              option("other", "Other"),
              option("none", "None"),
            ],
            other: { key: "childHistoryOther", label: "Please specify" },
          },
          yesno("pregnancyProblems", "Any problem during or after pregnancy?", "Details", "pregnancyDetails"),
          yesno("unpleasantExperience", "Any unpleasant medical or dental experience?", "What happened", "unpleasantDetails"),
          yesno("learningProblems", "Any problems in learning, cooperating or understanding?", "Details", "learningDetails"),
          { kind: "textarea", key: "reasonForVisit", label: "Reason for visit" },
          yesno("firstDentalVisit", "Is this the child's first visit to a dentist?"),
          yesno("oralTrauma", "Has the child had any oral or facial trauma, such as falls, blows or chipped teeth?", "What happened", "traumaDetails"),
          yesno("toothache", "Has the child ever had a toothache?"),
          yesno("breastFed", "Was the child breastfed?"),
          yesno("bottleAtSleep", "Does the child go to sleep with a bottle or pacifier in the mouth?"),
          yesno("sweets", "Does your child have snacks, sweets, juice or soda?"),
          {
            kind: "multi",
            key: "brushingTimes",
            label: "When does your child brush their teeth?",
            options: [option("rising", "Upon rising"), option("after_eating", "After eating"), option("bedtime", "Before bedtime"), option("other", "Other")],
            other: { key: "brushingOther", label: "When else?" },
          },
          {
            kind: "multi",
            key: "fluorideSources",
            label: "Does your child take any fluoride supplement?",
            options: [option("bottled_water", "Bottled water"), option("vitamins", "Fluoride vitamins"), option("rinse_gel", "Fluoride rinse or gel"), option("toothpaste", "Toothpaste"), option("none", "None")],
          },
          yesno("flossTongue", "Does your child floss or brush their tongue?"),
          {
            kind: "multi",
            key: "childHabits",
            label: "Does your child do any of the following? Select all that apply.",
            options: [
              option("snore", "Snore"),
              option("grind", "Grind teeth"),
              option("restless_sleep", "Restless sleep"),
              option("breath_hold", "Hold their breath while asleep"),
              option("nightmares", "Get nightmares"),
              option("lip_biting", "Lip biting"),
              option("thumb_sucking", "Thumb sucking"),
              option("mouth_breathing", "Mouth breathing"),
              option("nail_biting", "Nail biting"),
              option("none", "None"),
            ],
          },
          yesno("cavities", "Have cavities been noted in the past?"),
          yesno("localAnesthesia", "Has your child received a local anaesthetic?"),
          { kind: "text", key: "teethConcern", label: "Does your child think there's anything wrong with their teeth?" },
        ],
      },
    ],
  },
  ADULT_SECTIONS[ADULT_SECTIONS.length - 1],
];

/** The questions for a form; the adult form until a form is known. */
export const sectionsFor = (form: AssessmentForm | null): Section[] => (form === "child" ? CHILD_SECTIONS : ADULT_SECTIONS);

// A key is required in every form that asks it, so one set serves both.
const REQUIRED = new Set<string>([...ASSESSMENT_REQUIRED.adult, ...ASSESSMENT_REQUIRED.child]);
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

/** All answer keys a question writes, follow-ups included. */
export function questionKeys(q: Question): string[] {
  const keys: (string | undefined)[] = [q.key];
  if (q.kind === "yesno") keys.push(q.detail?.key, q.choice?.key);
  if (q.kind === "multi") keys.push(q.other?.key);
  if (q.kind === "phone") keys.push(q.notApplicableKey);
  return keys.filter((k): k is string => !!k);
}

const longDay = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-PH", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** A question's answer as plain text for a summary; null when unanswered. */
export function answerText(q: Question, values: Record<string, unknown>): string | null {
  const v = values[q.key];
  switch (q.kind) {
    case "yesno": {
      const b = asBool(v);
      if (b === null) return null;
      if (!b) return "No";
      const choice = q.choice ? asText(values[q.choice.key]) : "";
      const detail = q.detail ? asText(values[q.detail.key]) : "";
      return ["Yes", q.choice && choice ? optionLabel(q.choice.options, choice) : "", detail].filter(Boolean).join(" · ");
    }
    case "select":
      return asText(v) ? optionLabel(q.options, asText(v)) : null;
    case "date": {
      const d = asText(v);
      return d ? (DATE_WORDS[d] ?? longDay(d)) : null;
    }
    case "multi": {
      const list = asList(v);
      if (!list?.length) return null;
      const other = q.other ? asText(values[q.other.key]) : "";
      return list.map((id) => (id === "other" && other ? `Other: ${other}` : optionLabel(q.options, id))).join(", ");
    }
    case "phone":
      if (q.notApplicableKey && values[q.notApplicableKey] === true) return "No landline";
      return asText(v) || null;
    default:
      return asText(v) || null;
  }
}
