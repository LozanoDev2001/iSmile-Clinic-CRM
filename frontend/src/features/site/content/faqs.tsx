import Link from "next/link";
import type { PublicSiteData } from "@backend/features/public-site/public-site.types";
import type { Faq } from "@/features/site/components/ui/faq-list";
import { Placeholder } from "@/features/site/components/ui/placeholder";

const callUs = (phone: string) => (phone ? <>call us on {phone}</> : <>call the clinic</>);

/** Answers to common questions; clinic-specific policies stay marked until the clinic confirms them. */
export function generalFaqs({ clinic, categories }: PublicSiteData): Faq[] {
  const treatsChildren = categories.some((c) => c.key === "pediatric_dentistry");
  return [
    {
      question: "How do I book an appointment?",
      answer: (
        <p>
          Send a request through our <Link href="/book" className="font-medium text-brand-700 underline">online booking form</Link> or {callUs(clinic.phone)}. A member of our team will
          contact you to agree a time. Your appointment is confirmed only once we have confirmed it with you.
        </p>
      ),
    },
    {
      question: "What should I bring to my first visit?",
      answer: (
        <p>
          A valid ID, a list of any medicines you take, and previous dental records or X-rays if you have them. If you plan to use an HMO or insurance card, please bring it with you. Arriving 10–15
          minutes early gives you time to complete your patient forms.
        </p>
      ),
    },
    {
      question: "What payment options do you accept?",
      answer: (
        <p>
          Accepted payment methods: <Placeholder>Cash, cards, e-wallets, HMO partners</Placeholder>. Your dentist will discuss the cost of any treatment with you before it starts.
        </p>
      ),
    },
    {
      question: "Can I reschedule or cancel my appointment?",
      answer: (
        <p>
          Yes. Please let us know as early as possible so we can offer the time to another patient: {callUs(clinic.phone)}. <Placeholder>Cancellation and late-arrival policy</Placeholder>
        </p>
      ),
    },
    ...(treatsChildren
      ? [{ question: "Do you see children?", answer: <p>Yes. We offer pediatric dental care, and a parent or guardian should accompany children under 18 to every visit.</p> }]
      : []),
    {
      question: "What should I do in a dental emergency?",
      answer: (
        <p>
          During opening hours, {callUs(clinic.phone)} and we will advise you or arrange to see you as soon as we can. If you have facial swelling that affects breathing or swallowing, uncontrolled
          bleeding, or an injury to the face or jaw, go to the nearest hospital emergency department.
        </p>
      ),
    },
  ];
}
