"use client";

import { useState, useTransition } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ACCESS_LEVELS,
  ACCESS_LEVEL_LABELS,
  MODULES,
  VISIBLE_MODULES,
  VISIBLE_MODULE_GROUPS,
  MODULE_KEYS,
  exceedsLevel,
  moduleTabs,
  sameAccess,
  type AccessLevel,
  type AccessMap,
  type ModuleKey,
} from "@backend/config/access";
import { updateMemberAction } from "@backend/features/users/users.controller";
import type { MemberAccessDetail } from "@backend/features/users/users.types";
import { SaveBar } from "./save-bar";
import { firstNameOf } from "./team-routes";
import { useTeamWorkspace, useUnsavedChanges } from "./team-workspace";
import { withConsent } from "./with-consent";

const LEVEL_STYLES: Record<AccessLevel, string> = {
  NONE: "bg-[#FBD9D4] text-[#8A1E12]",
  VIEW: "bg-[#DCEAFB] text-[#0E2A47]",
  FULL: "btn-navy text-white",
};

type Module = (typeof MODULES)[number];
const tabsOf = (m: Module): readonly { key: string; label: string }[] => ("tabs" in m ? m.tabs : []);

/** The access map in the shape the update action takes. */
export const accessList = (access: AccessMap) => MODULE_KEYS.map((module) => ({ module, level: access[module].level, tabs: access[module].tabs }));

/** The snapshot the server checks so a save never silently overwrites someone else's newer change. */
export const expectedOf = (detail: MemberAccessDetail) => ({ role: detail.member.role, jobTitle: detail.member.jobTitle, access: accessList(detail.access) });

export function MemberPermissions({ detail, ceiling }: { detail: MemberAccessDetail; ceiling: AccessMap }) {
  const { member, fixedAccess } = detail;
  const { confirm } = useTeamWorkspace();
  const [access, setAccess] = useState<AccessMap>(detail.access);
  const [open, setOpen] = useState<Set<string>>(() => new Set([VISIBLE_MODULE_GROUPS[0]]));
  const [pending, startTransition] = useTransition();
  const editable = member.editable && !fixedAccess;
  const dirty = !sameAccess(access, detail.access);
  useUnsavedChanges(`permissions-${member.id}`, dirty);

  const setLevel = (key: ModuleKey, level: AccessLevel) =>
    setAccess((prev) => {
      // No access clears the tabs (the server does the same); turning a window back on starts with every tab.
      const tabs = level === "NONE" ? [] : prev[key].level === "NONE" ? moduleTabs(key) : prev[key].tabs;
      return { ...prev, [key]: { level, tabs } };
    });

  const toggleTab = (key: ModuleKey, tab: string) =>
    setAccess((prev) => {
      const tabs = prev[key].tabs.includes(tab) ? prev[key].tabs.filter((t) => t !== tab) : [...prev[key].tabs, tab];
      return { ...prev, [key]: { ...prev[key], tabs } };
    });

  const toggleGroup = (group: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });

  const save = () =>
    startTransition(async () => {
      await withConsent(
        (confirmImpact) =>
          updateMemberAction({ userId: member.id, role: member.role, jobTitle: member.jobTitle, confirmImpact, access: accessList(access), expected: expectedOf(detail) }),
        confirm,
      );
    });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col">
        <h3 className="text-[15px] font-medium">Access permissions</h3>
        <p className="text-[13px] text-[#5E6B7E]">
          Which windows and tabs {firstNameOf(member.name)} can open. No access hides a window, View allows reading only, Full allows changes. Enforced on the server.
        </p>
      </div>

      {fixedAccess ? (
        <p className="rounded-2xl bg-[#F4F6F9] px-4 py-3 text-sm text-[#46566B]">Owners always have full access to every window and tab.</p>
      ) : !member.editable ? (
        <p className="rounded-2xl bg-[#F4F6F9] px-4 py-3 text-sm text-[#46566B]">You can see this account’s access but not change it.</p>
      ) : null}

      <div className="flex flex-col gap-2">
        {VISIBLE_MODULE_GROUPS.map((group) => {
          const modules = VISIBLE_MODULES.filter((m) => m.group === group);
          const granted = modules.filter((m) => access[m.key].level !== "NONE").length;
          const expanded = open.has(group);
          const panelId = `perm-group-${group.replace(/\W+/g, "-")}`;
          return (
            <section key={group} className="overflow-hidden rounded-2xl border border-[#E3E7ED] bg-white/70">
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={panelId}
                onClick={() => toggleGroup(group)}
                className="flex w-full items-center justify-between gap-3 bg-[#F4F6F9]/80 px-3.5 py-2.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1D5296]"
              >
                <span className="text-xs font-medium tracking-[0.08em] text-[#46566B] uppercase">{group}</span>
                <span className="flex items-center gap-2 text-xs text-[#5E6B7E]">
                  {granted} of {modules.length} open
                  <ChevronDown className={cn("size-4 transition-transform", expanded && "rotate-180")} aria-hidden />
                </span>
              </button>
              {expanded ? (
                <div id={panelId} className="flex flex-col px-3.5">
                  {modules.map((m) => (
                    <ModuleRow
                      key={m.key}
                      module={m}
                      value={access[m.key]}
                      ceiling={ceiling[m.key]}
                      original={detail.access[m.key]}
                      disabled={!editable || pending}
                      onLevel={(level) => setLevel(m.key, level)}
                      onTab={(tab) => toggleTab(m.key, tab)}
                    />
                  ))}
                </div>
              ) : null}
            </section>
          );
        })}
      </div>

      {editable ? <SaveBar dirty={dirty} pending={pending} saveLabel="Save permissions" onSave={save} onDiscard={() => setAccess(detail.access)} /> : null}
    </div>
  );
}

