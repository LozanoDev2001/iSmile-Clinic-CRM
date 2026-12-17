import { z } from "zod";
import { ageFrom } from "@backend/config/clinic";
import { CIVIL_STATUSES, SEXES } from "@backend/features/patients/patient.schema";

export const CONDITION_OPTIONS = ["arthritis", "blood_disorder", "liver", "fainting", "artificial_joints", "stomach", "asthma", "diabetes", "epilepsy", "other", "none"] as const;
export const INFECTIOUS_OPTIONS = ["std", "hiv", "hepatitis", "tb", "none"] as const;
export const TREATMENT_OPTIONS = ["root_canal", "xray", "extraction", "prophylaxis", "restoration", "other", "none"] as const;
export const SYMPTOM_OPTIONS = ["bleeding_gums", "bad_breath", "unpleasant_taste", "burning_tongue", "blisters", "sensitivity", "gum_surgery", "food_impaction", "shifting_teeth", "none"] as const;
export const HABIT_OPTIONS = ["cheek_lip_biting", "snoring", "mouth_breathing", "grinding", "other", "none"] as const;
export const SMOKE_DRINK_OPTIONS = ["smoking", "alcohol", "both"] as const;
export const DATE_NOT_KNOWN = ["unknown", "never"] as const;

export const CHILD_CONDITION_OPTIONS = ["heart", "hiv", "hepatitis", "fainting", "dizziness", "seizures", "behavior_learning", "other", "none"] as const;
export const CHILD_HISTORY_OPTIONS = [
  "diabetes",
  "rheumatic_fever",
  "epilepsy",
  "asthma",
  "kidney_infection",
  "cerebral_palsy",
  "liver",
  "congenital",
  "intellectual_disability",
  "eyesight",
  "cancer",
  "infections",
  "speech",
  "hearing",
  "other",
  "none",
] as const;
export const BRUSHING_TIME_OPTIONS = ["rising", "after_eating", "bedtime", "other"] as const;
export const FLUORIDE_OPTIONS = ["bottled_water", "vitamins", "rinse_gel", "toothpaste", "none"] as const;
export const CHILD_HABIT_OPTIONS = ["snore", "grind", "restless_sleep", "breath_hold", "nightmares", "lip_biting", "thumb_sucking", "mouth_breathing", "nail_biting", "none"] as const;

/** Patients up to this age answer the child form; older patients answer the adult form. */
export const CHILD_MAX_AGE = 18;
export const ASSESSMENT_FORMS = ["adult", "child"] as const;
export type AssessmentForm = (typeof ASSESSMENT_FORMS)[number];
export const asAssessmentForm = (value: unknown): AssessmentForm | null => ASSESSMENT_FORMS.find((f) => f === value) ?? null;

/** The form a patient of this birth date answers; null when the date of birth is unknown. */
export function formForBirthDate(dob: string | null): AssessmentForm | null {
  const age = ageFrom(dob);
  if (age === null) return null;
  return age <= CHILD_MAX_AGE ? "child" : "adult";
}

export const ASSESSMENT_STATUSES = ["in_progress", "completed"] as const;
export type AssessmentStatus = (typeof ASSESSMENT_STATUSES)[number];
export const SAVE_MODES = ["draft", "complete"] as const;
export type SaveMode = (typeof SAVE_MODES)[number];

const REQUIRED = "Required to complete the assessment.";

const yesNo = z.boolean().nullable().default(null);
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .default(null)
    .transform((v) => v || null);

/** A date, or an explicit "unknown" / "never" so nobody has to invent one. */
const dateAnswer = z
  .union([z.iso.date("Enter a valid date"), z.enum(DATE_NOT_KNOWN), z.literal(""), z.null()])
  .default(null)
  .transform((v) => v || null)
  .refine((v) => v === null || !/^\d/.test(v) || (v >= "1900-01-01" && new Date(`${v}T00:00:00Z`) <= new Date()), "The date can't be in the future");

/** Multi-select answers; null means unanswered, and "none" can't be combined with anything else. */
const multi = <T extends readonly [string, ...string[]]>(options: T) =>
  z
    .array(z.enum(options))
    .max(options.length)
    .nullable()
    .default(null)
    .refine((v) => !v || !v.includes("none") || v.length === 1, "“None” can't be combined with other answers.")
    .transform((v) => (v ? [...new Set(v)] : v));

