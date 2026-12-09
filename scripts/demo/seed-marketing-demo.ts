// Fills an isolated database with fictional clinic activity for marketing screenshots; refuses the dev database and production.
// Run from backend/: DATABASE_URL="mysql://ismile_app@localhost:3306/ismile_crm_test" npx tsx ../scripts/demo/seed-marketing-demo.ts
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../../backend/src/generated/prisma/client";
import { seedNotifications } from "../../backend/prisma/seed-notifications";

const PROTECTED_DATABASES = ["ismile_crm"];
const url = new URL(process.env.DATABASE_URL ?? "");
const database = url.pathname.slice(1);
if (process.env.NODE_ENV === "production" || !database || PROTECTED_DATABASES.includes(database)) {
  throw new Error(`Refusing to seed demo data into "${database || "(none)"}". Point DATABASE_URL at an isolated database.`);
}

const prisma = new PrismaClient({
  adapter: new PrismaMariaDb({ host: url.hostname, port: Number(url.port || 3306), user: decodeURIComponent(url.username), password: decodeURIComponent(url.password), database, connectionLimit: 2 }),
});

const CLINIC_ID = "00000000-0000-4000-8000-000000000001";
const CLINIC_NAME = "iSmile Dental Home";
const MANILA_OFFSET_MIN = 480;
const MINUTE = 60_000;
const DAY = 86_400_000;
const OPEN_MIN = 9 * 60;
const CLOSE_MIN = 18 * 60;
const LUNCH = [12 * 60, 13 * 60] as const;

// Deterministic randomness so a re-run gives the same clinic.
let seed = 20261208;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)];

const now = new Date();
const manilaNow = new Date(now.getTime() + MANILA_OFFSET_MIN * MINUTE);
const TODAY = manilaNow.toISOString().slice(0, 10);
const NOW_MIN = manilaNow.getUTCHours() * 60 + manilaNow.getUTCMinutes();

const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
/** A clinic-local date and minute of day as a UTC instant. */
const at = (date: string, minutes: number) => new Date(Date.parse(`${date}T00:00:00Z`) + (minutes - MANILA_OFFSET_MIN) * MINUTE);
const daysAgo = (n: number, minutes = 10 * 60) => at(addDays(TODAY, -n), minutes);
// Philippine holidays the clinic closes for (month-day).
const HOLIDAYS = ["08-31", "11-01", "11-02", "11-30", "12-24", "12-25", "12-30", "12-31", "01-01"];
const isOpenDay = (date: string) => weekday(date) !== 0 && !HOLIDAYS.includes(date.slice(5));
const minus = (d: Date, minutes: number) => new Date(d.getTime() - minutes * MINUTE);
const notFuture = (d: Date) => (d > now ? minus(now, 5) : d);

// ---------- people ----------

const LEAD_PEOPLE = [
  "Andrea Mendoza", "Samantha Reyes", "Gabriel Villanueva", "Maria Sofia Santos", "Isabella Cruz", "Daniel Navarro",
  "Patricia Garcia", "Miguel Torres", "Camille Bautista", "Nicole Fernandez", "James Wilson", "Hannah Lim",
  "Carlo Ramos", "Bea Salazar", "Joshua Dela Cruz", "Kristine Aquino", "Rafael Castillo", "Alyssa Gonzales",
  "Mark Anthony Rivera", "Jasmine Tan", "Paolo Marquez", "Trisha Domingo", "Adrian Soriano", "Katherine Uy",
  "Nathaniel Pascual", "Erika Villanueva", "Vincent Ocampo", "Bianca Lopez", "Christian Mercado", "Ella Robles",
  "Sophia Chen", "Luis Javier", "Anna Katrina Flores", "Ryan Mitchell", "Denise Abad", "Kevin Sy",
  "Mariel Panganiban", "Jerome Agustin", "Clarisse Yap", "Marco Dizon", "Rachel Bennett", "Francis Lacson",
  "Janine Esguerra", "Oliver Grant", "Pia Morales", "Enzo Valdez", "Lorraine Sison", "Benedict Tiu",
  "Grace Manalo", "Arvin De Guzman", "Monica Ilagan", "Sean O'Brien", "Celine Zamora", "Harold Cabrera",
  "Yumi Nakamura", "Liam Fernando", "Dianne Sarmiento", "Gio Alcantara",
];

const PATIENT_PEOPLE = [
  "Teresa Navarro", "Roberto Santos", "Angelica Ramos", "Emmanuel Reyes", "Lea Castro", "Victor Gomez",
  "Josephine Lim", "Noel Bautista", "Carmela Ong", "Diego Herrera", "Rhea Villamor", "Patrick Chua",
  "Mae Gutierrez", "Andrew Mitchell", "Rosario Dela Paz", "Bryan Co", "Faith Mendoza", "Samuel Torres",
  "Kimberly Santiago", "Ernesto Velasco", "Lily Tan", "Jonas Aquino",
];

let phoneSeq = 100;
const phone = () => `+63 9${String(17 + (phoneSeq % 9)).padStart(2, "0")} 555 ${String(phoneSeq++).padStart(4, "0")}`;
const email = (name: string) => `${name.toLowerCase().replace(/[^a-z ]/g, "").trim().replace(/\s+/g, ".")}@example.com`;
const firstName = (name: string) => name.split(" ")[0];

// ---------- services and enquiries ----------

const ENQUIRIES: Record<string, string[]> = {
  PROPH: ["Hi! How much is dental cleaning? Do you have any slots this Saturday?", "Due for my cleaning. Do you have weekday evening slots?", "Can I book a cleaning for me and my husband on the same day?"],
  "DEF-METAL-BRACES-INSTALLATION": ["Hello! I saw your post about braces. Do you offer monthly instalments?", "How long does it usually take to finish braces treatment?"],
  OCON: ["My daughter is 13 and her teeth are crowded. When should we start braces?", "Interested in braces for my son. What's the first step?"],
  "DEF-CLEAR-ALIGNERS": ["Are clear aligners good for slightly crooked front teeth?", "Do you offer Invisalign-type aligners? I work in an office and prefer something less visible."],
  "DEF-DENTAL-IMPLANT-CONSULTATION": ["I've been missing a back tooth for two years. Am I a candidate for an implant?", "Do you do dental implants? My dentist abroad said I need one."],
  "DEF-IMPACTED-WISDOM-TOOTH-REMOVAL": ["My wisdom tooth is swollen and painful. Can I be seen this week?", "I have a panoramic X-ray already. Can you remove two wisdom teeth in one visit?"],
  WHT: ["Hi, I'm interested in teeth whitening. Do I need a consultation first?", "Planning to whiten my teeth before my wedding in February."],
  "DEF-PORCELAIN-VENEERS": ["How many visits do veneers take?", "Interested in veneers for my two front teeth."],
  "DEF-INITIAL-DENTAL-CONSULTATION": ["We just moved to Pasig and are looking for a family dentist.", "First time to have a check-up in years. Can I book a consultation?"],
  RCT: ["Another clinic said I need a root canal. Can I get a second opinion?"],
  "DEF-PEDIATRIC-DENTAL-CONSULTATION": ["First dental visit for my 4-year-old. Do you have a kids' dentist?", "My son is scared of dentists. Is your pediatric dentist gentle with kids?"],
  EMER: ["Chipped my front tooth this morning. Any slot today?"],
  "DEF-DEEP-CLEANING": ["My gums bleed when I brush. Do I need a deep cleaning?"],
  FIL1: ["I have a small cavity that started hurting with cold drinks."],
};

