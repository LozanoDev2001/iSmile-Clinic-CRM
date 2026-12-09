"use client";

import { useState } from "react";
import { Check, ClipboardCheck, Lightbulb, RotateCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { BILLING_ENABLED } from "@backend/config/features";

const ALL_TIPS = [
  {
    text: "After a 4–5 star visit, ask once, warmly: “If anyone in your family or office needs a dentist, we’d love to welcome them.”",
    why: "Referred patients are the warmest leads. Ask only after a happy visit, never as pressure.",
  },
  {
    text: "When a parent calls about a nervous child, offer the first slot of the morning and invite them to see the room before the visit.",
    why: "Morning visits have the shortest waits, and children who have seen the room first are calmer.",
  },
  {
    text: "Give the price range before the patient asks twice, and offer to check whether their HMO covers it.",
    why: "Price questions left unanswered are a common reason chats go quiet before booking.",
    billing: true,
  },
  {
    text: "If a patient has not confirmed their reminder, call them the afternoon before instead of sending another message.",
    why: "Most no-shows never confirmed. A short call confirms or rebooks the slot in under a minute.",
  },
  {
    text: "When you must move an appointment, offer two times with the same dentist first, then the earliest time with another dentist.",
    why: "Patients accept a change more easily when they keep their dentist and hear the reason from a person.",
  },
  {
    text: "Mention payment plans the moment a braces or crown estimate is shared.",
    why: "Patients who decline on price often never heard that the cost can be spread out.",
    billing: true,
  },
  {
    text: "Before a family leaves, check whether anyone else at home is due for a check-up.",
    why: "Booking family members together is the easiest new visit to win.",
  },
];

const TIPS = ALL_TIPS.filter((t) => BILLING_ENABLED || !("billing" in t));

const STEPS = [
  ["Greet by name", "Smile and greet every patient and companion by name as they arrive — visits are by appointment, so you know who is coming."],
  ["Confirm details", "Confirm full name, mobile number, email and city of residence. For children, confirm the parent or guardian and their number."],
  ["Connect their app and birthday", "Ask which chat app they use (Messenger, Viber, WhatsApp) and their birthday — with consent — so reminders and greetings reach them."],
  ["Ask how the visit went", "Before they leave, ask how the visit went. If anything went wrong, tell the clinic manager the same day so someone follows up."],
  ["Grow the household", "If the visit went well: thank them, ask who else at home is due for a check-up, and invite a referral."],
] as const;

const MS_PER_DAY = 86_400_000;
const dayLabel = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const card = "glass-card flex min-w-0 flex-col gap-3 rounded-[22px] px-5 py-[18px] max-[720px]:rounded-[20px] max-[720px]:p-4";

/** Tip of the day (one per clinic day) and the front desk protocol checklist for the patient at the counter. */
export function FrontDeskTips({ isoDate }: { isoDate: string }) {
  const [shift, setShift] = useState(0);
  const [done, setDone] = useState<boolean[]>(() => STEPS.map(() => false));
  const day = new Date(`${isoDate}T00:00:00Z`);
  const index = (Math.floor(day.getTime() / MS_PER_DAY) + shift) % TIPS.length;
  const tip = TIPS[index];
  const doneCount = done.filter(Boolean).length;

  return (
    <div className="flex flex-wrap items-stretch gap-4 max-[720px]:gap-3 print:hidden">
      <section aria-label="Patient experience tip of the day" className={cn(card, "flex-[1_1_340px]")}>
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#FDE3BD] text-[#A55A00]">
            <Lightbulb className="size-5" aria-hidden />
          </span>
          <div className="flex flex-col">
            <h2 className="text-xs font-medium tracking-[0.08em] text-[#1D5296] uppercase">Patient experience tip of the day</h2>
            <span className="text-xs text-[#5E6B7E]">
              {dayLabel.format(day)} · tip {index + 1} of {TIPS.length}
            </span>
          </div>
        </div>
        <p className="text-[17px] leading-snug font-medium">{tip.text}</p>
        <p className="text-[13px] text-[#5E6B7E]">{tip.why}</p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => setShift((s) => s + 1)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#D5DCE5] bg-white px-3.5 text-[13px] hover:bg-[#F4F6F9]"
          >
            <RotateCw className="size-3.5" aria-hidden />
            Show another tip
          </button>
          <span className="text-[11px] text-[#5E6B7E]">A new tip every clinic day.</span>
        </div>
      </section>

      <section aria-label="Front desk protocol" className={cn(card, "flex-[1_1_380px] gap-2.5")}>
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#DCEAFB] text-[#1D5296]">
            <ClipboardCheck className="size-5" aria-hidden />
          </span>
          <div className="flex flex-col">
            <h2 className="text-base font-medium">Front desk protocol — every patient, every visit</h2>
            <span className="text-xs text-[#5E6B7E]">{doneCount ? `${doneCount} of ${STEPS.length} done for the patient at the counter` : `${STEPS.length} steps · about 2 minutes per patient`}</span>
          </div>
        </div>
        <ol className="flex flex-col gap-1.5">
          {STEPS.map(([title, text], i) => (
            <li key={title}>
              <button
                type="button"
                aria-pressed={done[i]}
                onClick={() => setDone((d) => d.map((v, j) => (j === i ? !v : v)))}
                className={cn("flex w-full items-start gap-3 rounded-2xl px-2.5 py-2 text-left", done[i] ? "bg-[#E3F4EA]" : "bg-[#F7F8FA] hover:bg-[#EEF1F5]")}
              >
                <span
                  className={cn(
                    "grid size-[26px] shrink-0 place-items-center rounded-full border text-xs font-bold",
                    done[i] ? "border-[#2E9E63] bg-[#2E9E63] text-white" : "border-[#D5DCE5] bg-white text-[#1D5296]",
                  )}
                >
                  {done[i] ? <Check className="size-3.5" aria-hidden /> : i + 1}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-sm font-medium">{title}</span>
                  <span className="text-xs text-[#46566B]">{text}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-[#5E6B7E]">Clinic standard procedure. Tap a step to tick it for the patient at the counter.</span>
          {doneCount ? (
            <button type="button" onClick={() => setDone(STEPS.map(() => false))} className="shrink-0 text-xs text-[#1D5296] underline underline-offset-2">
              Next patient
            </button>
          ) : null}
        </div>
      </section>
    </div>
  );
}
