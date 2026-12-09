/**
 * Development seed: permissions, the system roles and their templates, one
 * clinic, the owner and demo staff accounts, three more dentists, ten patients and leads, inbox conversations,
 * notifications that follow from those leads and chats, and the price list.
 * No appointments or billing records: the calendar and billing start empty. Run with `npm run db:seed`.
 * Safe to re-run. Refuses to run in production.
 */
import { config } from "dotenv";
import { hash } from "@node-rs/argon2";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../src/generated/prisma/client";
import { DEMO_ACCOUNT, DEMO_STAFF, demoStaffFor } from "../src/features/auth/demo-credentials";
import { WEEKDAYS } from "../src/features/settings/settings.schema";
import { DEFAULT_SIGN_IN_RULES } from "../src/features/settings/settings.types";
import { DEFAULT_PRICE_LIST } from "../src/features/catalog/default-price-list";
import { syncCatalogDefaults } from "./catalog-defaults";
import { seedAccessModel } from "./seed-access";
import { seedNotifications } from "./seed-notifications";

// Single .env at the repository root.
config({ path: "../.env" });

if (process.env.NODE_ENV === "production") {
  throw new Error("Refusing to seed a production database.");
}

const url = new URL(process.env.DATABASE_URL ?? "");
const prisma = new PrismaClient({
  adapter: new PrismaMariaDb({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.slice(1),
    connectionLimit: 2,
  }),
});

const CLINIC_ID = "00000000-0000-4000-8000-000000000001";

const SEED_DENTISTS = [
  { name: "Dr. Paulo Villareal", jobTitle: "Orthodontist" },
  { name: "Dr. Katrina Lim", jobTitle: "Pediatric dentist" },
  { name: "Dr. Marco Bautista", jobTitle: "Oral surgeon" },
];

/** Three dentists besides the demo one, sharing the demo password; codes continue from DR-001. */
async function seedDentists(clinicId: string, passwordHash: string, dentistRoleId: string) {
  for (const [i, d] of SEED_DENTISTS.entries()) {
    const n = i + 2;
    const email = `dentist${n}@ismile.test`;
    const user = await prisma.user.upsert({
      where: { clinicId_email: { clinicId, email } },
      update: {},
      create: { clinicId, email, fullName: d.name, jobTitle: d.jobTitle, staffCode: `DR-${String(n).padStart(3, "0")}`, status: "active", passwordHash },
      select: { id: true },
    });
    await prisma.userRole.upsert({ where: { userId_roleId: { userId: user.id, roleId: dentistRoleId } }, update: {}, create: { userId: user.id, roleId: dentistRoleId } });
  }
}

/** Every DENTIST-role account gets the bookable clinical profile the role implies; existing profiles are kept. */
async function seedProviderProfiles(clinicId: string) {
  const dentists = await prisma.user.findMany({ where: { clinicId, userRoles: { some: { role: { code: "DENTIST" } } } }, select: { id: true } });
  await prisma.dentistProfile.createMany({ data: dentists.map((d) => ({ userId: d.id, clinicId, bookable: true, practiceAreas: [] })), skipDuplicates: true });
}

/** Active dentists, demo dentist first, used to spread patients across them. */
async function dentistIds(clinicId: string) {
  const dentists = await prisma.user.findMany({
    where: { clinicId, status: "active", userRoles: { some: { role: { code: "DENTIST" } } } },
    select: { id: true },
    orderBy: { staffCode: "asc" },
  });
  return dentists.map((d) => d.id);
}

const SEED_PATIENTS: { fullName: string; phone: string; email?: string; dob: string; sex: "female" | "male"; medicalAlerts?: string }[] = [
  { fullName: "Maria Lopez", phone: "+1555010001", dob: "1988-04-12", sex: "female", medicalAlerts: "Penicillin allergy" },
  { fullName: "John Smith", phone: "+1555010002", dob: "1979-09-30", sex: "male" },
  { fullName: "Aiko Tanaka", phone: "+1555010003", dob: "1995-01-22", sex: "female" },
  { fullName: "Rafael Domingo", phone: "+63 917 555 0101", email: "rafael.domingo@example.com", dob: "1990-06-05", sex: "male", medicalAlerts: "Hypertension" },
  { fullName: "Angela Reyes", phone: "+63 918 555 0102", email: "angela.reyes@example.com", dob: "2001-11-17", sex: "female" },
  { fullName: "Benjamin Tan", phone: "+63 919 555 0103", dob: "2012-03-08", sex: "male" },
  { fullName: "Christine Ocampo", phone: "+63 920 555 0104", email: "c.ocampo@example.com", dob: "1984-08-21", sex: "female", medicalAlerts: "Latex allergy" },
  { fullName: "Daniel Herrera", phone: "+63 921 555 0105", dob: "1972-12-02", sex: "male", medicalAlerts: "Diabetic, on metformin" },
  { fullName: "Erika Manalo", phone: "+63 922 555 0106", email: "erika.manalo@example.com", dob: "1998-07-14", sex: "female" },
  { fullName: "Francis Yap", phone: "+63 923 555 0107", dob: "1966-02-27", sex: "male", medicalAlerts: "On blood thinners" },
];

