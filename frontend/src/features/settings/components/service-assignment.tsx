"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, Loader2, Search } from "lucide-react";
import { Modal } from "@/components/shared/modal";
import { cn } from "@/lib/utils";
import { listAssignableServicesAction } from "@backend/features/providers/providers.controller";
import { MAX_PROVIDER_SERVICES, type AssignableService, type Specialty } from "@backend/features/providers/providers.types";
import { UNCATEGORIZED_AREA, treatmentAreaLabels } from "@backend/features/providers/treatment-areas";
import { buttonClass } from "./team/team-workspace";

const ALL = "all";
const NAMES_SHOWN = 6;
const field = "h-10 rounded-full border border-[#D5DCE5] bg-white px-4 text-sm outline-none focus-visible:border-[#1D5296] focus-visible:ring-3 focus-visible:ring-[#1D5296]/15";

type Catalog = { services: AssignableService[]; categories: Specialty[] };
type Group = { key: string; label: string; active: boolean; services: AssignableService[] };

/** Services grouped by category in the clinic's order; services filed under no (or an unknown) category sit under Uncategorized. */
function groupServices(services: AssignableService[], categories: Specialty[]): Group[] {
  const known = new Set(categories.map((c) => c.key));
  const groups = categories.map((c) => ({ key: c.key, label: c.label, active: c.active, services: services.filter((s) => s.categoryKey === c.key) }));
  const loose = services.filter((s) => !s.categoryKey || !known.has(s.categoryKey));
  return [...groups, { key: UNCATEGORIZED_AREA, label: "Uncategorized", active: true, services: loose }].filter((g) => g.services.length);
}