const choice = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .union([z.enum(values), z.literal(""), z.null()])
    .default(null)
    .transform((v) => v || null);

const dateOfBirth = z
  .union([z.iso.date("Enter a valid date"), z.literal(""), z.null()])
  .default(null)
  .transform((v) => v || null)
  .refine((v) => v === null || (v >= "1900-01-01" && new Date(`${v}T00:00:00Z`) <= new Date()), "Date of birth can't be in the future");

/** International number stored as +<country code><number>, e.g. +639171234567. */
const phone = z
  .string()
  .trim()
  .nullable()
  .default(null)
  .transform((v) => (v ? v.replace(/[\s()-]/g, "") : null))
  .refine((v) => v === null || /^\+[1-9]\d{6,14}$/.test(v), "Enter a valid phone number with its country code.");

/** Every assessment field, flat. Personal, allergy, medication and emergency fields are stored on the patient's existing records. */
const assessmentShape = z
  .object({
    dob: dateOfBirth,
    sex: choice(SEXES),
    civilStatus: choice(CIVIL_STATUSES),
    heightCm: text(10),
    weightKg: text(10),
    occupation: text(120),
    address: text(255),

    emergencyName: text(120),
    emergencyMobile: phone,
    emergencyLandline: phone,
    landlineNotApplicable: z.boolean().default(false),

    healthChanged: yesNo,
    healthChangedDetails: text(1000),
    lastPhysicalExam: dateAnswer,
    physicianCare: yesNo,
    physicianDetails: text(1000),
    takingMedication: yesNo,
    medicationDetails: text(2000),
    hasAllergies: yesNo,
    allergyDetails: text(2000),
    diagnosedDisease: yesNo,
    diseaseDetails: text(1000),
    pacemaker: yesNo,
    pacemakerDetails: text(1000),
    rheumaticFever: yesNo,
    cardiovascular: yesNo,
    seriousIllness: yesNo,
    seriousIllnessDetails: text(1000),
    conditions: multi(CONDITION_OPTIONS),
    conditionsOther: text(300),
    excessiveBleeding: yesNo,
    bleedingDetails: text(1000),
    infectious: multi(INFECTIOUS_OPTIONS),
    cancer: yesNo,
    cancerDetails: text(1000),
    smokeOrDrink: yesNo,
    smokeDrinkKind: z.enum(SMOKE_DRINK_OPTIONS).nullable().default(null),
    smokeDrinkDetails: text(500),

    reasonForVisit: text(2000),
    lastDentalVisit: dateAnswer,
    lastXray: dateAnswer,
    previousTreatments: multi(TREATMENT_OPTIONS),
    treatmentsOther: text(300),
    symptoms: multi(SYMPTOM_OPTIONS),
    jawClicking: yesNo,
    headaches: yesNo,
    lostTeeth: yesNo,
    lostTeethDetails: text(500),
    orthodontic: yesNo,
    orthodonticDetails: text(500),
    unpleasantExperience: yesNo,
    unpleasantDetails: text(1000),

    brushing: text(200),
    flossTongue: yesNo,
    fluoride: yesNo,
    habits: multi(HABIT_OPTIONS),
    habitsOther: text(300),

    comments: text(4000),

    // Child form only.
    gradeLevel: text(60),
    school: text(120),
    parentName: text(120),
    parentProfession: text(120),
    financiallyResponsible: text(120),
    physician: text(200),
    earlyIllness: yesNo,
    earlyIllnessDetails: text(1000),
    childConditions: multi(CHILD_CONDITION_OPTIONS),
    childConditionsOther: text(300),
    immunized: yesNo,
    childHistory: multi(CHILD_HISTORY_OPTIONS),
    childHistoryOther: text(300),
    pregnancyProblems: yesNo,
    pregnancyDetails: text(1000),
    learningProblems: yesNo,
    learningDetails: text(1000),
    firstDentalVisit: yesNo,
    oralTrauma: yesNo,
    traumaDetails: text(1000),
    toothache: yesNo,
    breastFed: yesNo,
    bottleAtSleep: yesNo,
    sweets: yesNo,
    brushingTimes: multi(BRUSHING_TIME_OPTIONS),
    brushingOther: text(200),
    fluorideSources: multi(FLUORIDE_OPTIONS),
    childHabits: multi(CHILD_HABIT_OPTIONS),
    cavities: yesNo,
    localAnesthesia: yesNo,
    teethConcern: text(500),
  });

