// Development-only account created by prisma/seed.ts.
export const DEMO_ACCOUNT = {
  label: "Owner",
  name: "Admin",
  email: "admin@gmail.com",
  password: "password123",
} as const;

// More development-only staff from prisma/seed.ts, sharing the demo password; one per role, plus an invited and a deactivated account.
export const DEMO_STAFF = [
  { label: "Manager", name: "Liza Mendoza", email: "manager@ismile.test", role: "GENERAL_MANAGER", staffCode: "GM-001", status: "active" },
  { label: "Front desk", name: "Joy Ramirez", email: "frontdesk@ismile.test", role: "FRONT_DESK", staffCode: "FD-001", status: "active" },
  { label: "Dentist", name: "Dr. Ana Reyes", email: "dentist@ismile.test", role: "DENTIST", staffCode: "DR-001", status: "active" },
  { label: "Accounts", name: "Rose Garcia", email: "accounts@ismile.test", role: "ACCOUNTS", staffCode: "AC-001", status: "active" },
  { label: "Assistant", name: "Mika Torres", email: "assistant@ismile.test", role: "DENTAL_ASSISTANT", staffCode: "DA-001", status: "invited" },
  { label: "Front desk", name: "Paolo Cruz", email: "frontdesk2@ismile.test", role: "FRONT_DESK", staffCode: "FD-002", status: "disabled" },
] as const;

/** The active demo account for a role, used by the seed to link sample data to a person. */
export function demoStaffFor(role: (typeof DEMO_STAFF)[number]["role"]) {
  const staff = DEMO_STAFF.find((s) => s.role === role && s.status === "active");
  if (!staff) throw new Error(`No active demo account for ${role}`);
  return staff;
}
