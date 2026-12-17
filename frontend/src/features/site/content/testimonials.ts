/** A patient's own words; publish only with the patient's written consent. Null shows a "to be provided" marker. */
export interface Testimonial {
  /** A short headline above the quote, e.g. "I love my new smile!". */
  title?: string;
  quote: string | null;
  name: string | null;
  treatment: string | null;
}

const TESTIMONIAL_SLOTS = 10;

// Replace each entry with a real, consented testimonial, e.g. { quote: "…", name: "Maria S.", treatment: "Braces" }.
const REAL_TESTIMONIALS: Testimonial[] = Array.from({ length: TESTIMONIAL_SLOTS }, () => ({ quote: null, name: null, treatment: null }));

// Invented text for previewing the layout in development only; never shown in a production build.
const SAMPLE_TESTIMONIALS: Testimonial[] = [
  { title: "A wonderful experience.", quote: "I had a wonderful experience at iSmile! The staff were very accommodating, and the dentist made sure I was comfortable throughout the procedure. My teeth feel so clean!", name: "Angela Reyes", treatment: "Teeth Cleaning" },
  { title: "Gentle and professional.", quote: "I was nervous about having my tooth extracted, but the dentist was very gentle and professional. The procedure went smoothly. Highly recommended!", name: "Mark Santos", treatment: "Tooth Extraction" },
  { title: "Every step explained.", quote: "I’ve always wanted to improve my smile, and I’m glad I chose iSmile. The team is friendly and helpful, and they always explain every step of my braces treatment.", name: "Camille Garcia", treatment: "Dental Braces" },
  { title: "A brighter smile.", quote: "I’m very happy with the results of my teeth whitening! My smile looks brighter, and the whole experience was comfortable. Thank you, iSmile!", name: "John Michael Cruz", treatment: "Teeth Whitening" },
  { title: "Well taken care of.", quote: "The dentist explained my dental condition clearly and made sure I understood the treatment. The procedure was smooth, and I felt well taken care of.", name: "Patricia Mendoza", treatment: "Dental Fillings" },
  { title: "My child felt at home.", quote: "I brought my child for a dental checkup, and everyone was so welcoming. The dentist was patient and made my child feel comfortable. We will definitely come back!", name: "Nicole Fernandez", treatment: "Pediatric Dentistry" },
  { title: "Patient and attentive.", quote: "I was worried about my toothache, but the team handled my treatment professionally. They were patient, attentive, and made sure I was comfortable.", name: "Daniel Villanueva", treatment: "Root Canal Treatment" },
  { title: "I love my new smile!", quote: "The dentist listened to what I wanted and explained the process clearly. I’m very satisfied with the overall experience.", name: "Sophia Ramirez", treatment: "Dental Veneers" },
  { title: "Attention to every detail.", quote: "Excellent service from consultation to treatment. The staff were accommodating, and the dentist paid attention to every detail. Thank you for taking care of my teeth!", name: "Gabriel Torres", treatment: "Dental Crowns" },
  { title: "Clean, organized and welcoming.", quote: "The clinic is clean, organized, and welcoming. The dentist answered all my questions and gave me helpful advice on taking care of my oral health.", name: "Isabella Flores", treatment: "General Dental Consultation" },
];

export const TESTIMONIALS: Testimonial[] = process.env.NODE_ENV === "production" ? REAL_TESTIMONIALS : SAMPLE_TESTIMONIALS;