export const assessmentInputSchema = assessmentShape
  .refine((v) => v.emergencyName || (!v.emergencyMobile && !v.emergencyLandline), {
    message: "Enter the emergency contact's name",
    path: ["emergencyName"],
  })
  .transform(clearStaleDetails);

export type AssessmentInput = z.input<typeof assessmentInputSchema>;
export type AssessmentValues = z.output<typeof assessmentInputSchema>;

const ifYes = <T,>(answer: boolean | null, detail: T) => (answer === true ? detail : null);
const ifOther = <T,>(picked: readonly string[] | null, detail: T) => (picked?.includes("other") ? detail : null);

/** Details only stand while their question still says Yes or Other, so a changed answer never leaves old text behind. */
function clearStaleDetails(v: z.output<typeof assessmentShape>) {
  return {
    ...v,
    emergencyLandline: v.landlineNotApplicable ? null : v.emergencyLandline,
    healthChangedDetails: ifYes(v.healthChanged, v.healthChangedDetails),
    physicianDetails: ifYes(v.physicianCare, v.physicianDetails),
    // Allergy and medicine text is shared with the profile: only an explicit No clears it.
    medicationDetails: v.takingMedication === false ? null : v.medicationDetails,
    allergyDetails: v.hasAllergies === false ? null : v.allergyDetails,
    diseaseDetails: ifYes(v.diagnosedDisease, v.diseaseDetails),
    pacemakerDetails: ifYes(v.pacemaker, v.pacemakerDetails),
    seriousIllnessDetails: ifYes(v.seriousIllness, v.seriousIllnessDetails),
    conditionsOther: ifOther(v.conditions, v.conditionsOther),
    bleedingDetails: ifYes(v.excessiveBleeding, v.bleedingDetails),
    cancerDetails: ifYes(v.cancer, v.cancerDetails),
    smokeDrinkKind: ifYes(v.smokeOrDrink, v.smokeDrinkKind),
    smokeDrinkDetails: ifYes(v.smokeOrDrink, v.smokeDrinkDetails),
    treatmentsOther: ifOther(v.previousTreatments, v.treatmentsOther),
    lostTeethDetails: ifYes(v.lostTeeth, v.lostTeethDetails),
    orthodonticDetails: ifYes(v.orthodontic, v.orthodonticDetails),
    unpleasantDetails: ifYes(v.unpleasantExperience, v.unpleasantDetails),
    habitsOther: ifOther(v.habits, v.habitsOther),
    earlyIllnessDetails: ifYes(v.earlyIllness, v.earlyIllnessDetails),
    childConditionsOther: ifOther(v.childConditions, v.childConditionsOther),
    childHistoryOther: ifOther(v.childHistory, v.childHistoryOther),
    pregnancyDetails: ifYes(v.pregnancyProblems, v.pregnancyDetails),
    learningDetails: ifYes(v.learningProblems, v.learningDetails),
    traumaDetails: ifYes(v.oralTrauma, v.traumaDetails),
    brushingOther: ifOther(v.brushingTimes, v.brushingOther),
  };
}

/** Questions that must be answered before the adult assessment counts as completed; comments stay optional. */
const ADULT_REQUIRED = [
  "dob",
  "sex",
  "civilStatus",
  "occupation",
  "address",
  "emergencyName",
  "emergencyMobile",
  "emergencyLandline",
  "healthChanged",
  "lastPhysicalExam",
  "physicianCare",
  "takingMedication",
  "hasAllergies",
  "diagnosedDisease",
  "pacemaker",
  "rheumaticFever",
  "cardiovascular",
  "seriousIllness",
  "conditions",
  "infectious",
  "cancer",
  "smokeOrDrink",
  "reasonForVisit",
  "lastDentalVisit",
  "lastXray",
  "previousTreatments",
  "symptoms",
  "jawClicking",
  "headaches",
  "lostTeeth",
  "orthodontic",
  "unpleasantExperience",
  "brushing",
  "flossTongue",
  "fluoride",
  "habits",
] as const satisfies readonly (keyof AssessmentValues)[];