const VISIT_SERVICES = ["PROPH", "PROPH", "CONS", "FIL1", "FIL2", "OADJ", "OADJ", "ALN", "DEF-FOLLOW-UP-CONSULTATION", "WHT", "EXT", "SXT", "DEF-DEEP-CLEANING", "PPROPH", "PPROPH", "FLUOR", "RCT", "PANO"];
const DENTIST_VISITS = [["PROPH", "FIL1", "CONS", "WHT"], ["OADJ", "ALN", "OCON"], ["PPROPH", "FLUOR", "DEF-PEDIATRIC-DENTAL-CONSULTATION"], ["EXT", "RCT", "SXT"]];

const SPECIALTY: Record<string, string> = {
  OCON: "dentist2@ismile.test", OADJ: "dentist2@ismile.test", ALN: "dentist2@ismile.test", "DEF-METAL-BRACES-INSTALLATION": "dentist2@ismile.test", "DEF-CLEAR-ALIGNERS": "dentist2@ismile.test",
  PPROPH: "dentist3@ismile.test", FLUOR: "dentist3@ismile.test", "DEF-PEDIATRIC-DENTAL-CONSULTATION": "dentist3@ismile.test",
  EXT: "dentist4@ismile.test", SXT: "dentist4@ismile.test", "DEF-IMPACTED-WISDOM-TOOTH-REMOVAL": "dentist4@ismile.test", "DEF-DENTAL-IMPLANT-CONSULTATION": "dentist4@ismile.test", RCT: "dentist4@ismile.test",
};

const VISIT_NOTES: Record<string, string> = {
  PROPH: "Scaling and polishing done. Mild calculus on lower anteriors. Recall in 6 months.",
  FIL1: "Composite restoration placed. Patient advised to avoid very cold drinks for 24 hours.",
  FIL2: "Two-surface composite restoration done. Bite checked and adjusted.",
  OADJ: "Wire changed and brackets checked. Next adjustment in 4 weeks.",
  WHT: "In-office whitening, 3 cycles. Shade improved from A3 to A1.",
  EXT: "Simple extraction done under local anaesthesia. Aftercare instructions given.",
  CONS: "Full oral exam and charting done. Treatment options discussed with the patient.",
};

// ---------- setup ----------

type Ids = Map<string, string>;

async function wipeDemoRecords() {
  const clinicId = CLINIC_ID;
  await prisma.notification.deleteMany({ where: { clinicId } });
  await prisma.miaDraft.deleteMany({ where: { clinicId } });
  await prisma.message.deleteMany({ where: { conversation: { clinicId } } });
  await prisma.conversation.deleteMany({ where: { clinicId } });
  await prisma.leadActivity.deleteMany({ where: { lead: { clinicId } } });
  await prisma.leadService.deleteMany({ where: { lead: { clinicId } } });
  await prisma.lead.deleteMany({ where: { clinicId } });
  await prisma.appointmentNote.deleteMany({ where: { appointment: { clinicId } } });
  await prisma.appointmentService.deleteMany({ where: { appointment: { clinicId } } });
  await prisma.appointment.deleteMany({ where: { clinicId } });
  await prisma.patientGuardian.deleteMany({ where: { patient: { clinicId } } });
  await prisma.patient.deleteMany({ where: { clinicId } });
  await prisma.contact.deleteMany({ where: { clinicId } });
}

async function setupClinic() {
  await prisma.clinic.update({ where: { id: CLINIC_ID }, data: { name: CLINIC_NAME } });
  for (const name of ["Google Ads", "Meta Ads", "Organic search"]) {
    await prisma.leadSource.upsert({ where: { clinicId_name: { clinicId: CLINIC_ID, name } }, update: {}, create: { clinicId: CLINIC_ID, name } });
  }
  const profiles: Record<string, { primarySpecialty: string | null; designation: string; codes: string[] }> = {
    "dentist@ismile.test": { primarySpecialty: null, designation: "General dentist, DMD", codes: ["CONS", "PROPH", "FIL1", "FIL2", "WHT", "DEF-DEEP-CLEANING", "DEF-FOLLOW-UP-CONSULTATION", "DEF-INITIAL-DENTAL-CONSULTATION", "DEF-PORCELAIN-VENEERS", "EMER", "PANO", "DEF-TEETH-WHITENING"] },
    "dentist2@ismile.test": { primarySpecialty: "orthodontics", designation: "Orthodontist, DMD", codes: ["OCON", "OADJ", "ALN", "RET", "DEF-METAL-BRACES-INSTALLATION", "DEF-CLEAR-ALIGNERS", "CONS"] },
    "dentist3@ismile.test": { primarySpecialty: "pediatric_dentistry", designation: "Pediatric dentist, DMD", codes: ["PPROPH", "FLUOR", "SEAL", "DEF-PEDIATRIC-DENTAL-CONSULTATION", "CONS"] },
    "dentist4@ismile.test": { primarySpecialty: "oral_surgery", designation: "Oral surgeon, DMD", codes: ["EXT", "SXT", "RCT", "DEF-IMPACTED-WISDOM-TOOTH-REMOVAL", "DEF-DENTAL-IMPLANT-CONSULTATION", "CONS"] },
  };
  for (const [mail, p] of Object.entries(profiles)) {
    const user = await prisma.user.findFirstOrThrow({ where: { clinicId: CLINIC_ID, email: mail }, select: { id: true } });
    await prisma.dentistProfile.update({ where: { userId: user.id }, data: { primarySpecialty: p.primarySpecialty, designation: p.designation } });
    const services = await prisma.service.findMany({ where: { clinicId: CLINIC_ID, code: { in: p.codes } }, select: { id: true } });
    await prisma.dentistService.createMany({ data: services.map((s) => ({ userId: user.id, serviceId: s.id })), skipDuplicates: true });
  }
}

async function lookups() {
  const users = await prisma.user.findMany({ where: { clinicId: CLINIC_ID }, select: { id: true, email: true, fullName: true } });
  const staff: Ids = new Map(users.map((u) => [u.email, u.id]));
  const services = await prisma.service.findMany({ where: { clinicId: CLINIC_ID }, select: { id: true, code: true, durationMinutes: true, name: true } });
  const service = new Map(services.map((s) => [s.code, s]));
  const sources = await prisma.leadSource.findMany({ where: { clinicId: CLINIC_ID }, select: { id: true, name: true } });
  const source: Ids = new Map(sources.map((s) => [s.name, s.id]));
  return { staff, service, source };
}

type Lookups = Awaited<ReturnType<typeof lookups>>;

// ---------- appointments ----------

/** Per dentist per day, the minutes already taken, so no dentist is double-booked. */
const busy = new Map<string, [number, number][]>();