interface ModuleRowProps {
  module: Module;
  value: AccessMap[ModuleKey];
  original: AccessMap[ModuleKey];
  ceiling: AccessMap[ModuleKey];
  disabled: boolean;
  onLevel: (level: AccessLevel) => void;
  onTab: (tab: string) => void;
}

function ModuleRow({ module: m, value, original, ceiling, disabled, onLevel, onTab }: ModuleRowProps) {
  const [showTabs, setShowTabs] = useState(false);
  const tabs = tabsOf(m);
  return (
    <div className="flex flex-col gap-2 border-b border-[#EDF0F4] py-2.5 last:border-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-[1_1_220px] flex-col">
          <span className="text-sm">{m.label}</span>
          <span className="text-xs text-[#5E6B7E]">{m.description}</span>
        </div>
        <div className="flex items-center gap-2">
          {tabs.length && value.level !== "NONE" ? (
            <button
              type="button"
              aria-expanded={showTabs}
              onClick={() => setShowTabs((v) => !v)}
              className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs text-[#1D5296] hover:bg-[#F4F6F9]"
            >
              {value.tabs.length} of {tabs.length} tabs
              <ChevronDown className={cn("size-3.5 transition-transform", showTabs && "rotate-180")} aria-hidden />
            </button>
          ) : null}
          <div role="radiogroup" aria-label={`${m.label} access`} className="flex gap-0.5 rounded-full bg-[#F4F6F9] p-0.5">
            {ACCESS_LEVELS.map((level) => {
              const selected = value.level === level;
              // Keep a level they already have, but never offer more than the editor holds.
              const tooHigh = exceedsLevel(level, ceiling.level) && level !== original.level;
              return (
                <button
                  key={level}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={disabled || tooHigh}
                  title={tooHigh ? "You cannot give access you do not have yourself" : undefined}
                  onClick={() => onLevel(level)}
                  className={cn(
                    "inline-flex h-7 items-center gap-1 rounded-full px-3 text-xs transition-colors disabled:cursor-not-allowed",
                    selected ? LEVEL_STYLES[level] : "text-[#46566B] enabled:hover:text-[#0E2A47] disabled:opacity-40",
                  )}
                >
                  {selected ? <Check className="size-3" strokeWidth={3} aria-hidden /> : null}
                  {ACCESS_LEVEL_LABELS[level]}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      {showTabs && tabs.length && value.level !== "NONE" ? (
        <div role="group" aria-label={`${m.label} tabs`} className="flex flex-wrap gap-1.5 pl-1">
          {tabs.map((tab) => {
            const on = value.tabs.includes(tab.key);
            const tooHigh = !on && !original.tabs.includes(tab.key) && !ceiling.tabs.includes(tab.key);
            return (
              <button
                key={tab.key}
                type="button"
                role="checkbox"
                aria-checked={on}
                disabled={disabled || tooHigh}
                title={tooHigh ? "You cannot give access you do not have yourself" : undefined}
                onClick={() => onTab(tab.key)}
                className={cn(
                  "inline-flex h-8 items-center gap-2 rounded-full border px-3 text-xs disabled:cursor-not-allowed",
                  on ? "border-[#0E2A47] bg-white" : "border-[#D5DCE5] bg-white/60 text-[#46566B] disabled:opacity-50",
                )}
              >
                <span className={cn("grid size-4 place-items-center rounded-[4px] border", on ? "border-[#0E2A47] bg-[#0E2A47] text-white" : "border-[#B8C2CF]")}>
                  {on ? <Check className="size-2.5" strokeWidth={3} aria-hidden /> : null}
                </span>
                {tab.label}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
