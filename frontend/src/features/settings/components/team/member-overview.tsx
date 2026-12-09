"use client";

import { useState, useTransition } from "react";
import { ACCESS_LEVEL_LABELS, VISIBLE_MODULES, roleTemplate, type AccessMap } from "@backend/config/access";
import { ROLE_LABELS, type Role } from "@backend/config/permissions";
import { updateMemberAction } from "@backend/features/users/users.controller";
import type { MemberAccessDetail } from "@backend/features/users/users.types";
import { RolePicker } from "../role-picker";
import { accessList, expectedOf } from "./member-permissions";
import { SaveBar } from "./save-bar";
import { STATUS_PILL, lastSignInText } from "./team-routes";
import { useTeamWorkspace, useUnsavedChanges } from "./team-workspace";
import { withConsent } from "./with-consent";

const field =
  "h-10 w-full rounded-full border border-[#D5DCE5] bg-white px-4 text-sm outline-none focus-visible:border-[#1D5296] focus-visible:ring-3 focus-visible:ring-[#1D5296]/15 disabled:bg-[#F4F6F9] disabled:text-[#46566B]";

/** Windows whose access the new role's template would change, described for the warning. */
function templateChanges(current: AccessMap, role: Role): string[] {
  const next = roleTemplate(role);
  return VISIBLE_MODULES.flatMap((m) => {
    const from = current[m.key];
    const to = next[m.key];
    if (from.level !== to.level) return [`${m.label}: ${ACCESS_LEVEL_LABELS[from.level]} → ${ACCESS_LEVEL_LABELS[to.level]}`];
    const tabsDiffer = from.tabs.length !== to.tabs.length || from.tabs.some((t) => !to.tabs.includes(t));
    return tabsDiffer ? [`${m.label}: tabs reset to the template`] : [];
  });
}

function ReadOnly({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-[13px] text-[#46566B]">{label}</span>
      <span className="truncate text-sm">{value}</span>
    </div>
  );
}

export function MemberOverview({ detail, assignableRoles }: { detail: MemberAccessDetail; assignableRoles: Role[] }) {
  const { member, fixedAccess } = detail;
  const { confirm, invalidateDirectory } = useTeamWorkspace();
  const [role, setRole] = useState<Role>(member.role);
  const [jobTitle, setJobTitle] = useState(member.jobTitle ?? "");
  const [pending, startTransition] = useTransition();
  const editable = member.editable && !fixedAccess;
  const roleChanged = role !== member.role;
  const dirty = roleChanged || jobTitle.trim() !== (member.jobTitle ?? "");
  const changes = roleChanged ? templateChanges(detail.access, role) : [];
  useUnsavedChanges(`overview-${member.id}`, dirty);

  const discard = () => {
    setRole(member.role);
    setJobTitle(member.jobTitle ?? "");
  };

  const save = () =>
    startTransition(async () => {
      if (roleChanged) {
        const ok = await confirm({
          title: `Change role to ${ROLE_LABELS[role]}?`,
          body: (
            <div className="flex flex-col gap-2">
              <p>Their windows and tabs reset to the {ROLE_LABELS[role]} template, replacing any custom access. They will be signed out so the new access applies.</p>
              {changes.length ? (
                <ul className="max-h-48 list-disc overflow-y-auto pl-5 text-[13px]">
                  {changes.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ),
          confirmLabel: "Change role",
          danger: true,
        });
        if (!ok) return;
      }
      const access = roleChanged ? roleTemplate(role) : detail.access;
      const result = await withConsent(
        (confirmImpact) => updateMemberAction({ userId: member.id, role, jobTitle, confirmImpact, access: accessList(access), expected: expectedOf(detail) }),
        confirm,
      );
      if (result?.success) invalidateDirectory();
    });

  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-[15px] font-medium">Overview</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <ReadOnly label="Full name" value={member.name} />
        <ReadOnly label="Work email" value={member.email} />
        <ReadOnly label="Account status" value={`${STATUS_PILL[member.status].label}${member.locked ? " · Locked" : ""}`} />
        <ReadOnly label="Last sign-in" value={lastSignInText(member.lastLoginAt)} />
        {member.staffCode ? <ReadOnly label="Staff code" value={member.staffCode} /> : null}
        <label className="flex min-w-0 flex-col gap-1">
          <span className="text-[13px] text-[#46566B]">Job title</span>
          <input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} maxLength={120} placeholder="e.g. Patient coordinator" disabled={!editable || pending} className={field} />
        </label>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-[13px] text-[#46566B]">Role</span>
        {editable ? (
          <RolePicker roles={assignableRoles} value={role} onChange={setRole} disabled={pending} />
        ) : (
          <span className="text-sm">{ROLE_LABELS[member.role]}</span>
        )}
        {roleChanged ? (
          <div role="alert" className="rounded-2xl bg-[#FDE3BD] px-4 py-3 text-[13px] text-[#5A3500]">
            Saving resets {changes.length ? `${changes.length} window${changes.length === 1 ? "" : "s"}` : "windows and tabs"} to the {ROLE_LABELS[role]} template. Their current custom access stays until you confirm.
          </div>
        ) : editable ? (
          <span className="text-xs text-[#5E6B7E]">Changing the role resets windows and tabs to that role’s template; adjust them afterwards under Access permissions.</span>
        ) : null}
      </div>

      {fixedAccess ? <p className="text-xs text-[#5E6B7E]">The owner account is managed during clinic setup.</p> : null}
      {!member.editable && !fixedAccess ? <p className="text-xs text-[#5E6B7E]">You can see this account but not change it.</p> : null}

      {editable ? <SaveBar dirty={dirty} pending={pending} saveLabel="Save overview" onSave={save} onDiscard={discard} /> : null}
    </div>
  );
}
