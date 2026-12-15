"use client";

import { useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import {
  revokeMemberSessionsAction,
  sendMemberPasswordResetAction,
  setUserActiveAction,
  unlockMemberAction,
} from "@backend/features/users/users.controller";
import type { TeamMember } from "@backend/features/users/users.types";
import type { ActionResult } from "@backend/lib/api/response";
import { STATUS_PILL, firstNameOf, lastSignInText } from "./team-routes";
import { buttonClass, useTeamWorkspace, type ConfirmOptions } from "./team-workspace";
import { withConsent } from "./with-consent";
import { callAction } from "@/lib/call-action";

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-2xl bg-[#F4F6F9]/80 px-3.5 py-2.5">
      <span className="text-xs text-[#5E6B7E]">{label}</span>
      <span className="text-sm">{value}</span>
    </div>
  );
}

function ActionRow({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF0F4] py-3 last:border-0">
      <span className="flex min-w-0 flex-[1_1_240px] flex-col">
        <span className="text-sm">{title}</span>
        <span className="text-xs text-[#5E6B7E]">{description}</span>
      </span>
      {children}
    </div>
  );
}

/** Account status and the sign-in actions an editor can take; destructive ones are kept apart and always confirmed. */
export function MemberSecurity({ member }: { member: TeamMember }) {
  const { confirm, invalidateDirectory } = useTeamWorkspace();
  const [pending, startTransition] = useTransition();
  const firstName = firstNameOf(member.name);

  const run = (options: ConfirmOptions, action: () => Promise<ActionResult<unknown> | null>, refreshList = false) =>
    startTransition(async () => {
      if (!(await confirm(options))) return;
      const result = await action();
      if (result?.success && refreshList) invalidateDirectory();
    });

  const plain = async <T,>(action: Promise<ActionResult<T>>) => {
    const result = await callAction(() => action);
    if (result.success) {
      if (result.message) toast.success(result.message);
    } else toast.error(result.error.message);
    return result;
  };

  const resetPassword = () =>
    run({ title: `Send ${firstName} a password reset link?`, body: `A single-use link goes to ${member.email}. Their current password keeps working until they set a new one.`, confirmLabel: "Send link" }, async () => {
      const result = await callAction(() => sendMemberPasswordResetAction({ userId: member.id }));
      if (!result.success) toast.error(result.error.message);
      else if (result.data.emailSent) toast.success(`Reset link sent to ${member.email}.`);
      else toast.warning("The reset link could not be emailed. Check the email settings and try again.");
      return result;
    });

  const deactivate = () =>
    run(
      { title: `Deactivate ${member.name}?`, body: "They are signed out and cannot sign in until reactivated. Their appointments, invoices, records and history are kept.", confirmLabel: "Deactivate", danger: true },
      () => withConsent((confirmImpact) => setUserActiveAction({ userId: member.id, active: false, confirmImpact }), confirm),
      true,
    );

  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-[15px] font-medium">Account security</h3>
      <div className="grid gap-2 sm:grid-cols-3">
        <Fact label="Account status" value={`${STATUS_PILL[member.status].label}${member.locked ? " · Locked" : ""}`} />
        <Fact label="Last sign-in" value={lastSignInText(member.lastLoginAt)} />
        <Fact label="Invitation" value={member.status === "INVITED" ? "Pending: no password set yet" : "Accepted"} />
      </div>

      {member.editable ? (
        <>
          <section aria-label="Account actions" className="flex flex-col rounded-2xl border border-[#E3E7ED] bg-white/70 px-3.5">
            {member.status === "ACTIVE" ? (
              <ActionRow title="Reset password" description="Email a single-use link to choose a new password">
                <button type="button" disabled={pending} onClick={resetPassword} className={buttonClass.soft}>
                  Send reset link
                </button>
              </ActionRow>
            ) : null}
            <ActionRow title="Sign out of all devices" description="Ends every active session; they sign in again with their password">
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  run({ title: `Sign ${firstName} out everywhere?`, body: "Every device they are signed in on is signed out now.", confirmLabel: "Sign out" }, () =>
                    plain(revokeMemberSessionsAction({ userId: member.id })),
                  )
                }
                className={buttonClass.soft}
              >
                Sign out
              </button>
            </ActionRow>
            {member.locked ? (
              <ActionRow title="Unlock account" description="Locked after too many wrong passwords; the count starts again">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run({ title: `Unlock ${firstName}’s account?`, confirmLabel: "Unlock" }, () => plain(unlockMemberAction({ userId: member.id })), true)}
                  className={buttonClass.soft}
                >
                  Unlock
                </button>
              </ActionRow>
            ) : null}
          </section>

          <section aria-label="Sensitive actions" className="flex flex-col rounded-2xl border border-[#F1C9C3] bg-[#FDF6F5] px-3.5">
            {member.status === "DEACTIVATED" ? (
              <ActionRow title="Reactivate account" description="They can sign in again with the access they had">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    run({ title: `Reactivate ${member.name}?`, confirmLabel: "Reactivate" }, () => plain(setUserActiveAction({ userId: member.id, active: true })), true)
                  }
                  className={buttonClass.soft}
                >
                  Reactivate
                </button>
              </ActionRow>
            ) : (
              <ActionRow title="Deactivate account" description="Blocks sign-in and ends sessions; nothing is deleted">
                <button type="button" disabled={pending} onClick={deactivate} className={buttonClass.danger}>
                  Deactivate
                </button>
              </ActionRow>
            )}
          </section>
          {member.status === "INVITED" ? (
            <p className="text-xs text-[#5E6B7E]">Password reset is available once they accept the invitation. Re-sending an invitation is not supported yet.</p>
          ) : null}
        </>
      ) : (
        <p className="text-xs text-[#5E6B7E]">You can see this account’s status but not manage it.</p>
      )}
    </div>
  );
}
