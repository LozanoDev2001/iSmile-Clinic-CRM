import { notFound } from "next/navigation";
import { BILLING_ENABLED } from "@backend/config/features";

export default function BillingLayout({ children }: { children: React.ReactNode }) {
  if (!BILLING_ENABLED) notFound();
  return children;
}