/** Ten patients spread across the dentists; existing patient numbers are left as they are. */
async function seedPatients(clinicId: string) {
  const dentists = await dentistIds(clinicId);
  for (const [i, s] of SEED_PATIENTS.entries()) {
    const patientNo = `P-${String(i + 1).padStart(4, "0")}`;
    if (await prisma.patient.findUnique({ where: { clinicId_patientNo: { clinicId, patientNo } }, select: { id: true } })) continue;
    const contact = await prisma.contact.create({
      data: { clinicId, contactType: "patient", fullName: s.fullName, phone: s.phone, email: s.email },
      select: { id: true },
    });
    await prisma.patient.create({
      data: { clinicId, contactId: contact.id, patientNo, dob: new Date(s.dob), sex: s.sex, medicalAlerts: s.medicalAlerts, primaryDentistId: dentists[i % dentists.length] },
    });
  }
}

/** Opening hours Mon–Sat 09:00–18:00 when the clinic profile has none yet. */
async function seedClinicHours(clinicId: string) {
  const clinic = await prisma.clinic.findUniqueOrThrow({ where: { id: clinicId }, select: { settings: true } });
  const settings = (clinic.settings ?? {}) as Record<string, unknown>;
  if (settings.profile) return;
  const hours = WEEKDAYS.map((day) => ({ day, closed: day === "Sun", open: "09:00", close: "18:00" }));
  await prisma.clinic.update({ where: { id: clinicId }, data: { settings: { ...settings, profile: { tagline: "", phone: "", address: "", hours } } } });
}

const HMOS = ["Intellicare", "Maxicare", "MediCard", "PhilCare"];

async function seedPriceList(clinicId: string) {
  for (const { code, ...data } of DEFAULT_PRICE_LIST) {
    await prisma.service.upsert({ where: { clinicId_code: { clinicId, code } }, update: {}, create: { clinicId, code, ...data } });
  }
}

async function seedHmos(clinicId: string) {
  if ((await prisma.payer.count({ where: { clinicId, payerType: "hmo" } })) > 0) return;
  await prisma.payer.createMany({ data: HMOS.map((name) => ({ clinicId, name, payerType: "hmo" })) });
}

async function seedStaff(clinicId: string, passwordHash: string, roleIds: Awaited<ReturnType<typeof seedAccessModel>>) {
  for (const staff of DEMO_STAFF) {
    // Invited staff have not set a password yet, so they cannot sign in.
    const staffPassword = staff.status === "invited" ? null : passwordHash;
    const user = await prisma.user.upsert({
      where: { clinicId_email: { clinicId, email: staff.email } },
      update: { passwordHash: staffPassword, status: staff.status },
      create: { clinicId, email: staff.email, fullName: staff.name, staffCode: staff.staffCode, status: staff.status, passwordHash: staffPassword },
      select: { id: true },
    });
    const roleId = roleIds.get(staff.role)!;
    await prisma.userRole.upsert({ where: { userId_roleId: { userId: user.id, roleId } }, update: {}, create: { userId: user.id, roleId } });
  }
}

const LEAD_SOURCES = ["Facebook", "Instagram", "Google", "TikTok", "Website", "Messenger", "Viber", "WhatsApp", "Phone call", "Walk-in", "Referral"];

async function seedLeadSources(clinicId: string) {
  await prisma.leadSource.createMany({ data: LEAD_SOURCES.map((name) => ({ clinicId, name })), skipDuplicates: true });
}