function freeSlot(dentistId: string, date: string, duration: number, preferred?: number) {
  const key = `${dentistId}|${date}`;
  const taken = busy.get(key) ?? [];
  const fits = (start: number) => {
    const end = start + duration;
    if (start < OPEN_MIN || end > CLOSE_MIN) return false;
    if (start < LUNCH[1] && end > LUNCH[0]) return false;
    return taken.every(([s, e]) => end <= s || start >= e);
  };
  const candidates = preferred !== undefined ? [preferred] : Array.from({ length: 18 }, (_, i) => OPEN_MIN + i * 30).sort(() => rand() - 0.5);
  const start = candidates.find(fits);
  if (start === undefined) return null;
  taken.push([start, start + duration]);
  busy.set(key, taken);
  return start;
}

interface ApptInput {
  patientId: string;
  code: string;
  date: string;
  status: string;
  bookingSource: string;
  dentistEmail?: string;
  start?: number;
  notes?: string;
}

const DENTISTS = ["dentist@ismile.test", "dentist2@ismile.test", "dentist3@ismile.test", "dentist4@ismile.test"];

/** Patients already booked on a date, so nobody has two visits the same day. */
const patientDays = new Set<string>();
const freePatient = (patients: string[], date: string) => {
  for (let i = 0; i < 30; i++) {
    const id = pick(patients);
    if (!patientDays.has(`${id}|${date}`)) return id;
  }
  return pick(patients);
};

async function createAppointment(l: Lookups, a: ApptInput) {
  const svc = l.service.get(a.code)!;
  const duration = svc.durationMinutes ?? 30;
  const dentistEmail = a.dentistEmail ?? SPECIALTY[a.code] ?? "dentist@ismile.test";
  const dentistId = l.staff.get(dentistEmail)!;
  const start = freeSlot(dentistId, a.date, duration, a.start);
  if (start === null) return null;
  patientDays.add(`${a.patientId}|${a.date}`);
  const startsAt = at(a.date, start);
  const createdAt = notFuture(minus(startsAt, (1 + Math.floor(rand() * 9)) * 24 * 60 + Math.floor(rand() * 300)));
  const appt = await prisma.appointment.create({
    data: {
      clinicId: CLINIC_ID, patientId: a.patientId, dentistId, serviceId: svc.id, startsAt, endsAt: at(a.date, start + duration),
      status: a.status, bookingSource: a.bookingSource, notes: a.notes ?? null, createdById: l.staff.get(pick(["frontdesk@ismile.test", "frontdesk2@ismile.test"])), createdAt,
      services: { create: { serviceId: svc.id, position: 0 } },
    },
    select: { id: true },
  });
  if (a.status === "completed" && VISIT_NOTES[a.code] && rand() < 0.6) {
    await prisma.appointmentNote.create({ data: { appointmentId: appt.id, authorId: dentistId, status: "completed", body: VISIT_NOTES[a.code], createdAt: at(a.date, start + duration) } });
  }
  return { id: appt.id, startsAt, dentistId };
}

let patientNo = 0;

async function createPatient(l: Lookups, name: string, createdAt: Date, contactId?: string) {
  const female = /a$|e$|ine$|Yumi|Lily|Faith|Grace|Hannah|Mae|Rachel|Pia|Rhea|Lea/.test(firstName(name));
  const contact = contactId
    ? { id: contactId }
    : await prisma.contact.create({ data: { clinicId: CLINIC_ID, contactType: "patient", fullName: name, phone: phone(), email: email(name), preferredChannel: pick(["viber", "messenger", "whatsapp", "sms"]), createdAt }, select: { id: true } });
  if (contactId) await prisma.contact.update({ where: { id: contactId }, data: { contactType: "patient" } });
  const year = 1965 + Math.floor(rand() * 45);
  const patient = await prisma.patient.create({
    data: {
      clinicId: CLINIC_ID, contactId: contact.id, patientNo: `P-${String(++patientNo).padStart(4, "0")}`, sex: female ? "female" : "male",
      dob: new Date(`${year}-${String(1 + Math.floor(rand() * 12)).padStart(2, "0")}-${String(1 + Math.floor(rand() * 27)).padStart(2, "0")}`),
      primaryDentistId: l.staff.get(pick(DENTISTS)), createdAt,
    },
    select: { id: true },
  });
  return patient.id;
}

