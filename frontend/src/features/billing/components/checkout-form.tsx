"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { selectClass } from "@/components/forms/styles";
import { formatShortDate } from "@/features/appointments/calendar-state";
import { PatientPicker, type PatientChoice } from "@/features/patients/components/patient-picker";
import { cn } from "@/lib/utils";
import { SC_PWD_DISCOUNT_RATE, VAT_RATE, calculateInvoice, type DiscountType } from "@backend/features/billing/billing.calc";
import { checkoutAction, checkoutPatientAction } from "@backend/features/billing/billing.controller";
import type { CheckoutContext, CheckoutInput, CheckoutPatient, CheckoutVisit } from "@backend/features/billing/billing.types";
import { SERVICE_KINDS } from "@backend/features/catalog/catalog.schema";
import { SERVICE_KIND_LABELS } from "@backend/features/catalog/catalog.types";
import { METHOD_LABELS, formatWhen, peso } from "../format";
import { PaymentFields, emptyPayment, type PaymentDraft } from "./payment-fields";
import { callAction } from "@/lib/call-action";

const SENIOR_AGE = 60;
const MAX_QTY = 99;
const DISCOUNT_PERCENT = SC_PWD_DISCOUNT_RATE * 100;

type Payer = "self" | "hmo";

interface Line {
  key: number;
  serviceId: string;
  qty: number;
  toothCode: string;
}

const card = "glass-card flex flex-col gap-3 rounded-[24px] p-5";
const fieldLabel = "flex flex-col gap-1.5 text-xs text-[#46566B]";

const FIRST_LINE_KEY = 1;

// Keys below FIRST_LINE_KEY never collide with lines added by hand, which count up from it.
const linesFor = (visit: CheckoutVisit | null, serviceIds: Set<string>): Line[] =>
  (visit?.serviceIds ?? []).filter((id) => serviceIds.has(id)).map((serviceId, i) => ({ key: FIRST_LINE_KEY - 1 - i, serviceId, qty: 1, toothCode: "" }));

const defaultDiscount = (patient: CheckoutPatient | null): DiscountType => {
  if (!patient?.scPwdId) return "none";
  return (patient.age ?? 0) >= SENIOR_AGE ? "sc" : "pwd";
};

