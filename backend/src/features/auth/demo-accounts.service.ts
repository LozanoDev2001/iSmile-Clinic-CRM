import "server-only";
import { DEMO_ACCOUNT, DEMO_STAFF } from "./demo-credentials";

export interface DemoAccount {
  label: string;
  email: string;
  /** Set for accounts that cannot sign in, e.g. "invited" or "deactivated". */
  note: string | null;
}

const STATUS_NOTES: Record<string, string> = { invited: "invited", disabled: "deactivated", suspended: "suspended" };

/**
 * Demo sign-in shortcut for the login page. Development only: returns null in
 * any other environment so the demo password is never sent to a real browser.
 */
export function getDemoAccounts(): { password: string; accounts: DemoAccount[] } | null {
  if (process.env.NODE_ENV !== "development") return null;
  const owner = { label: DEMO_ACCOUNT.label, email: DEMO_ACCOUNT.email, note: null };
  const staff = DEMO_STAFF.map(({ label, email, status }) => ({ label, email, note: STATUS_NOTES[status] ?? null }));
  // Accounts that can sign in come first, as on the login page design.
  const accounts = [owner, ...staff.filter((a) => !a.note), ...staff.filter((a) => a.note)];
  return { password: DEMO_ACCOUNT.password, accounts };
}
