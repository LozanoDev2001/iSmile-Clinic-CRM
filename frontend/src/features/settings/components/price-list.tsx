"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Search } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/shared/modal";
import { Pill } from "@/components/shared/pill";
import { cn } from "@/lib/utils";
import { BILLING_ENABLED } from "@backend/config/features";
import { restoreDefaultPriceListAction } from "@backend/features/catalog/catalog.controller";
import { SERVICE_KINDS } from "@backend/features/catalog/catalog.schema";
import { SC_PWD_DISCOUNT_RATE, VAT_RATE } from "@backend/features/billing/billing.calc";
import { SERVICE_KIND_LABELS, TAX_CLASS_LABELS, type CatalogService, type ServiceKind } from "@backend/features/catalog/catalog.types";
import type { KeyedEntry } from "@backend/lib/keyed-list";
import { ServiceForm, hhmm } from "./service-form";
import type { ActionResult } from "@backend/lib/api/response";
import { callAction } from "@/lib/call-action";

const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });
const PERCENT = 100;
const UNCATEGORIZED = "__none";
const ALL = "all";

type SortKey = "name" | "category" | "price" | "duration";
type Status = "all" | "active" | "inactive";

// Without billing the Price, HMO and Tax columns are left out.
const COLUMNS = BILLING_ENABLED
  ? "grid grid-cols-[minmax(190px,1.8fr)_minmax(130px,1fr)_100px_100px_70px_50px_90px_80px_70px] items-center gap-2.5"
  : "grid grid-cols-[minmax(190px,1.8fr)_minmax(130px,1fr)_110px_70px_80px_70px] items-center gap-2.5";
const pillButton = "h-8 rounded-full border bg-white px-3 text-xs disabled:opacity-50";
const filterControl = "h-9 rounded-full border border-[#D5DCE5] bg-white px-3 text-[13px] text-[#0E2A47] outline-none focus-visible:border-[#1D5296]";

interface PriceListProps {
  services: CatalogService[];
  categories: KeyedEntry[];
  canEdit: boolean;
  vatRegistered: boolean;
}

