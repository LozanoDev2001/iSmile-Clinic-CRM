// Adds fictional Messaging conversations to any non-production database without touching existing records; --remove deletes only these.
// Run from backend/: DATABASE_URL=... npx tsx ../scripts/demo/seed-sample-conversations.ts [--remove]
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../../backend/src/generated/prisma/client";

if (process.env.NODE_ENV === "production") throw new Error("Refusing to add sample conversations in production.");
const url = new URL(process.env.DATABASE_URL ?? "");
const prisma = new PrismaClient({
  adapter: new PrismaMariaDb({ host: url.hostname, port: Number(url.port || 3306), user: decodeURIComponent(url.username), password: decodeURIComponent(url.password), database: url.pathname.slice(1), connectionLimit: 2 }),
});

const CLINIC_ID = "00000000-0000-4000-8000-000000000001";
// Every sample contact's email ends with this, which is how --remove finds them.
const MARKER_DOMAIN = "@sample.ismile.test";
const MINUTE = 60_000;

type Line = [direction: "in" | "out", minutesAgo: number, body: string];
interface Sample {
  name: string;
  phone: string;
  channel: "messenger" | "viber" | "whatsapp" | "instagram" | "sms" | "email";
  sender: string;
  lines: Line[];
  status?: "open" | "done";
  draft?: { reply: string; summary: string; intent: string; nextStep: string; handover?: string; decision?: "used" | "dismissed" };
}

