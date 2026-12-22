import { Avatar } from "@/components/shared/avatar";
import { StaffAvatar } from "@/components/shared/staff-avatar";
import type { TeamMember } from "@backend/features/users/users.types";

/** The member's photo when they have one, otherwise their coloured initials. */
export function MemberAvatar({ member, className }: { member: Pick<TeamMember, "name" | "photoUrl">; className?: string }) {
  return member.photoUrl ? <StaffAvatar name={member.name} photo={member.photoUrl} className={className} /> : <Avatar name={member.name} letters={2} className={className} />;
}