/** Completed history for the trend charts, then a busy current month with this week the fullest. */
async function seedVisits(l: Lookups, regulars: string[], patients: string[]) {
  const monthStart = `${TODAY.slice(0, 8)}01`;
  const history: { from: string; count: number }[] = [4, 3, 2, 1].map((back, i) => {
    const d = new Date(`${monthStart}T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - back);
    return { from: d.toISOString().slice(0, 10), count: [17, 20, 23, 26][i] };
  });
  let made = 0;
  for (const { from, count } of history) {
    const days = Array.from({ length: 31 }, (_, i) => addDays(from, i)).filter((d) => d.slice(5, 7) === from.slice(5, 7) && isOpenDay(d));
    for (let i = 0; i < count; i++) {
      const roll = rand();
      const status = roll < 0.08 ? "no_show" : roll < 0.13 ? "cancelled" : "completed";
      const date = pick(days);
      if (await createAppointment(l, { patientId: freePatient(regulars, date), code: pick(VISIT_SERVICES), date, status, bookingSource: pick(["front_desk", "phone", "online", "walk_in"]) })) made++;
    }
  }

  // This month: day offset from today → number of visits; this week is the busiest.
  const plan = new Map<number, number>();
  for (let d = -31; d <= 31; d++) {
    const date = addDays(TODAY, d);
    if (date.slice(0, 7) !== TODAY.slice(0, 7) || !isOpenDay(date)) continue;
    plan.set(d, d === 1 ? 11 : Math.abs(d) <= 3 ? 4 + Math.floor(rand() * 2) : d < 0 ? 1 : rand() < 0.5 ? 1 : 0);
  }
  for (const [offset, count] of plan) {
    const date = addDays(TODAY, offset);
    for (let i = 0; i < count; i++) {
      // Tomorrow is the showcase day: every dentist gets a share of the chair time.
      const code = offset === 1 ? pick(DENTIST_VISITS[i % DENTIST_VISITS.length]) : pick(VISIT_SERVICES);
      const svc = l.service.get(code)!;
      const appt = await createAppointment(l, { patientId: freePatient(patients, date), code, date, status: "booked", bookingSource: pick(["front_desk", "phone", "online", "online", "walk_in"]) });
      if (!appt) continue;
      made++;
      await prisma.appointment.update({ where: { id: appt.id }, data: { status: statusFor(date, appt.startsAt, svc.durationMinutes ?? 30) } });
    }
  }
  return made;
}

/** A realistic status for a visit given when it happens relative to now. */
function statusFor(date: string, startsAt: Date, duration: number) {
  const roll = rand();
  if (date < TODAY) return roll < 0.07 ? "no_show" : roll < 0.12 ? "cancelled" : "completed";
  if (date === TODAY) {
    const start = (startsAt.getTime() - at(TODAY, 0).getTime()) / MINUTE;
    if (start + duration <= NOW_MIN) return "completed";
    if (start <= NOW_MIN) return "in_progress";
    return start - NOW_MIN < 30 ? "checked_in" : "confirmed";
  }
  const ahead = (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${TODAY}T00:00:00Z`)) / DAY;
  if (roll < 0.05) return "cancelled";
  return ahead <= 3 ? (roll < 0.8 ? "confirmed" : "booked") : roll < 0.35 ? "confirmed" : "booked";
}

// ---------- leads ----------

interface LeadPlan {
  name: string;
  source: string;
  codes: string[];
  createdDaysAgo: number;
  status: "open" | "won" | "lost";
  stage: string;
  hot?: boolean;
  message?: string;
  minutesAgo?: number;
}

const SOURCES = ["Facebook", "Facebook", "Instagram", "Instagram", "WhatsApp", "Website", "Google Ads", "Google Ads", "Meta Ads", "Meta Ads", "Organic search", "Referral", "Referral", "Messenger", "Viber", "TikTok", "Walk-in"];
const ENQUIRY_CODES = Object.keys(ENQUIRIES);

/** Showcase leads first (their chats are seeded too), then a spread across five months that grows month on month. */
function leadPlans(): LeadPlan[] {
  const day = Number(TODAY.slice(8, 10));
  const showcase: LeadPlan[] = [
    { name: "Andrea Mendoza", minutesAgo: 62, source: "Facebook", codes: ["PROPH"], createdDaysAgo: 0, status: "open", stage: "consult_booked", message: ENQUIRIES.PROPH[0] },
    { name: "Samantha Reyes", minutesAgo: 38, source: "Instagram", codes: ["DEF-METAL-BRACES-INSTALLATION", "OCON"], createdDaysAgo: 0, status: "open", stage: "new", hot: true, message: ENQUIRIES["DEF-METAL-BRACES-INSTALLATION"][0] },
    { name: "Maria Sofia Santos", minutesAgo: 24, source: "Website", codes: ["WHT"], createdDaysAgo: 0, status: "open", stage: "new", hot: true, message: ENQUIRIES.WHT[0] },
    { name: "Isabella Cruz", minutesAgo: 15, source: "Meta Ads", codes: ["DEF-IMPACTED-WISDOM-TOOTH-REMOVAL"], createdDaysAgo: 0, status: "open", stage: "new", hot: true, message: ENQUIRIES["DEF-IMPACTED-WISDOM-TOOTH-REMOVAL"][0] },
    { name: "Daniel Navarro", minutesAgo: 1500, source: "Instagram", codes: ["DEF-PORCELAIN-VENEERS"], createdDaysAgo: 1, status: "open", stage: "assigned", message: ENQUIRIES["DEF-PORCELAIN-VENEERS"][0] },
    { name: "Miguel Torres", minutesAgo: 1700, source: "Google Ads", codes: ["DEF-DENTAL-IMPLANT-CONSULTATION"], createdDaysAgo: 1, status: "open", stage: "follow_up", message: ENQUIRIES["DEF-DENTAL-IMPLANT-CONSULTATION"][0] },
    { name: "Nicole Fernandez", minutesAgo: 3100, source: "Referral", codes: ["DEF-PEDIATRIC-DENTAL-CONSULTATION"], createdDaysAgo: 2, status: "open", stage: "consult_booked", message: ENQUIRIES["DEF-PEDIATRIC-DENTAL-CONSULTATION"][0] },
    { name: "Hannah Lim", minutesAgo: 70, source: "Instagram", codes: ["DEF-CLEAR-ALIGNERS"], createdDaysAgo: 0, status: "open", stage: "new", message: ENQUIRIES["DEF-CLEAR-ALIGNERS"][1] },
    { name: "James Wilson", minutesAgo: 4300, source: "Organic search", codes: ["DEF-INITIAL-DENTAL-CONSULTATION"], createdDaysAgo: 3, status: "open", stage: "consult_booked", message: "Hello, I recently relocated to Manila for work. Do your dentists speak English, and can I book a general check-up?" },
    { name: "Bea Salazar", minutesAgo: 900, source: "Messenger", codes: ["DEF-DEEP-CLEANING"], createdDaysAgo: 1, status: "open", stage: "assigned", message: ENQUIRIES["DEF-DEEP-CLEANING"][0] },
  ];
  // [days-ago range, status, stage, count]: open work sits in the last few weeks; older leads have closed.
  const spread: [number, number, LeadPlan["status"], string, number][] = [
    [0, 2, "open", "new", 4],
    [1, Math.min(6, day), "open", "assigned", 4],
    [2, 12, "open", "follow_up", 4],
    [4, 16, "open", "consult_booked", 2],
    [10, 24, "open", "plan_sent", 4],
    [Math.max(day, 1), Math.max(day, 1) + 20, "won", "plan_sent", 3],
    [day + 25, day + 50, "won", "consult_booked", 6],
    [day + 55, day + 80, "won", "plan_sent", 5],
    [day + 85, day + 110, "won", "consult_booked", 1],
    [day + 8, day + 30, "lost", "follow_up", 1],
    [day + 31, day + 60, "lost", "assigned", 3],
    [day + 61, day + 90, "lost", "follow_up", 3],
    [day + 91, day + 120, "lost", "new", 5],
  ];
  const names = LEAD_PEOPLE.filter((n) => !showcase.some((s) => s.name === n));
  const plans = [...showcase];
  for (const [from, to, status, stage, count] of spread) {
    for (let i = 0; i < count && names.length; i++) {
      const code = pick(ENQUIRY_CODES);
      plans.push({ name: names.shift()!, source: pick(SOURCES), codes: [code], createdDaysAgo: from + Math.floor(rand() * (to - from + 1)), status, stage, hot: status === "open" && rand() < 0.25, message: pick(ENQUIRIES[code]) });
    }
  }
  // A won lead closed after it came in; the newest wins also close this month.
  plans.push({ name: "Patricia Garcia", source: "Facebook", codes: ["PROPH"], createdDaysAgo: day + 6, status: "won", stage: "consult_booked", message: ENQUIRIES.PROPH[1] });
  plans.push({ name: "Gabriel Villanueva", source: "WhatsApp", codes: ["FIL1"], createdDaysAgo: day + 12, status: "won", stage: "consult_booked", message: ENQUIRIES.FIL1[0] });
  plans.push({ name: "Camille Bautista", source: "Google Ads", codes: ["PROPH"], createdDaysAgo: day + 3, status: "won", stage: "consult_booked", message: ENQUIRIES.PROPH[2] });
  plans.push({ name: "Carlo Ramos", source: "Viber", codes: ["DEF-IMPACTED-WISDOM-TOOTH-REMOVAL"], createdDaysAgo: day + 9, status: "won", stage: "consult_booked", message: ENQUIRIES["DEF-IMPACTED-WISDOM-TOOTH-REMOVAL"][1] });
  return plans;
}

const FRONT_DESK = ["frontdesk@ismile.test", "frontdesk2@ismile.test"];
const FOLLOW_UP_REASONS = ["Wants to check the budget first", "Will discuss with family", "Comparing two clinics", "Will check their schedule", "Waiting for HMO approval"];
const LOST_REASONS = ["No answer after 3 attempts", "Just asking, not ready", "Price or budget", "Chose another clinic", "Too far from the clinic", "Postponed treatment"];
const fmt = (d: Date) => d.toLocaleString("en-PH", { timeZone: "Asia/Manila", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

async function seedLeads(l: Lookups) {
  const leads = new Map<string, { leadId: string; contactId: string; patientId: string | null; appointmentId: string | null }>();
  for (const p of leadPlans()) {
    const createdAt = p.minutesAgo !== undefined ? minus(now, p.minutesAgo) : notFuture(daysAgo(p.createdDaysAgo, 8 * 60 + Math.floor(rand() * 11 * 60)));
    const assigneeEmail = pick(FRONT_DESK);
    const assigneeId = l.staff.get(assigneeEmail)!;
    const contact = await prisma.contact.create({
      data: { clinicId: CLINIC_ID, contactType: "lead", fullName: p.name, phone: phone(), email: rand() < 0.6 ? email(p.name) : null, preferredChannel: pick(["messenger", "viber", "whatsapp", "instagram"]), createdAt },
      select: { id: true },
    });
    const services = p.codes.map((c) => l.service.get(c)!);
    const activities: { activityType: string; content: string; occurredAt: Date; actorId: string | null }[] = [
      { activityType: "created", content: `Lead came in from ${p.source}`, occurredAt: createdAt, actorId: null },
    ];
    const step = (minutesAfter: number) => notFuture(new Date(createdAt.getTime() + minutesAfter * MINUTE));
    let patientId: string | null = null;
    let appointmentId: string | null = null;
    let closedAt: Date | null = null;
    let nextActionAt: Date | null = null;
    let attempts = 0;
    const stage = p.stage;

    if (stage !== "new" || p.status !== "open") {
      activities.push({ activityType: "assign", content: `Assigned · first call by ${fmt(step(120))}`, occurredAt: step(8), actorId: l.staff.get("manager@ismile.test")! });
    }
    if (stage === "assigned" && p.status === "open") {
      attempts = rand() < 0.5 ? 1 : 0;
      if (attempts) activities.push({ activityType: "retry", content: `Call attempt 1 · no answer · try again ${fmt(step(26 * 60))}`, occurredAt: step(90), actorId: assigneeId });
      nextActionAt = new Date(now.getTime() + (rand() < 0.3 ? -90 : 60 + Math.floor(rand() * 1440)) * MINUTE);
    }
    if (["follow_up", "consult_booked", "plan_sent"].includes(stage) || p.status !== "open") {
      const reason = pick(FOLLOW_UP_REASONS);
      if (stage === "follow_up" || rand() < 0.4) activities.push({ activityType: "follow_up", content: `Spoke to them · ${reason.toLowerCase()} · call back ${fmt(step(2 * 1440))}`, occurredAt: step(180), actorId: assigneeId });
      if (stage === "follow_up" && p.status === "open") nextActionAt = new Date(now.getTime() + (rand() < 0.25 ? -120 : 300 + Math.floor(rand() * 4 * 1440)) * MINUTE);
    }

    const reachedConsult = stage === "consult_booked" || stage === "plan_sent";
    if (reachedConsult && p.status !== "lost") {
      patientId = await createPatient(l, p.name, step(240), contact.id);
      const consultCode = p.codes[0];
      const upcoming = p.status === "open" && stage === "consult_booked";
      let appt = null;
      for (let tries = 0; !appt && tries < 12; tries++) {
        // Upcoming consults fall in the next days; past ones a few days after the lead came in, never later than yesterday.
        const offset = upcoming ? 1 + Math.floor(rand() * 9) + tries : Math.min(-1, 2 + Math.floor(rand() * 3) + tries - p.createdDaysAgo);
        const date = addDays(TODAY, offset);
        if (!isOpenDay(date)) continue;
        appt = await createAppointment(l, { patientId, code: consultCode, date, status: upcoming ? (offset <= 3 ? "confirmed" : "booked") : "completed", bookingSource: "lead" });
      }
      if (appt) {
        appointmentId = appt.id;
        activities.push({ activityType: "book_consult", content: `Consult booked for ${fmt(appt.startsAt)}`, occurredAt: step(240), actorId: assigneeId });
        if (stage === "plan_sent") activities.push({ activityType: "plan_sent", content: `Treatment plan sent · ${services[0].name}`, occurredAt: notFuture(new Date(appt.startsAt.getTime() + 3 * 60 * MINUTE)), actorId: assigneeId });
        if (p.status === "open" && stage === "plan_sent") nextActionAt = new Date(now.getTime() + (1440 + Math.floor(rand() * 3 * 1440)) * MINUTE);
      }
    }
    if (p.status === "won") {
      closedAt = notFuture(step((3 + Math.floor(rand() * 10)) * 1440));
      activities.push({ activityType: "won", content: `Converted · ${services[0].name} accepted`, occurredAt: closedAt, actorId: assigneeId });
    }
    let closedReason: string | null = null;
    if (p.status === "lost") {
      closedAt = notFuture(step((2 + Math.floor(rand() * 8)) * 1440));
      closedReason = pick(LOST_REASONS);
      activities.push({ activityType: "lost", content: `Terminated · ${closedReason.toLowerCase()}`, occurredAt: closedAt, actorId: assigneeId });
    }

    const lead = await prisma.lead.create({
      data: {
        clinicId: CLINIC_ID, contactId: contact.id, sourceId: l.source.get(p.source), assignedToId: stage === "new" && p.status === "open" ? null : assigneeId,
        stage, status: p.status, hot: !!p.hot, message: p.message, createdAt, attempts, nextActionAt, closedAt, closedReason,
        interestedServiceId: services[0].id, convertedPatientId: patientId, convertedAt: patientId ? step(240) : null, appointmentId,
        services: { create: services.map((s, i) => ({ serviceId: s.id, position: i })) },
        leadActivities: { create: activities },
      },
      select: { id: true },
    });
    leads.set(p.name, { leadId: lead.id, contactId: contact.id, patientId, appointmentId });
  }
  return leads;
}

// ---------- conversations ----------

type Line = [direction: "in" | "out", minutesAgo: number, body: string];
interface DraftPlan {
  status: "pending" | "used";
  reply: string;
  summary: string;
  intent: string;
  nextStep: string;
  slotLabel?: string;
  handover?: boolean;
  handoverReason?: string;
}
interface ChatPlan {
  name: string;
  channel: string;
  sender: string;
  lines: Line[];
  draft?: DraftPlan;
  status?: "open" | "done";
}

const dayLabel = (offset: number, minutes: number) => {
  const d = at(addDays(TODAY, offset), minutes);
  return d.toLocaleString("en-PH", { timeZone: "Asia/Manila", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
};
/** The next open date at or after `offset` days whose weekday is `wd` (0 = Sunday). */
const nextWeekday = (wd: number, offset = 1) => {
  let o = offset;
  while (weekday(addDays(TODAY, o)) !== wd) o++;
  return o;
};

function chatPlans(saturday: number, friday: number, nextMon: number, nextWed: number): ChatPlan[] {
  const satLabel = dayLabel(saturday, 14 * 60).replace(/ at .*$/, "");
  const friLabel = dayLabel(friday, 10 * 60 + 30).replace(/ at .*$/, "");
  return [
    {
      name: "Andrea Mendoza", channel: "messenger", sender: "frontdesk@ismile.test",
      lines: [
        ["in", 62, "Hi! How much is dental cleaning? Do you have any available slots this Saturday?"],
        ["out", 61, "Hi Andrea! Thank you for reaching out to iSmile Dental Home. We'd be happy to assist you with your dental cleaning appointment. Would you prefer a morning or afternoon schedule?"],
        ["in", 57, "Afternoon, around 2 PM if possible."],
        ["out", 56, "Let me check the available appointments for Saturday. May I also confirm if this will be your first visit to our clinic?"],
        ["in", 52, "Yes, first time."],
        ["out", 50, `Welcome! ${satLabel} at 2:00 PM is available with Dr. Ana Reyes. Since it's your first visit, the dentist will do a quick check-up before the cleaning, so please allow about an hour. Shall I book it for you?`],
        ["in", 46, "Yes please!"],
        ["out", 44, `You're all set, Andrea! Dental cleaning on ${satLabel} at 2:00 PM with Dr. Ana Reyes. Our front desk will go over the cleaning fee with you when you arrive, and we'll send you a reminder the day before.`],
        ["in", 3, "Thank you so much! Is there parking near the clinic?"],
      ],
      draft: { status: "pending", reply: "You're welcome, Andrea! I'll ask our front desk to send you the parking details and directions to the clinic shortly. See you on Saturday!", summary: "First-time patient booked for cleaning on Saturday at 2:00 PM; now asking about parking", intent: "hours_location", nextStep: "none" },
    },
    {
      name: "Samantha Reyes", channel: "instagram", sender: "frontdesk2@ismile.test",
      lines: [
        ["in", 38, "Hello! I saw your post about braces. Do you offer monthly instalments?"],
        ["out", 37, "Hi Samantha! Thank you for your interest in our orthodontic services. Our team can discuss available payment arrangements during your initial consultation. Have you previously had braces or orthodontic treatment?"],
        ["in", 33, "No, this would be my first time."],
        ["out", 32, "Understood! Would you like us to help arrange an orthodontic consultation with one of our dentists?"],
        ["in", 7, "Yes please. Can I also ask about the payment terms before I come in? I want to plan my budget."],
      ],
      draft: { status: "pending", reply: `Of course! I'll ask our patient coordinator to message you about the payment options today. For the consultation, Dr. Paulo Villareal, our orthodontist, has openings on ${dayLabel(nextWeekday(4), 15 * 60)} or ${dayLabel(nextWeekday(6), 10 * 60)}. Which works better for you?`, summary: "First-time braces enquiry; wants payment terms before booking an orthodontic consultation", intent: "booking", nextStep: "handover", slotLabel: dayLabel(nextWeekday(4), 15 * 60), handover: true, handoverReason: "Asked about instalment terms. A coordinator should explain the payment options." },
    },
    {
      name: "Gabriel Villanueva", channel: "whatsapp", sender: "frontdesk@ismile.test",
      lines: [
        ["in", 130, "Good morning. Can I move my appointment tomorrow to Friday instead?"],
        ["out", 128, "Good morning, Gabriel! Certainly, I can assist you with your appointment request. Would you prefer a morning or afternoon schedule on Friday?"],
        ["in", 121, "Morning please."],
        ["out", 119, `${friLabel} has 9:00 AM and 10:30 AM available with Dr. Ana Reyes. Which one suits you?`],
        ["in", 115, "10:30 works for me."],
        ["out", 112, `Done! Your follow-up visit is now on ${friLabel} at 10:30 AM with Dr. Ana Reyes, and tomorrow's slot has been released. We'll send you a reminder the day before.`],
        ["in", 110, "Great, thank you!"],
        ["out", 108, "You're welcome, Gabriel! See you on Friday."],
      ],
      draft: { status: "used", reply: `Done! Your follow-up visit is now on ${friLabel} at 10:30 AM with Dr. Ana Reyes.`, summary: "Moved tomorrow's follow-up to Friday 10:30 AM at the patient's request", intent: "reschedule", nextStep: "reschedule", slotLabel: `${friLabel}, 10:30 AM` },
    },
    {
      name: "Maria Sofia Santos", channel: "viber", sender: "frontdesk2@ismile.test",
      lines: [
        ["in", 24, "Hi, I'm interested in teeth whitening. Do I need a consultation first?"],
        ["out", 22, "Hello! Thank you for contacting iSmile Dental Home. A dental assessment can help our dentist determine the most suitable whitening treatment for you. Would you like assistance arranging a consultation?"],
        ["in", 5, "Yes please. Do you have availability next week?"],
      ],
      draft: { status: "pending", reply: `Yes! Next week Dr. Ana Reyes has ${dayLabel(nextMon, 11 * 60)} or ${dayLabel(nextWed, 15 * 60)} open. The assessment takes about 30 minutes, and if your teeth are ready, whitening can be scheduled right after. Which time works for you?`, summary: "New patient asking about teeth whitening; ready to book an assessment next week", intent: "booking", nextStep: "book", slotLabel: dayLabel(nextMon, 11 * 60) },
    },
    {
      name: "Isabella Cruz", channel: "messenger", sender: "frontdesk@ismile.test",
      lines: [
        ["in", 15, "Hi, my wisdom tooth is swollen and really painful. It's hard to open my mouth. Can I be seen this week?"],
        ["in", 14, "I also have a slight fever since last night."],
      ],
      draft: { status: "pending", reply: "Hi Isabella, I'm sorry you're in pain. Swelling with fever needs a dentist's attention soon, so our team will call you within the next few minutes to arrange the earliest slot with Dr. Marco Bautista, our oral surgeon.", summary: "Painful swollen wisdom tooth with fever; needs an urgent visit", intent: "emergency", nextStep: "handover", handover: true, handoverReason: "Swelling with fever: a person should call and triage today." },
    },
    {
      name: "Daniel Navarro", channel: "instagram", sender: "frontdesk2@ismile.test",
      lines: [
        ["in", 1500, "How many visits do veneers take?"],
        ["out", 1490, "Hi Daniel! Porcelain veneers usually take two to three visits: a consultation and smile design, preparation and impressions, then fitting. Would you like to start with a consultation?"],
        ["in", 95, "Maybe. Can I see some before and after photos first?"],
      ],
      draft: { status: "pending", reply: "Sure! We'll send a few before-and-after cases from our dentists here shortly. If you'd like, we can also hold a consultation slot for you this week while you look them over.", summary: "Interested in veneers; asked for before-and-after photos", intent: "treatment_question", nextStep: "follow_up" },
    },
    {
      name: "Patricia Garcia", channel: "viber", sender: "frontdesk@ismile.test",
      lines: [
        ["out", 960, `Hi Patricia! This is a friendly reminder of your dental cleaning tomorrow, ${dayLabel(1, 9 * 60 + 30)}, with Dr. Ana Reyes. Reply YES to confirm or let us know if you need to reschedule.`],
        ["in", 930, "YES, see you tomorrow!"],
        ["out", 928, "Thank you, Patricia! See you tomorrow."],
      ],
      status: "done",
    },
    {
      name: "Miguel Torres", channel: "whatsapp", sender: "frontdesk2@ismile.test",
      lines: [
        ["in", 1700, "Do you do dental implants? I've been missing a back tooth for two years."],
        ["out", 1690, "Hi Miguel! Yes, Dr. Marco Bautista handles our implant cases. The first step is a consultation with a 3D scan to check the bone in that area. Would you like to book one?"],
        ["in", 1660, "Let me check my schedule first and get back to you."],
        ["out", 1000, "Hi Miguel, just checking in! Dr. Bautista still has a few consultation slots this week if you'd like one. No pressure, we're here whenever you're ready."],
        ["in", 40, "Thanks! Is Thursday afternoon still available?"],
      ],
      draft: { status: "pending", reply: `Yes! ${dayLabel(nextWeekday(4), 14 * 60)} is open with Dr. Marco Bautista. Shall I book it for you?`, summary: "Implant consultation enquiry; asking for Thursday afternoon", intent: "booking", nextStep: "book", slotLabel: dayLabel(nextWeekday(4), 14 * 60) },
    },
    {
      name: "Camille Bautista", channel: "sms", sender: "frontdesk@ismile.test",
      lines: [
        ["in", 2600, "Hi! My teeth feel a little sensitive since my cleaning on Saturday. Is that normal?"],
        ["out", 2585, "Hi Camille! Mild sensitivity for a few days after a cleaning is normal. Try a sensitivity toothpaste and avoid very cold drinks for now. If it lasts more than a week, message us and we'll have Dr. Reyes take a look."],
        ["in", 2570, "Okay, thank you so much!"],
      ],
      status: "done",
    },
    {
      name: "Nicole Fernandez", channel: "messenger", sender: "frontdesk2@ismile.test",
      lines: [
        ["in", 3100, "First dental visit for my 4-year-old. Do you have a kids' dentist?"],
        ["out", 3095, "Hi Nicole! Yes, Dr. Katrina Lim is our pediatric dentist, and she's very gentle with first-timers. The first visit is short and mostly about getting comfortable in the chair. Would you like to book?"],
        ["in", 3080, "Yes please, a weekday morning if possible."],
        ["out", 3070, "Booked! We'll send you a reminder the day before. Bringing a favourite toy helps a lot."],
      ],
      draft: { status: "used", reply: "Booked! We'll send you a reminder the day before.", summary: "Booked a first pediatric visit with Dr. Lim on a weekday morning", intent: "booking", nextStep: "book" },
      status: "done",
    },
    {
      name: "James Wilson", channel: "email", sender: "frontdesk@ismile.test",
      lines: [
        ["in", 4300, "Hello, I recently relocated to Manila for work. Do your dentists speak English, and can I book a general check-up?"],
        ["out", 4250, "Hi James, welcome to Manila! All our dentists speak English. We've booked a general check-up for you with Dr. Ana Reyes. Please bring any previous dental X-rays if you have them."],
        ["in", 4200, "Perfect, thank you. See you then."],
      ],
      status: "done",
    },
    {
      name: "Hannah Lim", channel: "instagram", sender: "frontdesk2@ismile.test",
      lines: [["in", 70, "Do you offer Invisalign-type aligners? I work in an office and prefer something less visible."]],
      draft: { status: "pending", reply: "Hi Hannah! Yes, we offer clear aligners. They're nearly invisible and removable, so they fit well with office work. Dr. Paulo Villareal can check if they suit your teeth during a consultation. Would you like to book one?", summary: "Asking about clear aligners for discreet treatment", intent: "treatment_question", nextStep: "book" },
    },
    {
      name: "Carlo Ramos", channel: "viber", sender: "frontdesk@ismile.test",
      lines: [
        ["out", 1440, "Hi Carlo! It's been two days since your wisdom tooth removal. How are you feeling? Any swelling or bleeding?"],
        ["in", 1400, "Much better now, the swelling is going down. Thanks for checking!"],
        ["out", 1395, "Glad to hear that! Keep up the warm salt-water rinses. See you at your check-up next week."],
      ],
      status: "done",
    },
    {
      name: "Bea Salazar", channel: "messenger", sender: "frontdesk2@ismile.test",
      lines: [
        ["in", 900, "My gums bleed when I brush. Do I need a deep cleaning?"],
        ["out", 895, "Hi Bea! Bleeding gums are often a sign of gum inflammation. The dentist will check your gums first and tell you whether a regular or deep cleaning is right for you. Would you like to book a check-up?"],
        ["in", 135, "Yes. Anything after 4 PM on a weekday?"],
      ],
      draft: { status: "pending", reply: `We have ${dayLabel(nextWeekday(3), 16 * 60 + 30)} open with Dr. Ana Reyes. Would that work?`, summary: "Bleeding gums; wants a weekday check-up after 4 PM", intent: "booking", nextStep: "book", slotLabel: dayLabel(nextWeekday(3), 16 * 60 + 30) },
    },
    // A long thread so the inbox's scrolling history and "Jump to latest" have something to work with.
    {
      name: "Carmela Ong", channel: "messenger", sender: "frontdesk2@ismile.test",
      lines: [
        ["in", 5800, "Hi! I'm a patient of Dr. Villareal. One of my brackets came loose this morning."],
        ["out", 5790, "Hi Carmela! Sorry to hear that. Is the bracket still attached to the wire, or did it come off completely?"],
        ["in", 5785, "It's still on the wire but it slides around."],
        ["out", 5780, "Thanks. That's not an emergency, but it can rub your cheek. You can cover it with a small piece of orthodontic wax for now. Do you still have the wax from your starter kit?"],
        ["in", 5770, "I think so, let me check."],
        ["in", 5760, "Found it. Okay, that feels better."],
        ["out", 5755, "Great! Dr. Villareal can re-bond it at a short visit. Would you like us to find you a slot this week?"],
        ["in", 5740, "Yes, but I can only come after work, around 5 PM."],
        ["out", 5735, "Noted. Let me check his evening schedule and get back to you shortly."],
        ["out", 5600, "Dr. Villareal has Thursday at 5:00 PM open for a quick re-bond. Shall I book it?"],
        ["in", 5590, "Thursday works. Please book it."],
        ["out", 5585, "Booked! Thursday at 5:00 PM with Dr. Paulo Villareal. Please avoid sticky or hard foods on that side until then."],
        ["in", 5580, "Will do, thank you!"],
        ["in", 2950, "Hi again. The re-bond went well, thanks. My teeth are a bit sore though. Is that normal?"],
        ["out", 2945, "Hi Carmela! Yes, mild soreness for two to three days after an adjustment is normal. Soft foods and a cold drink usually help."],
        ["in", 2940, "Okay. Can I take a pain reliever?"],
        ["out", 2930, "For medicine questions it's best to follow what Dr. Villareal advised at your visit. I'll ask him to confirm and message you back today."],
        ["out", 2700, "Dr. Villareal says an over-the-counter pain reliever you've taken safely before is fine, following the label. If the soreness lasts beyond a few days, let us know."],
        ["in", 2690, "Got it, thanks!"],
        ["in", 1460, "Quick question: my elastics keep snapping. Do you have extra packs?"],
        ["out", 1455, "We do! You can pick some up at the front desk any time during clinic hours, no appointment needed."],
        ["in", 1450, "Perfect. Are you open on Saturday?"],
        ["out", 1445, "Yes, we're open Saturday mornings. The front desk will have a pack ready under your name."],
        ["in", 1440, "Thank you so much!"],
        ["out", 1435, "You're welcome, Carmela!"],
        ["in", 40, "Hi! I picked up the elastics, thanks. When is my next adjustment due?"],
        ["out", 38, "Hi Carmela! Let me check your schedule. One moment."],
        ["in", 12, "Also, is it okay if my sister comes with me? She's thinking about braces too."],
      ],
      draft: { status: "pending", reply: "Of course, your sister is welcome to come along! Your next adjustment is due in about four weeks. Would you like me to book it with Dr. Villareal, and should I add a consultation for your sister at the same visit?", summary: "Existing braces patient asking about her next adjustment; sister may want a consultation", intent: "booking", nextStep: "book" },
    },
  ];
}

async function seedConversations(l: Lookups, leads: Awaited<ReturnType<typeof seedLeads>>, saturday: number, friday: number) {
  const nextMon = nextWeekday(1, 6 - weekday(TODAY) + 1);
  const nextWed = nextMon + 2;
  const owner = l.staff.get("admin@gmail.com")!;
  for (const c of chatPlans(saturday, friday, nextMon, nextWed)) {
    const lead = leads.get(c.name);
    const contactId = lead?.contactId ?? (await prisma.contact.findFirstOrThrow({ where: { clinicId: CLINIC_ID, fullName: c.name }, select: { id: true } })).id;
    const contact = await prisma.contact.update({ where: { id: contactId }, data: { preferredChannel: c.channel }, select: { phone: true, email: true } });
    const senderUserId = l.staff.get(c.sender)!;
    const messages = c.lines.map(([direction, minutesAgo, body]) => ({
      direction, body, sentAt: new Date(now.getTime() - minutesAgo * MINUTE), senderUserId: direction === "out" ? senderUserId : null, deliveryStatus: direction === "out" ? "simulated" : null, kind: "chat",
    }));
    const conversation = await prisma.conversation.create({
      data: {
        clinicId: CLINIC_ID, contactId, channel: c.channel, status: c.status ?? "open", assignedToId: senderUserId,
        externalRef: c.channel === "email" ? contact.email : contact.phone?.replace(/\D/g, ""),
        createdAt: messages[0].sentAt, lastMessageAt: messages[messages.length - 1].sentAt, messages: { create: messages },
      },
      select: { id: true },
    });
    if (c.draft) {
      const lastIn = [...messages].reverse().find((m) => m.direction === "in")!;
      await prisma.miaDraft.create({
        data: {
          clinicId: CLINIC_ID, conversationId: conversation.id, reply: c.draft.reply, summary: c.draft.summary, intent: c.draft.intent, nextStep: c.draft.nextStep,
          slotLabel: c.draft.slotLabel ?? null, handover: !!c.draft.handover, handoverReason: c.draft.handoverReason ?? null, status: c.draft.status,
          model: "claude-sonnet-5-5", inputTokens: 1800 + Math.floor(rand() * 900), outputTokens: 120 + Math.floor(rand() * 90), createdById: owner,
          createdAt: new Date(lastIn.sentAt.getTime() + 20_000), decidedAt: c.draft.status === "used" ? new Date(lastIn.sentAt.getTime() + 90_000) : null,
        },
      });
    }
  }
}

type PromisedSlot = [date: string, start: number, duration: number];

/** The showcase chats promise specific visits; these make the calendar agree with them. */
async function seedPromisedVisits(l: Lookups, leads: Awaited<ReturnType<typeof seedLeads>>, saturday: number, friday: number, reserved: PromisedSlot[]) {
  const ana = l.staff.get("dentist@ismile.test")!;
  for (const [date, start] of reserved) busy.set(`${ana}|${date}`, (busy.get(`${ana}|${date}`) ?? []).filter(([s]) => s !== start));
  const andrea = leads.get("Andrea Mendoza")!;
  // Replace the random consult the pipeline gave her with the slot the chat agreed.
  if (andrea.appointmentId) {
    await prisma.lead.update({ where: { id: andrea.leadId }, data: { appointmentId: null } });
    await prisma.appointment.delete({ where: { id: andrea.appointmentId } });
  }
  const promised = [
    await createAppointment(l, { patientId: andrea.patientId!, code: "PROPH", date: addDays(TODAY, saturday), start: 14 * 60, dentistEmail: "dentist@ismile.test", status: "confirmed", bookingSource: "lead", notes: "First visit. Booked through Facebook Messenger." }),
    await createAppointment(l, { patientId: leads.get("Gabriel Villanueva")!.patientId!, code: "DEF-FOLLOW-UP-CONSULTATION", date: addDays(TODAY, friday), start: 10 * 60 + 30, dentistEmail: "dentist@ismile.test", status: "confirmed", bookingSource: "phone", notes: `Moved from ${dayLabel(1, 0).replace(/ at .*$/, "")} at the patient's request (WhatsApp).` }),
    await createAppointment(l, { patientId: leads.get("Patricia Garcia")!.patientId!, code: "PROPH", date: addDays(TODAY, 1), start: 9 * 60 + 30, dentistEmail: "dentist@ismile.test", status: "confirmed", bookingSource: "front_desk", notes: "Confirmed by reply to the reminder." }),
  ];
  if (promised.some((a) => !a)) throw new Error("A slot promised in a showcase chat was already taken; change the seed number.");
  await prisma.lead.update({ where: { id: andrea.leadId }, data: { appointmentId: promised[0]!.id } });
}

async function main() {
  await wipeDemoRecords();
  await setupClinic();
  const l = await lookups();
  const saturday = nextWeekday(6);
  const friday = nextWeekday(5);
  // Hold the slots the showcase chats promise before random visits fill Dr. Reyes's days.
  const reserved: PromisedSlot[] = [[addDays(TODAY, saturday), 14 * 60, 60], [addDays(TODAY, friday), 10 * 60 + 30, 30], [addDays(TODAY, 1), 9 * 60 + 30, 60]];
  for (const [date, start, duration] of reserved) freeSlot(l.staff.get("dentist@ismile.test")!, date, duration, start);
  const leads = await seedLeads(l);
  patientDays.add(`${leads.get("Patricia Garcia")!.patientId}|${addDays(TODAY, 1)}`);
  patientDays.add(`${leads.get("Gabriel Villanueva")!.patientId}|${addDays(TODAY, friday)}`);
  patientDays.add(`${leads.get("Andrea Mendoza")!.patientId}|${addDays(TODAY, saturday)}`);
  // Every lead that reached a consult is a patient already; add the clinic's existing patients.
  const regulars = [];
  for (const name of PATIENT_PEOPLE) regulars.push(await createPatient(l, name, daysAgo(150 + Math.floor(rand() * 450))));
  const leadPatients = [...leads.values()].flatMap((v) => (v.patientId ? [v.patientId] : []));
  const visits = await seedVisits(l, regulars, [...regulars, ...regulars, ...leadPatients]);
  await seedConversations(l, leads, saturday, friday);
  await seedPromisedVisits(l, leads, saturday, friday, reserved);
  const owner = await prisma.user.findFirstOrThrow({ where: { clinicId: CLINIC_ID, email: "admin@gmail.com" }, select: { id: true, fullName: true } });
  const notices = await seedNotifications(prisma, CLINIC_ID, { id: owner.id, name: owner.fullName });
  const counts = await Promise.all([prisma.lead.count({ where: { clinicId: CLINIC_ID } }), prisma.patient.count({ where: { clinicId: CLINIC_ID } }), prisma.appointment.count({ where: { clinicId: CLINIC_ID } }), prisma.conversation.count({ where: { clinicId: CLINIC_ID } })]);
  console.log(`Demo clinic "${CLINIC_NAME}" in ${database}: ${counts[0]} leads, ${counts[1]} patients, ${counts[2]} appointments (${visits} general visits), ${counts[3]} conversations, ${notices} notifications.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
