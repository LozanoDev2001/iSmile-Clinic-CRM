"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { InviteButton } from "@/features/settings/components/team/invite-form";
import type { InviteOptions } from "@backend/features/users/users.types";

/** Invites a new dentist from the Dentists module; they join this list once they accept and set a password. */
export function InviteDentistButton({ options }: { options: InviteOptions }) {
  const router = useRouter();
  return (
    <InviteButton
      options={options}
      label="Invite dentist"
      title="Invite a dentist"
      onInvited={(result) => {
        const open = { label: "Open", onClick: () => router.push(`/settings/team?member=${result.userId}`) };
        if (result.emailSent) toast.success("Invitation sent. They appear here once they accept it.", { action: open });
        else toast.warning("Account created, but the invitation email could not be sent. Check the email settings.", { action: open });
        router.refresh();
      }}
    />
  );
}