function Row({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: "red" | "blue" | "muted" }) {
  return (
    <div className={cn("flex justify-between gap-3 text-[13px]", strong && "text-base font-semibold", tone === "red" && "text-[#B42318]", tone === "blue" && "text-[#1D5296]", tone === "muted" && "text-[#5E6B7E]")}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

function CardHeader({ title, note }: { title: string; note?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="text-[15px] font-semibold">{title}</h2>
      {note ? <span className="text-xs text-[#5E6B7E]">{note}</span> : null}
    </div>
  );
}

export function CheckoutForm({ context, today }: { context: CheckoutContext; today: string }) {
  const router = useRouter();
  const { appointment, services, dentists, vatRegistered, nextNumber, patientCount } = context;
  const byId = new Map(services.map((s) => [s.id, s]));

  const serviceIds = new Set(byId.keys());

  const [patient, setPatient] = useState<CheckoutPatient | null>(context.patient);
  const [visit, setVisit] = useState<CheckoutVisit | null>(appointment ?? context.patient?.visits[0] ?? null);
  const [dentistId, setDentistId] = useState(visit?.dentistId ?? "");
  const [lines, setLines] = useState<Line[]>(() => linesFor(visit, serviceIds));
  const [nextKey, setNextKey] = useState(FIRST_LINE_KEY + 1);
  const [payer, setPayer] = useState<Payer>("self");
  const [discountType, setDiscountType] = useState<DiscountType>(() => defaultDiscount(context.patient));
  const [discountIdNo, setDiscountIdNo] = useState(context.patient?.scPwdId ?? "");
  const [loaNo, setLoaNo] = useState("");
  const [payLater, setPayLater] = useState(false);
  const [payment, setPayment] = useState<PaymentDraft>(() => emptyPayment(0));
  const [amountTyped, setAmountTyped] = useState(false);
  const [error, setError] = useState("");
  const [loadingPatient, startLoadingPatient] = useTransition();
  const [saving, startSaving] = useTransition();
  const pickedId = useRef<string | null>(null);

  const hmo = payer === "hmo";
  const totals = calculateInvoice({
    lines: lines.map((l) => ({ unitPrice: byId.get(l.serviceId)?.price ?? 0, qty: l.qty, hmoCoverable: byId.get(l.serviceId)?.hmoCoverable ?? false })),
    discountType,
    hmo,
    vatRegistered,
  });
  const nothingToPay = lines.length > 0 && totals.patientDue === 0;
  // The amount follows what the patient owes until staff type their own.
  const draft: PaymentDraft = amountTyped ? payment : { ...payment, amount: totals.patientDue > 0 ? totals.patientDue.toFixed(2) : "" };
  const paying = !payLater && totals.patientDue > 0;

  const chooseVisit = (next: CheckoutVisit | null) => {
    setVisit(next);
    setLines(linesFor(next, serviceIds));
    setDentistId(next?.dentistId ?? "");
  };

  const choosePatient = (choice: PatientChoice | null) => {
    pickedId.current = choice?.id ?? null;
    const reset = (next: CheckoutPatient | null) => {
      setPatient(next);
      setPayer("self");
      setDiscountType(defaultDiscount(next));
      setDiscountIdNo(next?.scPwdId ?? "");
      setLoaNo("");
      chooseVisit(next?.visits[0] ?? null);
    };
    if (!choice) return reset(null);
    startLoadingPatient(async () => {
      const result = await callAction(() => checkoutPatientAction(choice.id));
      if (pickedId.current !== choice.id) return;
      if (!result.success) {
        toast.error(result.error.message);
        return;
      }
      reset(result.data);
    });
  };

  const changePayment = (next: PaymentDraft) => {
    if (next.amount !== draft.amount) setAmountTyped(true);
    setPayment(next);
  };

  const updateLine = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const addLine = (serviceId: string) => {
    if (!serviceId) return;
    setLines((ls) => [...ls, { key: nextKey, serviceId, qty: 1, toothCode: "" }]);
    setNextKey((k) => k + 1);
  };

  const issue = () => {
    if (!patient) return;
    setError("");
    const input: CheckoutInput = {
      patientId: patient.id,
      appointmentId: visit?.id ?? null,
      dentistId: dentistId || null,
      lines: lines.map((l) => ({ serviceId: l.serviceId, qty: l.qty, toothCode: l.toothCode.trim() || null })),
      discountType,
      discountIdNo: discountType === "none" ? null : discountIdNo,
      hmo,
      loaNo: hmo ? loaNo : null,
      payment: paying ? { method: draft.method, amount: draft.amount, reference: draft.reference || null } : null,
    };
    startSaving(async () => {
      const result = await callAction(() => checkoutAction(input));
      if (!result.success) {
        const fieldMessage = Object.values(result.error.fields ?? {})[0]?.[0];
        setError(fieldMessage ?? result.error.message);
        return;
      }
      toast.success(`Invoice ${result.data.number} issued.`);
      router.push(`/billing/invoices/${result.data.id}`);
    });
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px] xl:items-start">
      <div className="flex min-w-0 flex-col gap-4">
        <section aria-label="Invoice details" className={card}>
          <CardHeader title="Invoice details" />
          <div className={fieldLabel}>
            <label htmlFor="invoice-patient">Patient name</label>
            {appointment && patient ? (
              <p className="flex h-12 items-center justify-between gap-3 rounded-full border border-[#D5DCE5] bg-white px-[18px] text-[15px]">
                <span className="truncate">
                  {patient.name} <span className="text-xs text-[#5E6B7E]">{patient.patientNo}</span>
                </span>
                <span className="text-xs text-[#5E6B7E]">Visit {formatWhen(appointment.startsAt)}</span>
              </p>
            ) : (
              <>
                <PatientPicker inputId="invoice-patient" value={patient} onChange={choosePatient} />
                <span className="text-[11px] text-[#5E6B7E]">{loadingPatient ? "Loading the patient's details…" : `Start typing · suggestions come from the ${patientCount} patients on file`}</span>
              </>
            )}
          </div>

          {!appointment && patient && patient.visits.length > 0 ? (
            <label className={fieldLabel}>
              Completed visit
              <select value={visit?.id ?? ""} onChange={(e) => chooseVisit(patient.visits.find((v) => v.id === e.target.value) ?? null)} className={selectClass}>
                {patient.visits.map((v) => (
                  <option key={v.id} value={v.id}>
                    {formatWhen(v.startsAt)}
                    {v.serviceIds.length ? ` · ${v.serviceIds.map((id) => byId.get(id)?.name ?? "Removed service").join(", ")}` : ""}
                  </option>
                ))}
                <option value="">No visit · items only</option>
              </select>
            </label>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className={fieldLabel}>
              Attending dentist
              <select value={dentistId} onChange={(e) => setDentistId(e.target.value)} className={selectClass}>
                <option value="">Choose a dentist</option>
                {dentists.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <div className={fieldLabel}>
              <span>Invoice date</span>
              <p className="flex h-12 items-center rounded-full border border-[#D5DCE5] bg-[#F8FAFC] px-[18px] text-[15px]">
                {formatShortDate(today)} {today.slice(0, 4)} · today
              </p>
            </div>
            <label className={fieldLabel}>
              Payer
              <select
                value={payer}
                disabled={!patient?.payer}
                onChange={(e) => {
                  const next = e.target.value as Payer;
                  setPayer(next);
                  if (next === "hmo") setDiscountType("none");
                }}
                className={selectClass}
              >
                <option value="self">Self-pay · patient pays</option>
                {patient?.payer ? <option value="hmo">{patient.payer.name} · HMO</option> : null}
              </select>
            </label>
            <label className={fieldLabel}>
              Discount
              <select value={discountType} disabled={hmo} onChange={(e) => setDiscountType(e.target.value as DiscountType)} className={selectClass}>
                <option value="none">No discount</option>
                <option value="sc">Senior citizen · {DISCOUNT_PERCENT}%</option>
                <option value="pwd">PWD · {DISCOUNT_PERCENT}%</option>
              </select>
            </label>
          </div>

          {discountType !== "none" ? (
            <label className={fieldLabel}>
              {discountType === "sc" ? "Senior citizen" : "PWD"} ID no.
              <input value={discountIdNo} onChange={(e) => setDiscountIdNo(e.target.value)} className={selectClass} />
              <span className="text-[11px] text-[#5E6B7E]">
                {DISCOUNT_PERCENT}% off{vatRegistered ? " and VAT-exempt" : ""}. Keep a copy of the ID with the invoice.
              </span>
            </label>
          ) : null}
          {hmo ? (
            <label className={fieldLabel}>
              Letter of authorization (LOA) no.
              <input value={loaNo} onChange={(e) => setLoaNo(e.target.value)} className={selectClass} />
              <span className="text-[11px] text-[#5E6B7E]">{patient?.payer?.name} pays for the items marked “HMO can cover”; the patient pays the rest.</span>
            </label>
          ) : null}
        </section>

        <section aria-label="Services and items" className={card}>
          <CardHeader title="Services and items" note={vatRegistered ? `Price-list prices include ${VAT_RATE * 100}% VAT` : "Price-list prices are the final bill"} />
          {lines.length === 0 ? <p className="text-[13px] text-[#5E6B7E]">No services yet · pick one from the list below.</p> : null}
          <ul className="flex flex-col divide-y divide-[#EDF0F4]">
            {lines.map((l, i) => {
              const s = byId.get(l.serviceId);
              if (!s) return null;
              return (
                <li key={l.key} className="flex flex-wrap items-center gap-3 py-2.5">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[15px]">{s.name}</span>
                    <span className="text-xs text-[#5E6B7E]">
                      {peso(s.price)} each{s.hmoCoverable ? " · HMO can cover" : ""}
                    </span>
                  </span>
                  {s.kind === "service" ? (
                    <label className="flex items-center gap-1.5 text-xs text-[#46566B]">
                      Tooth
                      <input
                        value={l.toothCode}
                        onChange={(e) => updateLine(l.key, { toothCode: e.target.value.replace(/\D/g, "").slice(0, 2) })}
                        inputMode="numeric"
                        placeholder="—"
                        aria-label={`Tooth number for ${s.name}`}
                        className="h-9 w-14 rounded-full border border-[#D5DCE5] bg-white text-center text-sm"
                      />
                    </label>
                  ) : null}
                  <span className="flex items-center gap-1">
                    <button type="button" aria-label="Fewer" disabled={l.qty <= 1} onClick={() => updateLine(l.key, { qty: l.qty - 1 })} className="grid size-8 place-items-center rounded-full border border-[#D5DCE5] bg-white disabled:opacity-40">
                      <Minus className="size-3.5" aria-hidden />
                    </button>
                    <span className="w-6 text-center text-sm tabular-nums" aria-label="Quantity">
                      {l.qty}
                    </span>
                    <button type="button" aria-label="More" disabled={l.qty >= MAX_QTY} onClick={() => updateLine(l.key, { qty: l.qty + 1 })} className="grid size-8 place-items-center rounded-full border border-[#D5DCE5] bg-white disabled:opacity-40">
                      <Plus className="size-3.5" aria-hidden />
                    </button>
                  </span>
                  <span className="w-24 text-right text-sm tabular-nums">{peso(totals.lines[i]?.amount ?? 0)}</span>
                  <button type="button" aria-label={`Remove ${s.name}`} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} className="grid size-8 place-items-center rounded-full hover:bg-[#F4F6F9]">
                    <X className="size-4" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
          <select aria-label="Add a service or item" value="" onChange={(e) => addLine(e.target.value)} className={cn(selectClass, "rounded-2xl border-dashed border-[#1D5296] text-[#1D5296]")}>
            <option value="">+ Add a service or item…</option>
            {SERVICE_KINDS.map((kind) => (
              <optgroup key={kind} label={SERVICE_KIND_LABELS[kind]}>
                {services
                  .filter((s) => s.kind === kind)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} · {peso(s.price)}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </section>

        <section aria-label="Payment" className={card}>
          <CardHeader title="Payment" note="Partial payments are allowed; the rest stays as a balance" />
          {nothingToPay ? (
            <p className="text-[13px] text-[#5E6B7E]">Nothing for the patient to pay on this invoice.</p>
          ) : (
            <PaymentFields value={draft} onChange={changePayment} idPrefix="checkout" payLater={{ active: payLater, onChange: setPayLater }} />
          )}
        </section>
      </div>

      <div className="flex flex-col gap-3 xl:sticky xl:top-[88px]">
        <aside aria-label="Invoice summary" className={card}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[15px] font-semibold">Invoice summary</h2>
            <span className="text-[11px] text-[#5E6B7E]">Next number {nextNumber}</span>
          </div>
          <dl className="flex flex-col gap-1.5">
            <Row label={vatRegistered ? "Subtotal (VAT included)" : "Subtotal"} value={peso(totals.subtotal)} />
            {totals.vatRemoved ? <Row label={`Less: VAT (${VAT_RATE * 100}%), VAT-exempt sale`} value={`−${peso(totals.vatRemoved)}`} tone="red" /> : null}
            {totals.discountTotal ? <Row label={`Less: ${discountType === "sc" ? "senior citizen" : "PWD"} discount`} value={`−${peso(totals.discountTotal)}`} tone="red" /> : null}
            {vatRegistered ? (
              <>
                <Row label="VATable sales" value={peso(totals.vatableSales)} />
                <Row label="VAT-exempt sales" value={peso(totals.vatExemptSales)} />
                <Row label={`VAT included (${VAT_RATE * 100}%)`} value={peso(totals.vat)} />
              </>
            ) : null}
            <div className="my-1 border-t border-[#0E2A47]/20" />
            <Row label="Total amount due" value={peso(totals.total)} strong />
            {totals.hmoDue ? <Row label={`${patient?.payer?.name ?? "HMO"} pays`} value={peso(totals.hmoDue)} tone="blue" /> : null}
            <div className="my-1 border-t border-[#0E2A47]/20" />
            <Row label="Patient pays" value={peso(totals.patientDue)} strong />
            <Row label={paying ? `Paying now · ${METHOD_LABELS[draft.method]}` : "Paying now"} value={peso(paying ? Number(draft.amount) || 0 : 0)} tone="muted" />
          </dl>
        </aside>
        {error ? (
          <p role="alert" className="rounded-xl bg-[#FDECEA] px-3 py-2 text-sm text-[#A1301F]">
            {error}
          </p>
        ) : null}
        <button
          type="button"
          disabled={saving || loadingPatient || !patient || lines.length === 0}
          onClick={issue}
          className="fill-orange h-14 rounded-2xl text-[15px] font-semibold text-[#0E2A47] hover:brightness-105 disabled:opacity-50"
        >
          {saving ? "Issuing…" : `Issue ${nextNumber}${paying ? " and record payment" : ""}`}
        </button>
        <p className="text-center text-[11px] text-[#5E6B7E]">
          {patient ? "Issued under the clinic's sales invoice series. Issued invoices can't be edited; to fix a mistake, cancel it and issue a new one." : "Choose a patient and add a service to issue the invoice."}
        </p>
      </div>
    </div>
  );
}