const CHILD_REQUIRED = [
  "dob",
  "sex",
  "address",
  "gradeLevel",
  "school",
  "parentName",
  "parentProfession",
  "financiallyResponsible",
  "emergencyName",
  "emergencyMobile",
  "emergencyLandline",
  "physician",
  "takingMedication",
  "hasAllergies",
  "earlyIllness",
  "childConditions",
  "headaches",
  "immunized",
  "childHistory",
  "pregnancyProblems",
  "unpleasantExperience",
  "learningProblems",
  "reasonForVisit",
  "firstDentalVisit",
  "oralTrauma",
  "toothache",
  "breastFed",
  "bottleAtSleep",
  "sweets",
  "brushingTimes",
  "fluorideSources",
  "flossTongue",
  "childHabits",
  "cavities",
  "localAnesthesia",
  "teethConcern",
] as const satisfies readonly (keyof AssessmentValues)[];

export const ASSESSMENT_REQUIRED: Record<AssessmentForm, readonly (keyof AssessmentValues)[]> = { adult: ADULT_REQUIRED, child: CHILD_REQUIRED };

/** Follow-up fields required when their question is answered a certain way. */
const REQUIRED_WHEN: { field: keyof AssessmentValues; when: (v: AssessmentValues) => boolean }[] = [
  { field: "medicationDetails", when: (v) => v.takingMedication === true },
  { field: "allergyDetails", when: (v) => v.hasAllergies === true },
  { field: "smokeDrinkKind", when: (v) => v.smokeOrDrink === true },
  { field: "conditionsOther", when: (v) => !!v.conditions?.includes("other") },
  { field: "treatmentsOther", when: (v) => !!v.previousTreatments?.includes("other") },
  { field: "habitsOther", when: (v) => !!v.habits?.includes("other") },
  { field: "childConditionsOther", when: (v) => !!v.childConditions?.includes("other") },
  { field: "childHistoryOther", when: (v) => !!v.childHistory?.includes("other") },
  { field: "brushingOther", when: (v) => !!v.brushingTimes?.includes("other") },
];

const isEmpty = (value: unknown) => value === null || value === undefined || (Array.isArray(value) && value.length === 0);

/** Field errors that stop the assessment being completed; empty when it can be. */
export function missingForCompletion(v: AssessmentValues, form: AssessmentForm): Record<string, string[]> {
  const missing: Record<string, string[]> = {};
  for (const key of ASSESSMENT_REQUIRED[form]) {
    if (key === "emergencyLandline" && v.landlineNotApplicable) continue;
    if (isEmpty(v[key])) missing[key] = [key === "emergencyLandline" ? "Enter the landline or tick “No landline”." : REQUIRED];
  }
  for (const { field, when } of REQUIRED_WHEN) if (when(v) && isEmpty(v[field])) missing[field] = ["Add the details to complete the assessment."];
  return missing;
}

/** Fields kept on the patient and guardian rows rather than in the assessment's answers. */
const PROFILE_FIELDS = { dob: true, sex: true, civilStatus: true, occupation: true, address: true, emergencyName: true, emergencyMobile: true, emergencyLandline: true, landlineNotApplicable: true, allergyDetails: true, medicationDetails: true } as const;

const storedAnswersSchema = assessmentShape.omit(PROFILE_FIELDS).partial();

/** Saved answers, checked on the way out; anything unreadable comes back unanswered rather than breaking the page. */
export function parseStoredAnswers(json: unknown) {
  const parsed = storedAnswersSchema.safeParse(json);
  return parsed.success ? parsed.data : {};
}

/** The defaults for an assessment nobody has started. */
export const emptyAssessment = (): AssessmentValues => assessmentInputSchema.parse({});

const PH_CODE = "+63";

/** Older numbers were typed freely; read them as Philippine numbers when they have no country code. */
export function toInternationalPhone(raw: string | null): string | null {
  if (!raw) return null;
  const compact = raw.replace(/[\s()-]/g, "");
  if (compact.startsWith("+")) return compact;
  if (compact.startsWith("0")) return `${PH_CODE}${compact.slice(1)}`;
  if (compact.startsWith("63")) return `+${compact}`;
  return compact;
}
