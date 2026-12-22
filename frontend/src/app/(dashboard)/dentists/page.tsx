import type { Metadata } from "next";
import { AccessDenied } from "@/components/shared/access-denied";
import { DentistsBoard } from "@/features/dentists/components/dentists-board";
import { toDentistTab } from "@/features/dentists/components/dentists-ui";
import { getDentistsBoard } from "@backend/features/dentists/dentists.service";
import { getInviteOptions } from "@backend/features/users/users.service";
import { can, pageCan } from "@backend/lib/authorization";

export const metadata: Metadata = { title: "Dentists" };

export default async function DentistsPage({ searchParams }: { searchParams: Promise<{ dentist?: string; date?: string; tab?: string }> }) {
  const { user, allowed } = await pageCan("dentists.read");
  if (!allowed) return <AccessDenied />;
  const params = await searchParams;
  const [board, options] = await Promise.all([getDentistsBoard(user, params), can(user, "users.create") ? getInviteOptions(user) : null]);
  // This page only invites dentists, and only for people who may give that role.
  const inviteOptions = options?.roles.includes("DENTIST") ? { ...options, roles: ["DENTIST" as const] } : null;
  return <DentistsBoard board={board} tab={toDentistTab(params.tab)} canBook={can(user, "appointments.create")} inviteOptions={inviteOptions} />;
}
