"use client";

import { useId, useOptimistic, useSyncExternalStore, useState, useTransition, type MouseEvent, type ReactNode } from "react";
import { ChevronRight, Pencil, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { ActionsMenu } from "@/components/shared/actions-menu";
import { Modal } from "@/components/shared/modal";
import { Pill } from "@/components/shared/pill";
import { Switch } from "@/components/shared/switch";
import { cn } from "@/lib/utils";
import { changeTreatmentCategoryAction, countUpcomingBookingsAction, setServiceActiveAction } from "@backend/features/catalog/catalog.controller";
import type { BookingUsageInput, CategoryChange } from "@backend/features/catalog/catalog.schema";
import type { ServicesTableRow, ServicesTable as TableData } from "@backend/features/catalog/catalog.types";
import type { ActionResult } from "@backend/lib/api/response";
import type { KeyedEntry } from "@backend/lib/keyed-list";
import { formatDuration, groupLabel, groupServices, matchParts, visibleGroups, type VisibleGroup } from "../services-table-model";
import { ServiceForm } from "./service-form";
import { CategoryNameDialog, DeleteCategoryDialog, TurnOffDialog } from "./services-table-dialogs";
import { buttonClass } from "./team/team-workspace";
import { callAction } from "@/lib/call-action";

const SAVE_FAILED = "Couldn't save. Try again.";
const OFF_CATEGORY_HINT = "Turn on the category to book this service.";
const OPEN_STORAGE_KEY = "settings.services.open";

// Open categories live in session storage, not the URL: changing the URL makes the next save's refresh reload the page and jump to the top.
const openListeners = new Set<() => void>();
function subscribeOpenKeys(listener: () => void) {
  openListeners.add(listener);
  return () => void openListeners.delete(listener);
}
function writeOpenKeys(keys: string[]) {
  sessionStorage.setItem(OPEN_STORAGE_KEY, keys.join(","));
  openListeners.forEach((listener) => listener());
}

type Change = { type: "category"; change: CategoryChange } | { type: "service"; id: string; active: boolean };

/** The table as it will be once a change saves; a failed save drops this and the server's data shows again. */
function applyChange(table: TableData, change: Change): TableData {
  if (change.type === "service")
    return {
      ...table,
      services: table.services.map((s) => (s.id === change.id ? { ...s, active: change.active } : s)),
    };
  const c = change.change;
  if (c.type === "add") return table;
  const index = table.categories.findIndex((x) => x.key === c.key);
  if (index < 0) return table;
  const categories = [...table.categories];
  if (c.type === "rename") categories[index] = { ...categories[index], label: c.label };
  if (c.type === "active") categories[index] = { ...categories[index], active: c.active };
  if (c.type === "delete") categories.splice(index, 1);
  if (c.type === "move") {
    const target = index + (c.direction === "up" ? -1 : 1);
    if (target >= 0 && target < categories.length) [categories[index], categories[target]] = [categories[target], categories[index]];
  }
  return { ...table, categories };
}

type Dialog =
  | { kind: "name"; category: KeyedEntry | null }
  | { kind: "delete"; category: KeyedEntry; services: number }
  | {
      kind: "service";
      service: ServicesTableRow | null;
      categoryKey: string | null;
    }
  | {
      kind: "turn-off";
      name: string;
      noun: string;
      bookings: number;
      onConfirm: () => void;
    };

function Highlight({ text, query }: { text: string; query: string }) {
  return (
    <>
      {matchParts(text, query).map((part, i) =>
        part.match ? (
          <mark key={i} className="rounded-sm bg-[#FDE3BD] text-inherit">
            {part.text}
          </mark>
        ) : (
          part.text
        ),
      )}
    </>
  );
}

/** The count of assigned dentists; hovering or tapping it shows their names. */
function DentistCount({ names }: { names: string[] }) {
  const id = useId();
  if (!names.length) return <span className="text-[#8A97A8]">0</span>;
  return (
    <span className="group relative inline-flex">
      <button
        type="button"
        aria-describedby={id}
        className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-[#EEF4FC] px-2 text-[13px] font-medium text-[#1D5296] before:absolute before:-inset-2 before:content-[''] hover:bg-[#DCE8F8] focus-visible:outline-2 focus-visible:outline-[#1D5296]"
      >
        {names.length}
      </button>
      <span
        role="tooltip"
        id={id}
        className="invisible absolute bottom-full left-1/2 z-20 w-max max-w-56 -translate-x-1/2 rounded-xl bg-[#0E2A47] px-3 py-2 text-xs text-white opacity-0 transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
      >
        {names.join(", ")}
      </span>
    </span>
  );
}

const cell = {
  time: "w-28 max-[599px]:hidden",
  dentists: "w-24 text-center max-[767px]:hidden",
  status: "w-44 max-[599px]:w-14",
  actions: "w-14 pr-1",
};

const iconButton = "grid size-11 place-items-center rounded-full text-[#8A97A8] hover:bg-[#EEF1F5] hover:text-[#0E2A47] focus-visible:outline-2 focus-visible:outline-[#1D5296]";

// One status from the on/off switch and the "Available for appointment booking" setting.
function serviceStatus(s: ServicesTableRow) {
  if (!s.active) return { text: "Off", className: "text-[#8A97A8]" };
  if (!s.bookable) return { text: "Not bookable", className: "text-[#7A4A0B]" };
  return { text: "Active", className: "text-[#1F7A4C]" };
}

interface ServicesTableProps {
  table: TableData;
  canEdit: boolean;
  /** Category keys from ?open=, opened when this tab hasn't saved its own choice yet. */
  initialOpen: string[];
}

/** Settings › Services: categories as rows that expand to their services; every change saves as it is made. */
export function ServicesTable({ table, canEdit, initialOpen }: ServicesTableProps) {
  const [data, applyOptimistic] = useOptimistic(table, applyChange);
  const [, startTransition] = useTransition();
  const [saving, setSaving] = useState(0);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const fallbackOpen = initialOpen.join(",");
  const openKeys = useSyncExternalStore(subscribeOpenKeys, () => sessionStorage.getItem(OPEN_STORAGE_KEY) ?? fallbackOpen, () => fallbackOpen);
  const open = new Set(openKeys.split(",").filter(Boolean));
  // Categories opened by a search match that the user closed again; cleared when the search changes.
  const [closedInSearch, setClosedInSearch] = useState(() => new Set<string>());
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const offHintId = useId();

  const groups = groupServices(data.categories, data.services);
  const shown = visibleGroups(groups, query);
  const isOpen = (g: VisibleGroup) => (g.matchedByService ? !closedInSearch.has(g.key) : open.has(g.key));
  const allOpen = shown.length > 0 && shown.every(isOpen);

  const updateOpen = (next: Set<string>) => writeOpenKeys([...next]);

  function toggle(g: VisibleGroup) {
    const set = g.matchedByService ? closedInSearch : open;
    const next = new Set(set);
    if (next.has(g.key)) next.delete(g.key);
    else next.add(g.key);
    if (g.matchedByService) setClosedInSearch(next);
    else updateOpen(next);
  }

  function toggleAll() {
    const keys = shown.map((g) => g.key);
    if (allOpen) {
      updateOpen(new Set([...open].filter((k) => !keys.includes(k))));
      setClosedInSearch(new Set(shown.filter((g) => g.matchedByService).map((g) => g.key)));
      return;
    }
    updateOpen(new Set([...open, ...keys]));
    setClosedInSearch(new Set());
  }

  function search(value: string) {
    setQuery(value);
    setClosedInSearch(new Set());
  }

  function save(change: Change, run: () => Promise<ActionResult<unknown>>) {
    startTransition(async () => {
      applyOptimistic(change);
      setSaving((n) => n + 1);
      const result = await callAction(run);
      setSaving((n) => n - 1);
      setFailed(!result.success);
      if (!result.success) toast.error(SAVE_FAILED, { description: result.error.message });
    });
  }

  const changeCategory = (change: CategoryChange) => save({ type: "category", change }, () => changeTreatmentCategoryAction(change));

  /** Switching off asks first only when upcoming bookings use it; they stay booked either way. */
  async function confirmTurnOff(usage: BookingUsageInput, name: string, noun: string, apply: () => void) {
    const result = await callAction(() => countUpcomingBookingsAction(usage));
    if (!result.success)
      return void toast.error(SAVE_FAILED, {
        description: result.error.message,
      });
    if (!result.data) return apply();
    setDialog({
      kind: "turn-off",
      name,
      noun,
      bookings: result.data,
      onConfirm: apply,
    });
  }

  function setServiceActive(service: ServicesTableRow, active: boolean) {
    const apply = () => save({ type: "service", id: service.id, active }, () => setServiceActiveAction(service.id, active));
    if (active) apply();
    else void confirmTurnOff({ serviceId: service.id }, service.name, "service", apply);
  }

  async function addCategory(label: string): Promise<string | null> {
    setSaving((n) => n + 1);
    const result = await callAction(() => changeTreatmentCategoryAction({ type: "add", label }));
    setSaving((n) => n - 1);
    if (!result.success) return result.error.message;
    setDialog(null);
    return null;
  }

  function categoryActions(category: KeyedEntry, services: number) {
    const index = data.categories.findIndex((c) => c.key === category.key);
    const turnOn = {
      label: "Turn on category",
      onSelect: () => changeCategory({ type: "active", key: category.key, active: true }),
    };
    return [
      ...(category.active ? [] : [turnOn]),
      {
        label: "Rename",
        onSelect: () => setDialog({ kind: "name", category }),
      },
      {
        label: "Add service to this category",
        disabled: !category.active,
        onSelect: () =>
          setDialog({
            kind: "service",
            service: null,
            categoryKey: category.key,
          }),
      },
      {
        label: "Move up",
        disabled: index <= 0,
        onSelect: () => changeCategory({ type: "move", key: category.key, direction: "up" }),
      },
      {
        label: "Move down",
        disabled: index >= data.categories.length - 1,
        onSelect: () =>
          changeCategory({
            type: "move",
            key: category.key,
            direction: "down",
          }),
      },
      {
        label: "Delete",
        danger: true,
        onSelect: () => setDialog({ kind: "delete", category, services }),
      },
    ];
  }

  // Clicking anywhere on a category row opens it, except on its own controls.
  const onRowClick = (g: VisibleGroup) => (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest("button, a, input, [role=menu]")) return;
    toggle(g);
  };

  let saveStatus: ReactNode = "Saved automatically";
  if (saving > 0) saveStatus = "Saving…";
  else if (failed) saveStatus = <span className="text-[#A1301F]">{"The last change couldn't be saved."}</span>;

  return (
    <section aria-labelledby="services-title" className="glass-card flex min-w-0 flex-col gap-4 rounded-[24px] p-[22px] max-[720px]:p-4">
      <p id={offHintId} className="sr-only">
        {OFF_CATEGORY_HINT}
      </p>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-1">
          <h2 id="services-title" className="text-xl font-normal">
            Services
          </h2>
          <p className="text-xs leading-[1.5] text-[#46566B]">
            {data.categories.length} categories · {data.services.length} services. Expand a category to manage its services.
          </p>
        </div>
        {canEdit ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setDialog({ kind: "name", category: null })} className={buttonClass.soft}>
              Add category
            </button>
            <button type="button" onClick={() => setDialog({ kind: "service", service: null, categoryKey: null })} className={buttonClass.primary}>
              Add service
            </button>
          </div>
        ) : null}
      </div>

      <div role="search" aria-label="Find services" className="flex flex-wrap items-center gap-2">
        <label className="relative flex min-w-0 flex-[1_1_240px] items-center">
          <Search className="pointer-events-none absolute left-3 size-4 text-[#5E6B7E]" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Search services and categories"
            aria-label="Search services and categories"
            className="h-11 w-full rounded-full border border-[#D5DCE5] bg-white pr-3 pl-9 text-sm outline-none focus-visible:border-[#1D5296] focus-visible:ring-3 focus-visible:ring-[#1D5296]/15"
          />
        </label>
        <button type="button" onClick={toggleAll} disabled={!shown.length} className={cn(buttonClass.soft, "h-11")}>
          {allOpen ? "Collapse all" : "Expand all"}
        </button>
      </div>

      {shown.length ? (
        <div className="rounded-2xl border border-[#E3E8EF] bg-white/80">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">Service categories and their services</caption>
            <thead>
              <tr className="border-b border-[#E3E8EF] bg-[#F7F9FC] text-left text-[11px] tracking-[0.06em] text-[#5E6B7E] uppercase [&>th]:py-3 [&>th:first-child]:rounded-tl-2xl [&>th:last-child]:rounded-tr-2xl">
                <th scope="col" className="w-12">
                  <span className="sr-only">Expand</span>
                </th>
                <th scope="col" className="font-normal">
                  Category / service
                </th>
                <th scope="col" className={cn(cell.time, "font-normal")}>
                  Time
                </th>
                <th scope="col" className={cn(cell.dentists, "font-normal")}>
                  Dentists
                </th>
                <th scope="col" className={cn(cell.status, "font-normal")}>
                  Status
                </th>
                <th scope="col" className={cell.actions}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            {shown.map((g) => {
              const expanded = isOpen(g);
              const label = groupLabel(g);
              const category = g.category;
              const categoryOff = category ? !category.active : false;
              const canAdd = canEdit && !!category && category.active;
              const childIds = [...g.services.map((s) => `service-${s.id}`), ...(canAdd ? [`add-${g.key}`] : [])];
              return (
                <tbody key={g.key} className="border-b border-[#EDF0F4] last:border-b-0">
                  <tr
                    onClick={onRowClick(g)}
                    className={cn("cursor-pointer transition-colors hover:bg-[#F7F9FC]", expanded && "bg-[#F1F6FD] shadow-[inset_3px_0_0_#1D5296] hover:bg-[#F1F6FD]")}
                  >
                    <td className="py-1 pl-1">
                      <button
                        type="button"
                        aria-expanded={expanded}
                        aria-controls={childIds.join(" ") || undefined}
                        aria-label={label}
                        onClick={() => toggle(g)}
                        className="grid size-11 place-items-center rounded-full text-[#46566B] hover:bg-[#E3ECF8] focus-visible:outline-2 focus-visible:outline-[#1D5296]"
                      >
                        <ChevronRight className={cn("size-4 transition-transform duration-200", expanded && "rotate-90 text-[#1D5296]")} aria-hidden />
                      </button>
                    </td>
                    <td className="py-1 pr-2">
                      <span className="flex min-h-12 items-center gap-2.5">
                        <span className={cn("min-w-0 text-[15px] font-medium break-words", expanded && "text-[#1D5296]")}>
                          <Highlight text={label} query={query} />
                          <Pill tone="muted" className="ml-2 align-middle font-normal">
                            {g.total}
                            <span className="sr-only">{g.total === 1 ? " service" : " services"}</span>
                          </Pill>
                          {categoryOff ? (
                            <Pill tone="amber" className="ml-1.5 align-middle font-normal">
                              Off
                            </Pill>
                          ) : null}
                        </span>
                      </span>
                    </td>
                    <td className={cell.time} />
                    <td className={cn(cell.dentists, "text-[13px] text-[#46566B]")}>{g.dentistCount || <span className="text-[#8A97A8]">0</span>}</td>
                    <td className={cell.status} />
                    <td className={cell.actions}>
                      {category && canEdit ? <ActionsMenu label={`Actions for ${category.label}`} actions={categoryActions(category, g.total)} /> : null}
                    </td>
                  </tr>
                  {g.services.map((s) => (
                    <tr
                      key={s.id}
                      id={`service-${s.id}`}
                      hidden={!expanded}
                      className="border-t border-[#F0F2F6] shadow-[inset_3px_0_0_#C9DAF0] transition-colors hover:bg-[#FAFBFD]"
                    >
                      <td />
                      <td className="py-1 pr-2 pl-3">
                        <span className="flex min-h-11 flex-col justify-center">
                          <span className={cn("break-words", !s.active && "text-[#5E6B7E]")}>
                            <Highlight text={s.name} query={query} />
                          </span>
                          <span className="text-xs text-[#5E6B7E] min-[600px]:hidden">
                            {formatDuration(s.durationMinutes)}
                            {canEdit && s.active && !s.bookable ? " · Not bookable" : null}
                          </span>
                        </span>
                      </td>
                      <td className={cn(cell.time, "text-[13px] text-[#46566B] tabular-nums")}>{formatDuration(s.durationMinutes)}</td>
                      <td className={cn(cell.dentists, "text-[13px]")}>
                        <DentistCount names={s.dentists} />
                      </td>
                      <td className={cell.status}>
                        <span className="flex items-center gap-2.5">
                          {canEdit ? (
                            <Switch
                              checked={s.active}
                              label={`${s.name} active`}
                              onChange={(active) => setServiceActive(s, active)}
                              className={categoryOff ? "opacity-50" : undefined}
                              title={categoryOff ? OFF_CATEGORY_HINT : undefined}
                              aria-describedby={categoryOff ? offHintId : undefined}
                            />
                          ) : null}
                          <span className={cn("text-[13px] font-medium", serviceStatus(s).className, canEdit && "max-[599px]:sr-only")}>{serviceStatus(s).text}</span>
                        </span>
                      </td>
                      <td className={cell.actions}>
                        {canEdit ? (
                          <button
                            type="button"
                            aria-label={`Edit ${s.name}`}
                            onClick={() =>
                              setDialog({
                                kind: "service",
                                service: s,
                                categoryKey: s.categoryKey,
                              })
                            }
                            className={iconButton}
                          >
                            <Pencil className="size-4" aria-hidden />
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                  {canAdd && category ? (
                    <tr id={`add-${g.key}`} hidden={!expanded} className="border-t border-[#F0F2F6] shadow-[inset_3px_0_0_#C9DAF0]">
                      <td />
                      <td colSpan={5} className="py-1 pl-1">
                        <button
                          type="button"
                          onClick={() =>
                            setDialog({
                              kind: "service",
                              service: null,
                              categoryKey: category.key,
                            })
                          }
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-[13px] font-medium text-[#1D5296] hover:bg-[#EEF4FC] focus-visible:outline-2 focus-visible:outline-[#1D5296]"
                        >
                          <Plus className="size-4" aria-hidden />
                          Add service to this category
                        </button>
                      </td>
                    </tr>
                  ) : null}
                  {!g.services.length && !canAdd ? (
                    <tr hidden={!expanded}>
                      <td />
                      <td colSpan={5} className="py-3 pl-5 text-[13px] text-[#5E6B7E]">
                        No services to show here.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              );
            })}
          </table>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-[#F4F6F9] px-4 py-8 text-center text-sm text-[#46566B]">
          {query.trim() ? (
            <>
              <p>{`No services or categories match "${query.trim()}".`}</p>
              <button type="button" onClick={() => search("")} className={buttonClass.soft}>
                Clear search
              </button>
            </>
          ) : (
            <p>No service categories yet.</p>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5E6B7E]">
        <span>
          Showing {shown.length} of {groups.length} categories
        </span>
        <span role="status" aria-live="polite">
          {canEdit ? saveStatus : "View only. Ask someone with Settings access to make changes."}
        </span>
      </div>

      {dialog?.kind === "name" ? (
        <CategoryNameDialog
          category={dialog.category}
          takenLabels={data.categories.map((c) => c.label)}
          onClose={() => setDialog(null)}
          onSave={async (label) => {
            const category = dialog.category;
            if (!category) return addCategory(label);
            setDialog(null);
            changeCategory({ type: "rename", key: category.key, label });
            return null;
          }}
        />
      ) : null}
      {dialog?.kind === "delete" ? (
        <DeleteCategoryDialog
          category={dialog.category}
          services={dialog.services}
          onClose={() => setDialog(null)}
          onDelete={() => {
            setDialog(null);
            changeCategory({ type: "delete", key: dialog.category.key });
          }}
        />
      ) : null}
      {dialog?.kind === "turn-off" ? (
        <TurnOffDialog
          name={dialog.name}
          noun={dialog.noun}
          bookings={dialog.bookings}
          onClose={() => setDialog(null)}
          onConfirm={() => {
            setDialog(null);
            dialog.onConfirm();
          }}
        />
      ) : null}
      {dialog?.kind === "service" ? (
        <Modal open onClose={() => setDialog(null)} title={dialog.service ? `Edit ${dialog.service.name}` : "Add a service"} className="w-[min(680px,calc(100vw-24px))]">
          <ServiceForm
            service={dialog.service}
            categories={data.categories}
            defaultCategoryKey={dialog.categoryKey}
            vatRegistered={false}
            onDone={() => setDialog(null)}
            onCancel={() => setDialog(null)}
          />
        </Modal>
      ) : null}
    </section>
  );
}
