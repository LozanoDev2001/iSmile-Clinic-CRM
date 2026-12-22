"use client";

import { toast } from "sonner";
import type { InviteOptions } from "@backend/features/users/users.types";
import { InviteButton } from "./invite-form";
import { memberHref } from "./team-routes";
import { useTeamWorkspace } from "./team-workspace";

/** Page title card with the invite action; the invite form opens in a dialog so the workspace below never moves. */
export function TeamHeader({ inviteOptions }: { inviteOptions: InviteOptions | null }) {
  const { navigate, invalidateDirectory } = useTeamWorkspace();
  return (
    <section className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-[24px] px-5 py-4">
      <div className="flex min-w-0 flex-col">
        <h2 className="text-xl font-normal">Team &amp; roles</h2>
        <p className="text-[13px] text-[#46566B]">Manage employees, their access, clinical setup and account security</p>
      </div>
      {inviteOptions ? (
        <InviteButton
          options={inviteOptions}
          label="Invite employee"
          title="Invite an employee"
          onInvited={(result) => {
            const open = { label: "Open", onClick: () => navigate(memberHref(result.userId)) };
            if (result.emailSent) toast.success("Invitation sent.", { action: open });
            else toast.warning("Account created, but the invitation email could not be sent. Check the email settings.", { action: open });
            invalidateDirectory();
          }}
        />
      ) : null}
    </section>
  );
}
