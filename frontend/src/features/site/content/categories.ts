// Draft patient-education copy per CRM treatment category; review with the clinic's dentists before launch.

export interface CategoryCopy {
  summary: string;
  mayHelpWith: string[];
}

const GENERIC: CategoryCopy = {
  summary: "Your dentist will explain what this treatment involves, whether it suits you, and the options available before anything begins.",
  mayHelpWith: ["Patients who have been advised to have this treatment", "Anyone who would like a professional opinion first"],
};

const COPY: Record<string, CategoryCopy> = {
  consultation_examination: {
    summary: "A consultation is where every treatment starts: we listen to your concerns, examine your teeth and gums, and talk you through what we find before recommending anything.",
    mayHelpWith: ["New patients and anyone due for a check-up", "Pain, sensitivity or a change you have noticed", "A second opinion on a treatment you were offered"],
  },
  preventive_dentistry: {
    summary: "Preventive care focuses on keeping teeth and gums healthy, catching small problems early, and helping you look after your mouth between visits.",
    mayHelpWith: ["Routine cleaning and check-ups", "Children and adults at higher risk of decay", "Anyone wanting advice on home care"],
  },
  restorative_dentistry: {
    summary: "Restorative treatments repair teeth affected by decay, wear or damage, with the aim of restoring comfortable function and a natural appearance.",
    mayHelpWith: ["Cavities and worn or broken fillings", "Chipped or cracked teeth", "Teeth weakened by decay"],
  },
  cosmetic_dentistry: {
    summary: "Cosmetic treatments address the colour, shape or alignment of your teeth. Your dentist will discuss what is realistic for your smile and any alternatives.",
    mayHelpWith: ["Discolouration or staining", "Gaps, chips or uneven edges", "Patients planning a smile makeover"],
  },
  orthodontics: {
    summary: "Orthodontic treatment gradually moves teeth into better positions to improve the bite and alignment, using braces or clear aligners depending on your needs.",
    mayHelpWith: ["Crowded or spaced teeth", "Bite problems such as overbite or crossbite", "Teens and adults considering braces or aligners"],
  },
  endodontics: {
    summary: "Endodontics treats the inside of the tooth. Root canal treatment removes infected or inflamed pulp so the natural tooth can often be kept.",
    mayHelpWith: ["Persistent toothache or sensitivity to hot and cold", "Infection or swelling around a tooth", "Deep decay that has reached the nerve"],
  },
  periodontics: {
    summary: "Periodontal care looks after the gums and the bone that support your teeth, from deep cleaning to managing gum disease over time.",
    mayHelpWith: ["Bleeding, swollen or receding gums", "Persistent bad breath", "Loose teeth or a history of gum disease"],
  },
  prosthodontics: {
    summary: "Prosthodontic treatments replace or rebuild missing and damaged teeth with crowns, bridges and dentures designed around your bite.",
    mayHelpWith: ["One or more missing teeth", "Heavily restored or broken teeth", "Patients whose dentures need replacing"],
  },
  pediatric_dentistry: {
    summary: "Gentle, age-appropriate dental care for children, with time taken to help young patients feel comfortable and to guide parents on everyday care.",
    mayHelpWith: ["A child's first dental visit", "Regular check-ups and cleanings for children", "Decay or concerns about baby and adult teeth"],
  },
  oral_surgery: {
    summary: "Oral surgery covers procedures such as extractions. Your dentist will explain the procedure, anaesthesia and recovery in advance.",
    mayHelpWith: ["Teeth that cannot be saved", "Impacted or problematic wisdom teeth", "Patients referred for a surgical opinion"],
  },
  implant_dentistry: {
    summary: "Dental implants are one option for replacing missing teeth. Suitability depends on your oral health and bone, which is assessed before any plan is made.",
    mayHelpWith: ["One or more missing teeth", "Patients looking for alternatives to removable dentures", "Anyone wanting to understand their replacement options"],
  },
  diagnostics: {
    summary: "Dental X-rays and imaging help your dentist see what cannot be seen during an examination, so a diagnosis and plan are based on a full picture.",
    mayHelpWith: ["New patients and routine check-ups", "Investigating pain or a suspected problem", "Planning orthodontic, implant or surgical treatment"],
  },
};

export const categoryCopy = (key: string): CategoryCopy => COPY[key] ?? GENERIC;