export function PriceList({ services, categories, canEdit, vatRegistered }: PriceListProps) {
  const router = useRouter();
  const categoryLabel = useMemo(() => new Map(categories.map((c) => [c.key, c.label])), [categories]);
  const [editing, setEditing] = useState<CatalogService | "new" | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(ALL);
  const [kind, setKind] = useState<ServiceKind | typeof ALL>(ALL);
  const [hmo, setHmo] = useState<"all" | "yes" | "no">("all");
  const [status, setStatus] = useState<Status>("active");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "category", desc: false });
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [busy, startBusy] = useTransition();

  const labelFor = (s: CatalogService) => (s.kind === "service" ? ((s.categoryKey && categoryLabel.get(s.categoryKey)) ?? "Uncategorized") : "—");
  // Category order follows the clinic's managed list, so sorting by category matches how staff arranged it.
  const categoryRank = new Map(categories.map((c, i) => [c.key, i]));

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = services.filter(
      (s) =>
        (!needle || s.name.toLowerCase().includes(needle) || (s.description ?? "").toLowerCase().includes(needle)) &&
        (category === ALL || (category === UNCATEGORIZED ? s.kind === "service" && !(s.categoryKey && categoryLabel.has(s.categoryKey)) : s.categoryKey === category)) &&
        (kind === ALL || s.kind === kind) &&
        (hmo === "all" || s.hmoCoverable === (hmo === "yes")) &&
        (status === "all" || s.active === (status === "active")),
    );
    const value = (s: CatalogService): string | number => {
      if (sort.key === "price") return s.price;
      if (sort.key === "duration") return s.durationMinutes ?? -1;
      if (sort.key === "category") return s.kind !== "service" ? 1e6 : (s.categoryKey && categoryRank.get(s.categoryKey)) ?? 1e5;
      return s.name.toLowerCase();
    };
    return [...rows].sort((a, b) => {
      const [x, y] = [value(a), value(b)];
      const order = x < y ? -1 : x > y ? 1 : a.name.localeCompare(b.name);
      return sort.desc ? -order : order;
    });
    // categoryRank is derived from categories, already a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [services, query, category, kind, hmo, status, sort, categoryLabel, categories]);

  const run = (task: () => Promise<ActionResult<unknown>>, after?: () => void) =>
    startBusy(async () => {
      const result = await callAction(task);
      if (!result.success) return void toast.error(result.error.message);
      if (result.message) toast.success(result.message);
      after?.();
      router.refresh();
    });

  const toggleSort = (key: SortKey) => setSort((s) => ({ key, desc: s.key === key ? !s.desc : false }));
  const filtered = query || category !== ALL || kind !== ALL || hmo !== "all" || status !== "active";
  const clearFilters = () => {
    setQuery("");
    setCategory(ALL);
    setKind(ALL);
    setHmo("all");
    setStatus("active");
  };

  const sortHeader = (id: SortKey, label: string) => (
    <button type="button" onClick={() => toggleSort(id)} aria-label={`Sort by ${label.toLowerCase()}`} className="inline-flex items-center gap-1 uppercase">
      {label}
      {sort.key === id ? sort.desc ? <ArrowDown className="size-3" aria-hidden /> : <ArrowUp className="size-3" aria-hidden /> : null}
    </button>
  );

  return (
    <section aria-label={BILLING_ENABLED ? "Services and prices" : "Services"} className="glass-card flex min-w-0 flex-col gap-3.5 rounded-[24px] p-[22px] max-[720px]:p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-[1_1_320px] flex-col gap-1">
          {BILLING_ENABLED ? (
            <>
              <h2 className="text-base font-semibold">Services &amp; prices</h2>
              <p className="text-xs leading-[1.5] text-[#46566B]">
                The price list used for bookings, checkout and every sales invoice. Changing a price never changes past invoices. Which dentists perform each service is set per dentist in Team &amp; roles.{" "}
                {vatRegistered
                  ? `VAT-able prices include ${VAT_RATE * PERCENT}% VAT; VAT-exempt items carry none. Senior citizens and PWDs get VAT removed and their ${SC_PWD_DISCOUNT_RATE * PERCENT}% discount at checkout.`
                  : "The clinic is not VAT-registered, so the price here is what the patient pays."}
              </p>
            </>
          ) : (
            <>
              <h2 className="text-base font-semibold">Services</h2>
              <p className="text-xs leading-[1.5] text-[#46566B]">
                The list of services used for bookings and the patient booking page. Which dentists perform each service is set per dentist in Team &amp; roles.
              </p>
            </>
          )}
        </div>
        {canEdit ? (
          <button type="button" onClick={() => setEditing("new")} className="fill-orange h-[42px] rounded-full px-[18px] text-[13px] font-semibold text-[#0E2A47] hover:brightness-105">
            {BILLING_ENABLED ? "+ Add service or item" : "+ Add service"}
          </button>
        ) : null}
      </div>

      <div role="search" aria-label="Find services" className="flex flex-wrap items-center gap-2">
        <label className="relative flex min-w-[220px] flex-[1_1_220px] items-center">
          <Search className="pointer-events-none absolute left-3 size-4 text-[#5E6B7E]" aria-hidden />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={BILLING_ENABLED ? "Search services and items" : "Search services"} aria-label={BILLING_ENABLED ? "Search services and items" : "Search services"} className={cn(filterControl, "w-full pl-9")} />
        </label>
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Service category" className={filterControl}>
          <option value={ALL}>All service categories</option>
          {categories.map((c) => (
            <option key={c.key} value={c.key}>
              {c.label}
              {c.active ? "" : " (off)"}
            </option>
          ))}
          <option value={UNCATEGORIZED}>Uncategorized</option>
        </select>
        <select value={kind} onChange={(e) => setKind(e.target.value as ServiceKind | typeof ALL)} aria-label="Type" className={filterControl}>
          {BILLING_ENABLED ? (
            <>
              <option value={ALL}>All types</option>
              {SERVICE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {SERVICE_KIND_LABELS[k]}
                </option>
              ))}
            </>
          ) : (
            <option value={ALL}>{SERVICE_KIND_LABELS.service}</option>
          )}
        </select>
        {BILLING_ENABLED ? (
          <select value={hmo} onChange={(e) => setHmo(e.target.value as "all" | "yes" | "no")} aria-label="HMO eligibility" className={filterControl}>
            <option value="all">HMO: any</option>
            <option value="yes">HMO eligible</option>
            <option value="no">Not HMO eligible</option>
          </select>
        ) : null}
        <select value={status} onChange={(e) => setStatus(e.target.value as Status)} aria-label="Status" className={filterControl}>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="all">Any status</option>
        </select>
        {filtered ? (
          <button type="button" onClick={clearFilters} className="text-[13px] text-[#1D5296] underline underline-offset-[3px]">
            Clear
          </button>
        ) : null}
      </div>

      <div className="overflow-x-auto">
        <div role="table" aria-label={BILLING_ENABLED ? "Price list" : "Services"} aria-rowcount={shown.length + 1} className={cn("flex flex-col", BILLING_ENABLED ? "min-w-[1040px]" : "min-w-[720px]")}>
          <div role="row" className={cn(COLUMNS, "border-b-[1.5px] border-[#0E2A47] px-1 py-2 text-[11px] tracking-[0.06em] text-[#5E6B7E]")}>
            <span role="columnheader">
              {sortHeader("name", BILLING_ENABLED ? "Service or item" : "Service")}
            </span>
            <span role="columnheader">
              {sortHeader("category", "Service Category")}
            </span>
            <span role="columnheader" className="uppercase">Type</span>
            {BILLING_ENABLED ? (
              <span role="columnheader" className="text-right">
                {sortHeader("price", "Price")}
              </span>
            ) : null}
            <span role="columnheader">
              {sortHeader("duration", "Time")}
            </span>
            {BILLING_ENABLED ? (
              <>
                <span role="columnheader" className="uppercase">HMO</span>
                <span role="columnheader" className="uppercase">Tax</span>
              </>
            ) : null}
            <span role="columnheader" className="uppercase">Status</span>
            <span role="columnheader">
              <span className="sr-only">Actions</span>
            </span>
          </div>
          {shown.map((s) => (
            <div role="row" key={s.id} className={cn(COLUMNS, "border-b border-[#EDF0F4] px-1 py-2", !s.active && "text-[#5E6B7E]")}>
              <span role="cell" className="flex min-w-0 flex-col text-sm">
                <span className="[overflow-wrap:anywhere]">{s.name}</span>
                {s.description ? <span className="line-clamp-1 text-[11px] text-[#5E6B7E]">{s.description}</span> : null}
              </span>
              <span role="cell" className="text-xs text-[#46566B]">{labelFor(s)}</span>
              <span role="cell" className="text-xs text-[#46566B]">
                {SERVICE_KIND_LABELS[s.kind]}
                {s.kind === "service" && !s.bookable ? <span className="block text-[11px] text-[#7A4300]">Not bookable</span> : null}
              </span>
              {BILLING_ENABLED ? (
                <span role="cell" className="text-right text-sm tabular-nums">
                  {s.price > 0 ? peso.format(s.price) : <Pill tone="amber">Price needed</Pill>}
                </span>
              ) : null}
              <span role="cell" className="text-[13px] tabular-nums">{s.durationMinutes ? hhmm(s.durationMinutes) : "—"}</span>
              {BILLING_ENABLED ? (
                <>
                  <span role="cell" className="text-xs text-[#46566B]">{s.hmoCoverable ? "Yes" : "No"}</span>
                  <span role="cell" className="text-xs text-[#46566B]">{vatRegistered ? TAX_CLASS_LABELS[s.taxClass] : "Non-VAT"}</span>
                </>
              ) : null}
              <span role="cell">{s.active ? <Pill tone="green">Active</Pill> : <Pill tone="muted">Inactive</Pill>}</span>
              <span role="cell" className="flex justify-end gap-1.5">
                {canEdit ? (
                  <button type="button" aria-label={`Edit ${s.name}`} onClick={() => setEditing(s)} className={cn(pillButton, "border-[#D5DCE5] text-[#0E2A47] hover:bg-[#F4F6F9]")}>
                    Edit
                  </button>
                ) : null}
              </span>
            </div>
          ))}
          {shown.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#5E6B7E]">{services.length ? "Nothing matches these filters." : BILLING_ENABLED ? "Nothing on the price list yet. Add a service or item to start." : "No services yet. Add a service to start."}</p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5E6B7E]">
        <span>
          Showing {shown.length} of {services.length} {BILLING_ENABLED ? "services and items" : "services"} · {BILLING_ENABLED ? "items" : "services"} with history are deactivated, never deleted
          {canEdit ? "" : BILLING_ENABLED ? " · only people with full Settings access can change prices" : " · only people with full Settings access can change services"}
        </span>
        {!canEdit || !BILLING_ENABLED ? null : confirmRestore ? (
          <span className="flex flex-wrap items-center gap-2">
            Reset the standard items to their default prices? Your own items and categories stay.
            <button type="button" disabled={busy} onClick={() => run(restoreDefaultPriceListAction, () => setConfirmRestore(false))} className={cn(pillButton, "border-[#0E2A47] bg-[#0E2A47] text-white")}>
              {busy ? "Restoring…" : "Restore"}
            </button>
            <button type="button" disabled={busy} onClick={() => setConfirmRestore(false)} className={cn(pillButton, "border-[#D5DCE5] text-[#0E2A47]")}>
              Cancel
            </button>
          </span>
        ) : (
          <button type="button" onClick={() => setConfirmRestore(true)} className="text-[#1D5296] underline underline-offset-[3px]">
            Restore the default price list
          </button>
        )}
      </div>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === "new" ? (BILLING_ENABLED ? "Add a service or item" : "Add a service") : editing ? `Edit ${editing.name}` : ""} className="w-[min(680px,calc(100vw-24px))]">
        {editing ? (
          <ServiceForm
            key={editing === "new" ? "new" : editing.id}
            service={editing === "new" ? null : editing}
            categories={categories}
            vatRegistered={vatRegistered}
            onDone={() => {
              setEditing(null);
              router.refresh();
            }}
            onCancel={() => setEditing(null)}
          />
        ) : null}
      </Modal>
    </section>
  );
}