const SAMPLES: Sample[] = [
  {
    name: "Jasmine Aquino", phone: "+63 917 555 0811", channel: "messenger", sender: "frontdesk@ismile.test",
    lines: [
      ["in", 55, "Hi! Do you have slots for a dental cleaning this Saturday?"],
      ["out", 52, "Hi Jasmine! Thanks for messaging iSmile. Would you prefer a morning or afternoon visit?"],
      ["in", 48, "Morning please, around 10."],
      ["out", 45, "Noted! Is this your first visit with us?"],
      ["in", 6, "Yes, first time. Is there parking nearby?"],
    ],
    draft: { reply: "Welcome, Jasmine! Our front desk will send you the parking details and directions shortly, and confirm your Saturday morning cleaning.", summary: "First-time patient wants a Saturday 10 AM cleaning; asking about parking", intent: "booking", nextStep: "book" },
  },
  {
    name: "Ramon Dizon", phone: "+63 918 555 0812", channel: "viber", sender: "frontdesk2@ismile.test",
    lines: [
      ["in", 140, "Good afternoon. My tooth is sensitive to cold drinks. Should I have it checked?"],
      ["out", 135, "Good afternoon, Ramon! Sensitivity is worth a check-up so the dentist can find the cause. Would you like to book one this week?"],
      ["in", 20, "Yes, any time after 3 PM on weekdays."],
    ],
    draft: { reply: "We can do a weekday check-up after 3 PM. Our front desk will message you the available times today so you can pick one.", summary: "Cold sensitivity; wants a weekday check-up after 3 PM", intent: "booking", nextStep: "book" },
  },
  {
    name: "Kristine Valdez", phone: "+63 919 555 0813", channel: "whatsapp", sender: "frontdesk@ismile.test",
    lines: [
      ["in", 300, "Hello, can I move my appointment tomorrow to next week?"],
      ["out", 296, "Hello Kristine! Of course. Which day next week works best for you?"],
      ["in", 290, "Tuesday or Wednesday morning."],
      ["out", 286, "We'll check those mornings and confirm the new time with you shortly."],
      ["in", 280, "Thank you!"],
    ],
  },
  {
    name: "Paolo Mercado", phone: "+63 920 555 0814", channel: "instagram", sender: "frontdesk2@ismile.test",
    lines: [
      ["in", 15, "Hi, my wisdom tooth is swollen and painful. Can I be seen soon?"],
      ["in", 14, "It's hard to open my mouth."],
    ],
    draft: { reply: "Sorry you're in pain, Paolo. Our team will call you in the next few minutes to arrange the earliest slot.", summary: "Swollen, painful wisdom tooth; needs an urgent visit", intent: "emergency", nextStep: "handover", handover: "Swelling and limited mouth opening: a person should call and triage today." },
  },
  {
    name: "Elaine Soriano", phone: "+63 921 555 0815", channel: "sms", sender: "frontdesk@ismile.test",
    lines: [
      ["out", 1500, "Hi Elaine, this is iSmile Dental Home reminding you of your check-up tomorrow at 9:30 AM. Reply YES to confirm."],
      ["in", 1460, "YES"],
      ["out", 1455, "Thank you, Elaine! See you tomorrow."],
    ],
    status: "done",
  },
  {
    name: "Mark Anthony Reyes", phone: "+63 922 555 0816", channel: "email", sender: "frontdesk2@ismile.test",
    lines: [
      ["in", 2900, "Hello, I'd like to ask if your clinic accepts walk-in patients for consultations."],
      ["out", 2850, "Hi Mark, thanks for reaching out! We accept walk-ins when a dentist is free, but booking ahead guarantees your slot. Would you like us to book you in?"],
      ["in", 200, "Yes please, sometime next week."],
    ],
    draft: { reply: "Great! Our front desk will email you next week's available consultation times so you can choose one.", summary: "Wants to book a consultation next week", intent: "booking", nextStep: "book" },
  },
  {
    name: "Grace Lacson", phone: "+63 923 555 0817", channel: "messenger", sender: "frontdesk@ismile.test",
    lines: [
      ["in", 4300, "Do you have a dentist for kids? My son is 5."],
      ["out", 4290, "Hi Grace! Yes, Dr. Katrina Lim is our pediatric dentist. Would you like to book his first visit?"],
      ["in", 4280, "Yes, a Saturday if possible."],
      ["out", 4270, "Booked for Saturday morning! Bringing a favourite toy helps first-timers feel at ease."],
    ],
    status: "done",
  },
  {
    name: "Joshua Tan", phone: "+63 924 555 0818", channel: "viber", sender: "frontdesk2@ismile.test",
    lines: [
      ["in", 75, "Hi, do you offer clear aligners?"],
      ["out", 72, "Hi Joshua! Yes, we do. Dr. Paulo Villareal can check if they suit your teeth at a consultation."],
      ["in", 9, "Okay. How long is the consultation?"],
    ],
    draft: { reply: "The consultation takes about 30 to 45 minutes, including a check of your bite and photos. Would you like to book one?", summary: "Interested in clear aligners; asking how long the consultation takes", intent: "treatment_question", nextStep: "book" },
  },
  {
    name: "Bianca Fernandez", phone: "+63 925 555 0819", channel: "messenger", sender: "frontdesk2@ismile.test",
    lines: [
      ["in", 5800, "Hi! I'm a patient of Dr. Villareal. One of my brackets came loose this morning."],
      ["out", 5790, "Hi Bianca! Sorry to hear that. Is the bracket still attached to the wire?"],
      ["in", 5785, "It's still on the wire but it slides around."],
      ["out", 5780, "That's not an emergency, but it can rub your cheek. You can cover it with orthodontic wax for now. Do you still have some from your starter kit?"],
      ["in", 5770, "Let me check."],
      ["in", 5760, "Found it. That feels better."],
      ["out", 5755, "Great! Dr. Villareal can re-bond it at a short visit. Would you like a slot this week?"],
      ["in", 5740, "Yes, but only after work, around 5 PM."],
      ["out", 5735, "Noted. Let me check his evening schedule."],
      ["out", 5600, "Dr. Villareal has Thursday at 5:00 PM open for a quick re-bond. Shall I book it?"],
      ["in", 5590, "Thursday works. Please book it."],
      ["out", 5585, "Booked! Please avoid sticky or hard foods on that side until then."],
      ["in", 5580, "Will do, thank you!"],
      ["in", 2950, "Hi again. The re-bond went well. My teeth are a bit sore though. Is that normal?"],
      ["out", 2945, "Yes, mild soreness for two to three days after an adjustment is normal. Soft foods and a cold drink usually help."],
      ["in", 2940, "Okay, thanks!"],
      ["in", 1460, "Quick question: my elastics keep snapping. Do you have extra packs?"],
      ["out", 1455, "We do! You can pick some up at the front desk during clinic hours, no appointment needed."],
      ["in", 1450, "Perfect. Are you open on Saturday?"],
      ["out", 1445, "Yes, Saturday mornings. The front desk will have a pack ready under your name."],
      ["in", 1440, "Thank you so much!"],
      ["out", 1435, "You're welcome, Bianca!"],
      ["in", 40, "Hi! I picked up the elastics. When is my next adjustment due?"],
      ["out", 38, "Hi Bianca! Let me check your schedule. One moment."],
      ["in", 12, "Also, can my sister come with me? She's thinking about braces too."],
    ],
    draft: { reply: "Of course, your sister is welcome! Your next adjustment is due in about four weeks. Would you like me to book it, and add a consultation for your sister at the same visit?", summary: "Braces patient asking about her next adjustment; sister may want a consultation", intent: "booking", nextStep: "book" },
  },
  {
    name: "Leo Castillo", phone: "+63 926 555 0820", channel: "whatsapp", sender: "frontdesk@ismile.test",
    lines: [
      ["out", 1440, "Hi Leo! It's been two days since your extraction. How are you feeling?"],
      ["in", 1400, "Much better, the swelling is going down. Thanks for checking!"],
      ["out", 1395, "Glad to hear it! Keep up the warm salt-water rinses. See you at your check-up next week."],
    ],
    status: "done",
  },
  {
    name: "Camille Navarro", phone: "+63 927 555 0821", channel: "messenger", sender: "frontdesk@ismile.test",
    lines: [
      ["in", 24500, "Hi! Can I book a cleaning for next Monday morning?"],
      ["out", 24490, "Booked! Monday at 9:00 AM with Dr. Ana Reyes. See you then, Camille!"],
    ],
    status: "done",
    draft: { reply: "Booked! Monday at 9:00 AM with Dr. Ana Reyes. See you then, Camille!", summary: "Booked a Monday morning cleaning", intent: "booking", nextStep: "book", decision: "used" },
  },
  {
    name: "Rafael Gutierrez", phone: "+63 928 555 0822", channel: "viber", sender: "frontdesk2@ismile.test",
    lines: [
      ["in", 21000, "Good morning. I can't make it on Thursday. Can we move my check-up?"],
      ["out", 20990, "Good morning, Rafael! Moved to Saturday at 10:30 AM. We'll send a reminder the day before."],
    ],
    status: "done",
    draft: { reply: "Good morning, Rafael! Moved to Saturday at 10:30 AM. We'll send a reminder the day before.", summary: "Moved Thursday check-up to Saturday 10:30 AM", intent: "reschedule", nextStep: "reschedule", decision: "used" },
  },
  {
    name: "Andrea Ocampo", phone: "+63 929 555 0823", channel: "whatsapp", sender: "frontdesk@ismile.test",
    lines: [
      ["in", 17300, "Hi, what time do you open on Sundays?"],
      ["out", 17290, "Hi Andrea! We're closed on Sundays, but open Saturday from 9 AM to 3 PM."],
    ],
    status: "done",
    draft: { reply: "Hi Andrea! We're closed on Sundays, but open Saturday from 9 AM to 3 PM.", summary: "Asked about Sunday hours", intent: "hours_location", nextStep: "none", decision: "used" },
  },
  {
    name: "Miguel Santos", phone: "+63 930 555 0824", channel: "instagram", sender: "frontdesk2@ismile.test",
    lines: [
      ["in", 14200, "Hello! I'd like to book a whitening consultation for my wife and me."],
      ["out", 14190, "Hello Miguel! We've booked you both for Wednesday at 4:00 PM with Dr. Ana Reyes."],
    ],
    status: "done",
    draft: { reply: "Hello Miguel! We've booked you both for Wednesday at 4:00 PM with Dr. Ana Reyes.", summary: "Booked two whitening consultations for a couple", intent: "booking", nextStep: "book", decision: "used" },
  },
  {
    name: "Patricia Lim", phone: "+63 931 555 0825", channel: "sms", sender: "frontdesk@ismile.test",
    lines: [
      ["in", 11500, "I need to cancel tomorrow's appointment, sorry."],
      ["out", 11480, "No problem, Patricia. It's cancelled. Just message us when you'd like to rebook."],
    ],
    status: "done",
    draft: { reply: "Noted, Patricia. Would you like to move it to another day this week instead?", summary: "Patient cancelled tomorrow's appointment", intent: "cancellation", nextStep: "reschedule", decision: "dismissed" },
  },
  {
    name: "Daniel Bautista", phone: "+63 932 555 0826", channel: "messenger", sender: "frontdesk2@ismile.test",
    lines: [
      ["in", 8600, "My filling fell out while eating. It doesn't hurt but there's a gap."],
      ["out", 8590, "Thanks for letting us know, Daniel. Our front desk will call you shortly to find the earliest slot."],
    ],
    status: "done",
    draft: { reply: "Thanks for letting us know, Daniel. Our front desk will call you shortly to find the earliest slot.", summary: "Lost filling, no pain; needs a repair visit soon", intent: "emergency", nextStep: "handover", handover: "Lost filling: a person should call and book the earliest repair slot.", decision: "used" },
  },
  {
    name: "Sofia Ramirez", phone: "+63 933 555 0827", channel: "email", sender: "frontdesk@ismile.test",
    lines: [
      ["in", 5200, "Hello, is it safe to have a cleaning while pregnant?"],
      ["out", 5150, "Hi Sofia! Yes, cleanings are safe and recommended during pregnancy. Please let the dentist know how far along you are. Shall we book one?"],
      ["in", 5100, "Yes, next week please."],
      ["out", 5090, "Booked for next Tuesday at 11:00 AM with Dr. Ana Reyes."],
    ],
    status: "done",
    draft: { reply: "Booked for next Tuesday at 11:00 AM with Dr. Ana Reyes.", summary: "Pregnant patient booked a routine cleaning", intent: "booking", nextStep: "book", decision: "used" },
  },
  {
    name: "Nathan Cruz", phone: "+63 934 555 0828", channel: "viber", sender: "frontdesk2@ismile.test",
    lines: [
      ["in", 2600, "I waited 40 minutes past my appointment time yesterday. Not happy."],
      ["out", 2580, "We're very sorry, Nathan. Our clinic manager will call you today to make it right."],
    ],
    status: "done",
    draft: { reply: "We're very sorry, Nathan. Our clinic manager will call you today to make it right.", summary: "Complaint about a long wait yesterday", intent: "complaint", nextStep: "handover", handover: "Complaint about waiting time: the clinic manager should call.", decision: "used" },
  },
];