/** Read-only chips for the treatment areas derived from the assigned services. */
export function TreatmentAreaChips({ services, categories }: { services: AssignableService[]; categories: Specialty[] }) {
  const labels = treatmentAreaLabels(services, categories);
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex flex-col">
        <span className="text-[13px] font-medium text-[#0E2A47]">Treatment areas</span>
        <span className="text-xs text-[#5E6B7E]">Automatically generated from the dental services assigned to this dentist.</span>
      </div>
      {labels.length ? (
        <ul aria-label="Treatment areas" className="flex flex-wrap gap-1.5">
          {labels.map((l) => (
            <li key={l} className="rounded-full bg-[#E4EEFB] px-2.5 py-1 text-xs text-[#1D5296]">
              {l}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-[#7A4300]">No treatment areas yet. Assign dental services to automatically generate this dentist&apos;s treatment areas.</p>
      )}
    </div>
  );
}

interface AssignedServicesProps {
  services: AssignableService[];
  categories: Specialty[];
  editable: boolean;
  onManage: () => void;
}

/** A compact summary of the assigned services by category, with the button that opens the assignment window. */
export function AssignedServicesSummary({ services, categories, editable, onManage }: AssignedServicesProps) {
  const groups = groupServices(services, categories);
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col">
          <span className="text-[13px] font-medium text-[#0E2A47]">Assigned dental services · {services.length}</span>
          <span className="text-xs text-[#5E6B7E]">The individual procedures this dentist may be booked for. A record of setup, not proof of qualification.</span>
        </div>
        {editable ? (
          <button type="button" onClick={onManage} className={buttonClass.soft}>
            {services.length ? "Manage services" : "Assign services"}
          </button>
        ) : null}
      </div>
      {groups.length ? (
        <ul className="flex flex-col gap-1 rounded-xl bg-[#F4F6F9] px-3 py-2 text-xs">
          {groups.slice(0, NAMES_SHOWN).map((g) => (
            <li key={g.key} className="flex min-w-0 gap-1.5">
              <span className="shrink-0 font-medium text-[#46566B]">{g.label}:</span>
              <span className="min-w-0 truncate text-[#0E2A47]" title={g.services.map((s) => s.name).join(", ")}>
                {g.services.map((s) => (s.active ? s.name : `${s.name} (off the service list)`)).join(", ")}
              </span>
            </li>
          ))}
          {groups.length > NAMES_SHOWN ? <li className="text-[#5E6B7E]">+ {groups.length - NAMES_SHOWN} more categories</li> : null}
        </ul>
      ) : (
        <p className="text-xs text-[#7A4300]">No services assigned yet.</p>
      )}
    </div>
  );
}

interface ServiceAssignmentDialogProps {
  open: boolean;
  dentistName: string;
  value: AssignableService[];
  onClose: () => void;
  onDone: (next: AssignableService[]) => void;
}

/** The dedicated window for choosing a dentist's individual services, grouped by category; nothing is assigned until Done. */
export function ServiceAssignmentDialog({ open, dentistName, value, onClose, onDone }: ServiceAssignmentDialogProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Assign dental services · ${dentistName}`}
      description="Choose the individual procedures this dentist is qualified and authorised to perform. Medicines and products are never assigned."
      className="w-[min(720px,calc(100vw-24px))]"
    >
      {open ? <AssignmentBody value={value} onClose={onClose} onDone={onDone} /> : null}
    </Modal>
  );
}

/** Mounted each time the window opens, so it always starts from the current selection. */
function AssignmentBody({ value, onClose, onDone }: Omit<ServiceAssignmentDialogProps, "open" | "dentistName">) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState(false);
  const [draft, setDraft] = useState<Set<string>>(() => new Set(value.map((s) => s.id)));
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(ALL);
  const [selectedOnly, setSelectedOnly] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(value.map((s) => s.categoryKey ?? UNCATEGORIZED_AREA)));

  useEffect(() => {
    let current = true;
    void listAssignableServicesAction().then((r) => {
      if (!current) return;
      if (r.success) setCatalog(r.data);
      else setError(true);
    });
    return () => {
      current = false;
    };
  }, []);

  // Services already assigned but since taken off the price list stay visible so they can be removed.
  const all = useMemo(() => {
    if (!catalog) return [];
    const offered = new Set(catalog.services.map((s) => s.id));
    return [...catalog.services, ...value.filter((s) => !offered.has(s.id))];
  }, [catalog, value]);
  const groups = useMemo(() => (catalog ? groupServices(all, catalog.categories) : []), [all, catalog]);
  const needle = query.trim().toLowerCase();
  const filtering = !!needle || selectedOnly;
  const shown = groups
    .filter((g) => category === ALL || g.key === category)
    .map((g) => ({ ...g, visible: g.services.filter((s) => (!needle || s.name.toLowerCase().includes(needle)) && (!selectedOnly || draft.has(s.id))) }))
    .filter((g) => g.visible.length);

  const toggle = (id: string) =>
    setDraft((d) => {
      const next = new Set(d);
      if (next.has(id)) next.delete(id);
      else if (next.size < MAX_PROVIDER_SERVICES) next.add(id);
      return next;
    });
  const setGroup = (services: AssignableService[], on: boolean) =>
    setDraft((d) => {
      const next = new Set(d);
      for (const s of services) {
        if (!on) next.delete(s.id);
        else if (s.active && next.size < MAX_PROVIDER_SERVICES) next.add(s.id);
      }
      return next;
    });
  const toggleGroup = (key: string) =>
    setExpanded((e) => {
      const next = new Set(e);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const footer = (
    <div className="sticky -bottom-4 -mx-5 -mb-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E3E7ED] bg-[#F7F9FC] px-5 py-3">
      <span className="text-xs text-[#46566B]" aria-live="polite">
        {draft.size} service{draft.size === 1 ? "" : "s"} selected
      </span>
      <span className="flex gap-2">
        <button type="button" onClick={onClose} className={buttonClass.soft}>
          Cancel
        </button>
        <button type="button" disabled={!catalog} onClick={() => onDone(all.filter((s) => draft.has(s.id)))} className={buttonClass.navy}>
          Done
        </button>
      </span>
    </div>
  );

  if (error) {
    return (
      <>
        <p role="alert" className="py-8 text-center text-sm text-[#A1301F]">
          The service list could not load. Close this window and try again.
        </p>
        {footer}
      </>
    );
  }
  if (!catalog) {
    return (
      <>
        <p className="flex items-center justify-center gap-2 py-10 text-sm text-[#5E6B7E]">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          Loading services…
        </p>
        {footer}
      </>
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative flex min-w-[200px] flex-[1_1_220px] items-center">
          <Search className="pointer-events-none absolute left-3 size-4 text-[#5E6B7E]" aria-hidden />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search dental services" aria-label="Search dental services" className={cn(field, "w-full pl-9")} />
        </label>
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Service category" className={field}>
          <option value={ALL}>All service categories</option>
          {groups.map((g) => (
            <option key={g.key} value={g.key}>
              {g.label}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-[13px] text-[#46566B]">
          <input type="checkbox" checked={selectedOnly} onChange={(e) => setSelectedOnly(e.target.checked)} className="size-4 accent-[#1D5296]" />
          Selected only
        </label>
      </div>

      {shown.length ? (
        <ul className="flex flex-col gap-2">
          {shown.map((g) => {
            const open = filtering || category !== ALL || expanded.has(g.key);
            const picked = g.services.filter((s) => draft.has(s.id)).length;
            const panelId = `assign-${g.key}`;
            return (
              <li key={g.key} className="overflow-hidden rounded-2xl border border-[#E3E7ED] bg-white">
                <div className="flex flex-wrap items-center gap-2 bg-[#F7F9FC] px-3 py-2">
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={panelId}
                    onClick={() => toggleGroup(g.key)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm font-medium text-[#0E2A47] focus-visible:outline-2 focus-visible:outline-[#1D5296]"
                  >
                    <ChevronDown className={cn("size-4 shrink-0 text-[#5E6B7E] transition-transform", open && "rotate-180")} aria-hidden />
                    <span className="truncate">
                      {g.label}
                      {g.active ? "" : " (inactive)"}
                    </span>
                    <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-normal", picked ? "bg-[#E4EEFB] text-[#1D5296]" : "bg-[#EEF1F5] text-[#5E6B7E]")}>
                      {picked} of {g.services.length}
                    </span>
                  </button>
                  <button type="button" onClick={() => setGroup(g.services, true)} className="h-8 rounded-full px-2.5 text-xs text-[#1D5296] hover:bg-[#EEF4FC]">
                    Select all
                  </button>
                  <button type="button" disabled={!picked} onClick={() => setGroup(g.services, false)} className="h-8 rounded-full px-2.5 text-xs text-[#46566B] hover:bg-[#EEF1F5] disabled:opacity-40">
                    Clear
                  </button>
                </div>
                {open ? (
                  <ul id={panelId} className="grid gap-x-3 px-3 py-1.5 sm:grid-cols-2">
                    {g.visible.map((s) => {
                      const on = draft.has(s.id);
                      return (
                        <li key={s.id}>
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={on}
                            onClick={() => toggle(s.id)}
                            className="flex min-h-9 w-full items-center gap-2.5 rounded-lg px-1.5 text-left text-[13px] hover:bg-[#F4F6F9] focus-visible:outline-2 focus-visible:outline-[#1D5296]"
                          >
                            <span className={cn("grid size-4 shrink-0 place-items-center rounded-[4px] border", on ? "border-[#1D5296] bg-[#1D5296] text-white" : "border-[#B8C2CF] bg-white")}>
                              {on ? <Check className="size-2.5" strokeWidth={3} aria-hidden /> : null}
                            </span>
                            <span className={cn("min-w-0 [overflow-wrap:anywhere]", !s.active && "text-[#5E6B7E]")}>
                              {s.name}
                              {s.active ? "" : " · off the service list"}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="py-8 text-center text-sm text-[#5E6B7E]">{groups.length ? "No services match." : "No active dental services on the service list yet. Add them in Settings › Services & prices."}</p>
      )}
      {footer}
    </div>
  );
}