/** Ten open leads across the pipeline; a lead whose contact already exists is skipped. */
async function seedLeads(clinicId: string) {
  const frontDesk = await prisma.user.findFirst({ where: { clinicId, email: demoStaffFor("FRONT_DESK").email }, select: { id: true } });
  const source = async (name: string) => (await prisma.leadSource.findFirst({ where: { clinicId, name }, select: { id: true } }))?.id;
  const service = async (code: string) => (await prisma.service.findFirst({ where: { clinicId, code }, select: { id: true } }))?.id;
  const hour = 3_600_000;
  const samples = [
    { name: "Carla Mendoza", phone: "+63 917 555 0301", src: "Facebook", svc: "ALN", stage: "new", hot: true, msg: "Hi! How much are clear aligners? Do you have installment?" },
    { name: "Paolo Garcia", phone: "+63 918 555 0302", src: "Instagram", svc: "WHT", stage: "new", hot: false, msg: "Interested in whitening before my wedding next month." },
    { name: "Liza Bautista", phone: "+63 919 555 0303", src: "Google", svc: "PROPH", stage: "assigned", hot: false, msg: "Can I book a cleaning this Saturday?" },
    { name: "Mark Villanueva", phone: "+63 920 555 0304", src: "TikTok", svc: "OCON", stage: "follow_up", hot: false, msg: "My son needs braces. What's the process?" },
    { name: "Grace Lim", phone: "+63 921 555 0305", src: "Referral", svc: "VEN", stage: "plan_sent", hot: true, msg: "Referred by my sister. Interested in veneers." },
    { name: "Jerome Santiago", phone: "+63 922 555 0306", src: "Messenger", svc: "EMER", stage: "new", hot: true, msg: "Tooth ache since last night, can I be seen today?" },
    { name: "Kristine Valdez", phone: "+63 923 555 0307", src: "Website", svc: "PROPH", stage: "assigned", hot: false, msg: "Do you accept Maxicare for cleaning?" },
    { name: "Nathan Cruz", phone: "+63 924 555 0308", src: "WhatsApp", svc: "RCT", stage: "follow_up", hot: false, msg: "Another clinic said I need a root canal. How much is it with you?" },
    { name: "Patricia Morales", phone: "+63 925 555 0309", src: "Walk-in", svc: "PFM", stage: "plan_sent", hot: false, msg: "Asked for a quote on two crowns." },
    { name: "Samuel Ramos", phone: "+63 926 555 0310", src: "Phone call", svc: "SXT", stage: "assigned", hot: false, msg: "Wisdom tooth removal, has panoramic X-ray already." },
  ];
  for (const s of samples) {
    if (await prisma.contact.findFirst({ where: { clinicId, contactType: "lead", fullName: s.name }, select: { id: true } })) continue;
    const contact = await prisma.contact.create({ data: { clinicId, contactType: "lead", fullName: s.name, phone: s.phone, preferredChannel: "viber" }, select: { id: true } });
    const assigned = s.stage !== "new" && frontDesk;
    const serviceId = await service(s.svc);
    await prisma.lead.create({
      data: {
        clinicId,
        contactId: contact.id,
        sourceId: await source(s.src),
        services: serviceId ? { create: { serviceId, position: 0 } } : undefined,
        interestedServiceId: serviceId,
        stage: s.stage,
        hot: s.hot,
        message: s.msg,
        assignedToId: assigned ? frontDesk.id : null,
        nextActionAt: assigned ? new Date(Date.now() + 2 * hour) : null,
        leadActivities: { create: { activityType: "created", content: `Lead came in from ${s.src}` } },
      },
    });
  }
}

type SeedMessage = [direction: "in" | "out", minutesAgo: number, body: string];

const SEED_CONVERSATIONS: { name: string; channel: string; messages: SeedMessage[] }[] = [
  {
    name: "Carla Mendoza",
    channel: "viber",
    messages: [
      ["in", 95, "Hi! How much are clear aligners? Do you have installment?"],
      ["out", 80, "Hi Carla! Clear aligners start at ₱120,000, and yes, we offer 0% installment for up to 12 months. Would you like to book a free consultation?"],
      ["in", 12, "Yes please. Are you open this Saturday afternoon?"],
    ],
  },
  {
    name: "Paolo Garcia",
    channel: "instagram",
    messages: [
      ["in", 300, "Interested in whitening before my wedding next month."],
      ["out", 290, "Congratulations, Paolo! In-clinic whitening takes about an hour and is ₱8,000. We'd suggest booking at least 2 weeks before the wedding."],
      ["in", 35, "Great. Does it hurt? I have sensitive teeth."],
    ],
  },
  {
    name: "Liza Bautista",
    channel: "viber",
    messages: [
      ["in", 1500, "Can I book a cleaning this Saturday?"],
      ["out", 1480, "Hi Liza! We have 10:00 AM or 2:30 PM open this Saturday with Dr. Reyes. Which works for you?"],
      ["in", 1460, "10 AM please."],
      ["out", 1450, "You're booked for Saturday, 10:00 AM. See you!"],
    ],
  },
  {
    name: "Mark Villanueva",
    channel: "messenger",
    messages: [
      ["in", 2900, "My son needs braces. What's the process?"],
      ["out", 2880, "Hi Mark! It starts with an orthodontic consultation and X-ray so the dentist can plan the treatment. How old is your son?"],
      ["in", 2870, "He's 13."],
      ["out", 2860, "Thanks! 13 is a good age to start. I'll call you this afternoon to set the consultation."],
    ],
  },
  {
    name: "Maria Lopez",
    channel: "sms",
    messages: [
      ["in", 600, "Hi, can I move my appointment to next week? Something came up."],
      ["out", 590, "No problem, Maria. Would Tuesday at 3:00 PM work?"],
      ["in", 585, "Tuesday 3 PM is perfect, thank you."],
      ["out", 580, "Done! See you Tuesday at 3:00 PM."],
    ],
  },
  {
    name: "John Smith",
    channel: "whatsapp",
    messages: [
      ["in", 4400, "Can you send me the receipt for my last visit? I need it for my HMO."],
      ["out", 4380, "Sure, John. We'll email the official receipt today."],
    ],
  },
  {
    name: "Aiko Tanaka",
    channel: "viber",
    messages: [["in", 50, "Hello, my teeth feel a bit sensitive since the cleaning. Is that normal?"]],
  },
];