const emailOf = (name: string) => `${name.toLowerCase().replace(/[^a-z]+/g, ".")}${MARKER_DOMAIN}`;

async function remove() {
  const contacts = await prisma.contact.findMany({ where: { clinicId: CLINIC_ID, email: { endsWith: MARKER_DOMAIN } }, select: { id: true } });
  const contactIds = contacts.map((c) => c.id);
  const conversationIds = (await prisma.conversation.findMany({ where: { contactId: { in: contactIds } }, select: { id: true } })).map((c) => c.id);
  await prisma.$transaction([
    prisma.miaDraft.deleteMany({ where: { conversationId: { in: conversationIds } } }),
    prisma.message.deleteMany({ where: { conversationId: { in: conversationIds } } }),
    prisma.conversation.deleteMany({ where: { id: { in: conversationIds } } }),
    prisma.contact.deleteMany({ where: { id: { in: contactIds } } }),
  ]);
  console.log(`Removed ${conversationIds.length} sample conversations and ${contactIds.length} sample contacts.`);
}

async function add() {
  const existing = await prisma.contact.count({ where: { clinicId: CLINIC_ID, email: { endsWith: MARKER_DOMAIN } } });
  if (existing) throw new Error(`Sample conversations are already there (${existing} contacts). Run with --remove first to recreate them.`);
  const staff = new Map((await prisma.user.findMany({ where: { clinicId: CLINIC_ID }, select: { id: true, email: true } })).map((u) => [u.email, u.id]));
  const now = Date.now();
  for (const s of SAMPLES) {
    const senderId = staff.get(s.sender) ?? null;
    const messages = s.lines.map(([direction, minutesAgo, body]) => ({
      direction, body, kind: "chat", sentAt: new Date(now - minutesAgo * MINUTE),
      senderUserId: direction === "out" ? senderId : null, deliveryStatus: direction === "out" ? "simulated" : null,
    }));
    const email = emailOf(s.name);
    await prisma.$transaction(async (tx) => {
      const contact = await tx.contact.create({
        data: { clinicId: CLINIC_ID, contactType: "lead", fullName: s.name, phone: s.phone, email, preferredChannel: s.channel, createdAt: messages[0].sentAt },
        select: { id: true },
      });
      const conversation = await tx.conversation.create({
        data: {
          clinicId: CLINIC_ID, contactId: contact.id, channel: s.channel, status: s.status ?? "open", assignedToId: senderId,
          externalRef: s.channel === "email" ? email : s.phone.replace(/\D/g, ""),
          createdAt: messages[0].sentAt, lastMessageAt: messages[messages.length - 1].sentAt, messages: { create: messages },
        },
        select: { id: true },
      });
      if (!s.draft) return;
      // Mia drafts in answer to the patient's latest message.
      const draftAt = [...messages].reverse().find((m) => m.direction === "in")?.sentAt ?? messages[messages.length - 1].sentAt;
      await tx.miaDraft.create({
        data: {
          clinicId: CLINIC_ID, conversationId: conversation.id, reply: s.draft.reply, summary: s.draft.summary, intent: s.draft.intent, nextStep: s.draft.nextStep,
          handover: !!s.draft.handover, handoverReason: s.draft.handover ?? null, status: s.draft.decision ?? "pending", model: "sample", createdAt: draftAt,
          decidedAt: s.draft.decision ? draftAt : null,
        },
      });
    });
  }
  console.log(`Added ${SAMPLES.length} sample conversations to ${url.pathname.slice(1)}.`);
}

(process.argv.includes("--remove") ? remove() : add())
  .catch((e: unknown) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
