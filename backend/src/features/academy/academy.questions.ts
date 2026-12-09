import { BILLING_ENABLED } from "@backend/config/features";

/** The Front Desk Academy question bank: clinic guidance for the front desk, five a day. */
export interface AcademyQuestion {
  id: string;
  topic: string;
  question: string;
  options: readonly string[];
  answer: number;
  why: string;
}

// Drills about prices, HMO coverage and invoices; left out while billing is off.
const BILLING_DRILLS = ["comm-hmo-quote", "comm-price-fast", "billing-cancel-invoice"];

const ALL_QUESTIONS: readonly AcademyQuestion[] = [
  {
    id: "comm-no-diagnosis",
    topic: "Patient communication",
    question: "A patient asks in chat whether their tooth pain means they need a root canal. Best reply?",
    options: ["Yes, it sounds like a root canal.", "Book an assessment — the dentist will check and explain the options.", "Take painkillers and wait a week.", "Send them a list of root canal steps."],
    answer: 1,
    why: "The front desk never diagnoses. Offer the earliest assessment; severe pain or swelling is treated as urgent.",
  },
  {
    id: "comm-unconfirmed",
    topic: "Patient communication",
    question: "A patient has not confirmed tomorrow's appointment. What now?",
    options: ["Cancel the appointment", "Send the same message again", "Call them the afternoon before", "Do nothing"],
    answer: 2,
    why: "Unconfirmed appointments cause most no-shows. A short call confirms or rebooks the slot.",
  },
  {
    id: "comm-nervous-child",
    topic: "Patient communication",
    question: "A parent says their child is very nervous. What do you offer?",
    options: ["The last slot of the day", "An early morning slot and a quick look at the room first", "Any free slot this week", "To come back when the child is older"],
    answer: 1,
    why: "Morning slots have the shortest waits, and children who have seen the room first are calmer.",
  },
  {
    id: "comm-hmo-quote",
    topic: "Patient communication",
    question: "How should you quote a treatment when the patient has an HMO?",
    options: ["Say the HMO will pay for it", "Give the price and say you will check what their HMO covers", "Refuse to give a price", "Only quote after the visit"],
    answer: 1,
    why: "Never promise coverage. Give the price from the price list and check with the HMO.",
  },
  {
    id: "comm-price-fast",
    topic: "Patient communication",
    question: "A patient asks in chat how much a cleaning costs. When should you answer?",
    options: ["After they book", "Right away, with the price from the price list", "Only by phone", "After the dentist approves"],
    answer: 1,
    why: "Price questions left waiting are a common reason chats go quiet before booking.",
  },
  {
    id: "sched-advance",
    topic: "Schedules",
    question: "How far ahead can you book a patient?",
    options: ["Only this week", "Up to two months", "Up to six months", "No limit"],
    answer: 1,
    why: "The booking form allows appointments up to two months ahead.",
  },
  {
    id: "sched-duration",
    topic: "Schedules",
    question: "How long does a new booking block on the calendar?",
    options: ["Always 30 minutes", "The duration set for that service in the service list", "Whatever the patient asks for", "One hour"],
    answer: 1,
    why: "Each service in the service list has a duration per booking, and the booking form uses it.",
  },
  {
    id: "sched-running-late",
    topic: "Schedules",
    question: "A dentist is running 30 minutes late. First step?",
    options: ["Wait and see", "Tell each affected patient before they travel", "Cancel the afternoon", "Tell patients when they arrive"],
    answer: 1,
    why: "Patients told before they leave home can choose to come later or rebook.",
  },
  {
    id: "billing-cancel-invoice",
    topic: "Billing",
    question: "A patient wants an invoice cancelled. What can the front desk do?",
    options: ["Cancel it directly", "Request the cancellation with a reason for approval", "Delete the invoice", "Issue a new invoice with the same number"],
    answer: 1,
    why: "Cancelling an invoice needs approval. Cancelled invoices keep their number so the series has no gaps.",
  },
  {
    id: "safe-emergency",
    topic: "Safety and privacy",
    question: "A patient messages about severe swelling and fever after an extraction. What do you do?",
    options: ["Reply tomorrow", "Treat it as an emergency: alert the dentist and call the patient now", "Ask them to book online", "Send aftercare instructions only"],
    answer: 1,
    why: "Swelling with fever can be serious. The dentist must be told right away.",
  },
  {
    id: "safe-privacy",
    topic: "Safety and privacy",
    question: "Someone calls asking whether their neighbour is a patient here. You…",
    options: ["Confirm it, it is harmless", "Do not confirm or share any patient information", "Share only the appointment time", "Ask a colleague to check"],
    answer: 1,
    why: "Under the Data Privacy Act (RA 10173), patient information is shared only with the patient or someone they authorised.",
  },
  {
    id: "safe-birthday-consent",
    topic: "Safety and privacy",
    question: "When can you save a patient's birthday for greetings?",
    options: ["Always", "Only with the patient's consent", "Only for children", "Never"],
    answer: 1,
    why: "Ask first. Birthdays are used for greetings only with consent.",
  },
  {
    id: "grow-referral-ask",
    topic: "Growing the clinic",
    question: "When do you ask a patient for a referral?",
    options: ["At every visit", "After a visit that went well, once and warmly", "When they pay", "Never"],
    answer: 1,
    why: "Ask only after a happy visit, and never as pressure.",
  },
  {
    id: "grow-referral-source",
    topic: "Growing the clinic",
    question: "A new lead says a friend recommended the clinic. What do you record?",
    options: ["Nothing", "Set the lead's source to Referral", "Write it on their patient card", "Tell the dentist"],
    answer: 1,
    why: "Referral leads are counted in the dashboard KPIs, so the clinic can see what word of mouth brings in.",
  },
  {
    id: "grow-family",
    topic: "Growing the clinic",
    question: "A mother brings her son; her daughter has never been seen. Best move?",
    options: ["Nothing", "Offer the daughter a check-up, booked together with her next visit", "Ask her to call later", "Book the daughter with any dentist next month"],
    answer: 1,
    why: "Booking family members together is the easiest new visit to win.",
  },
];

export const ACADEMY_QUESTIONS = ALL_QUESTIONS.filter((q) => BILLING_ENABLED || !BILLING_DRILLS.includes(q.id));