/** A few inbox threads on the seeded contacts, some still waiting for a reply. Outgoing ones are marked simulated, as no platform is connected. */
async function seedConversations(clinicId: string) {
  if ((await prisma.conversation.count({ where: { clinicId } })) > 0) return;
  const frontDesk = await prisma.user.findFirst({ where: { clinicId, email: demoStaffFor("FRONT_DESK").email }, select: { id: true } });
  const minute = 60_000;
  for (const c of SEED_CONVERSATIONS) {
    const contact = await prisma.contact.findFirst({ where: { clinicId, fullName: c.name }, select: { id: true, phone: true } });
    if (!contact) continue;
    const digits = contact.phone?.replace(/\D/g, "") ?? "";
    const messages = c.messages.map(([direction, minutesAgo, body]) => ({
      direction,
      body,
      sentAt: new Date(Date.now() - minutesAgo * minute),
      senderUserId: direction === "out" ? (frontDesk?.id ?? null) : null,
      deliveryStatus: direction === "out" ? "simulated" : null,
      kind: "chat",
    }));
    await prisma.conversation.create({
      data: {
        clinicId,
        contactId: contact.id,
        channel: c.channel,
        externalRef: digits.length >= 7 ? digits : null,
        assignedToId: frontDesk?.id ?? null,
        lastMessageAt: messages[messages.length - 1].sentAt,
        messages: { create: messages },
      },
    });
  }
}

async function main() {
  const passwordHash = await hash(DEMO_ACCOUNT.password, { memoryCost: 19_456, timeCost: 2, parallelism: 1 });
  const roleIds = await seedAccessModel(prisma);

  const clinic = await prisma.clinic.upsert({
    where: { id: CLINIC_ID },
    update: {},
    create: { id: CLINIC_ID, name: "iSmile Downtown", settings: { signIn: DEFAULT_SIGN_IN_RULES } },
    select: { id: true, name: true },
  });

  // Update keeps the stored password in sync when the seed is re-run.
  const owner = await prisma.user.upsert({
    where: { clinicId_email: { clinicId: clinic.id, email: DEMO_ACCOUNT.email } },
    update: { passwordHash, status: "active" },
    create: {
      clinicId: clinic.id,
      email: DEMO_ACCOUNT.email,
      fullName: DEMO_ACCOUNT.name,
      staffCode: "OW-001",
      status: "active",
      passwordHash,
    },
    select: { id: true },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: owner.id, roleId: roleIds.get("OWNER")! } },
    update: {},
    create: { userId: owner.id, roleId: roleIds.get("OWNER")! },
  });

  await seedClinicHours(clinic.id);
  await seedHmos(clinic.id);
  await seedPriceList(clinic.id);
  await syncCatalogDefaults(prisma, clinic.id);
  await seedStaff(clinic.id, passwordHash, roleIds);
  await seedDentists(clinic.id, passwordHash, roleIds.get("DENTIST")!);
  await seedProviderProfiles(clinic.id);
  await seedPatients(clinic.id);
  await seedLeadSources(clinic.id);
  await seedLeads(clinic.id);
  await seedConversations(clinic.id);
  const notices = await seedNotifications(prisma, clinic.id, { id: owner.id, name: DEMO_ACCOUNT.name });
  console.log(`Seeded ${notices} new notifications.`);
  console.log(`Seeded clinic "${clinic.name}", ${roleIds.size} roles, owner ${DEMO_ACCOUNT.email}.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
