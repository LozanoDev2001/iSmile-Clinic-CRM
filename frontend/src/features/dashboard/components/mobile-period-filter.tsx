"use client";

import { useEffect, useId, useRef, useState, type PointerEvent } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Check, ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { MAX_CUSTOM_KPI_DAYS } from "@backend/features/dashboard/dashboard.schema";
import {
  customRangeError,
  periodHref,
  samePeriod,
  type PeriodChoice,
} from "../period";

export interface PresetRange {
  days: number;
  from: string;
  to: string;
}

interface Props {
  applied: PeriodChoice;
  /** The applied range, for prefilling the custom dates. */
  range: { from: string; to: string };
  presets: PresetRange[];
  today: string;
  className?: string;
}

type Option = number | "custom";

// Phones only: from this width the desktop segmented filter shows instead.
const DESKTOP_QUERY = "(min-width: 721px)";
// Matches the sheet's slide-down so it finishes before the dialog closes.
const CLOSE_MS = 220;
// Dragging the sheet's header down this far dismisses it.
const DISMISS_DRAG_PX = 80;

const dayMonth = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const dayMonthYear = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const asDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const rangeText = (from: string, to: string) =>
  `${dayMonth.format(asDate(from))} – ${dayMonthYear.format(asDate(to))}`;
const triggerLabel = (choice: PeriodChoice) =>
  choice.kind === "preset" ? `Last ${choice.days} days` : "Custom range";

/** Phone reporting-period picker: a compact trigger that opens a bottom sheet; nothing changes until "Apply filter". */
export function MobilePeriodFilter({
  applied,
  range,
  presets,
  today,
  className,
}: Props) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const errorId = useId();
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [dragY, setDragY] = useState(0);
  const dragStart = useRef<number | null>(null);
  // Pending selection: seeded from the applied period each time the sheet opens.
  const [option, setOption] = useState<Option>("custom");
  const [from, setFrom] = useState(range.from);
  const [to, setTo] = useState(range.to);

  const customError =
    option === "custom" ? customRangeError(from, to, today) : null;
  const pending: PeriodChoice =
    option === "custom"
      ? { kind: "custom", from, to }
      : { kind: "preset", days: option };

  const show = () => {
    setOption(applied.kind === "preset" ? applied.days : "custom");
    setFrom(range.from);
    setTo(range.to);
    setClosing(false);
    setDragY(0);
    setOpen(true);
  };

  const close = () => setClosing(true);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) dialog.showModal();
  }, [open]);

  // Let the slide-down play, then close the native dialog (which returns focus to the trigger).
  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(() => {
      dialogRef.current?.close();
      setOpen(false);
      setClosing(false);
    }, CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [closing]);

  // The trigger is hidden on wider screens, so an open sheet closes when the layout switches to desktop.
  useEffect(() => {
    if (!open) return;
    const media = window.matchMedia(DESKTOP_QUERY);
    const onChange = () => media.matches && close();
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [open]);

  const apply = () => {
    if (customError) return;
    // Re-applying the current period needs no new request.
    if (!samePeriod(pending, applied))
      router.push(periodHref(pending), { scroll: false });
    close();
  };

  const onDragStart = (e: PointerEvent<HTMLDivElement>) => {
    dragStart.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onDragMove = (e: PointerEvent<HTMLDivElement>) => {
    if (dragStart.current !== null)
      setDragY(Math.max(0, e.clientY - dragStart.current));
  };
  const onDragEnd = () => {
    dragStart.current = null;
    if (dragY > DISMISS_DRAG_PX) close();
    else setDragY(0);
  };

  return (
    <>
      <button
        type="button"
        onClick={show}
        aria-haspopup="dialog"
        aria-label={`Reporting period: ${triggerLabel(applied)}. Change`}
        className={cn(
          "glass-card inline-flex h-11 shrink-0 items-center gap-2 rounded-[14px] px-3.5 text-[13px] font-medium text-[#0E2A47] transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D5296] active:scale-[0.97] motion-reduce:transition-none print:hidden",
          className,
        )}
      >
        <CalendarDays className="size-4 text-[#1D5296]" aria-hidden />
        <span className="whitespace-nowrap">{triggerLabel(applied)}</span>
        <ChevronDown className="size-4 text-[#46566B]" aria-hidden />
      </button>

      {open ? (
        <dialog
          ref={dialogRef}
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          data-closing={closing || undefined}
          onCancel={(e) => {
            e.preventDefault();
            close();
          }}
          // A click on the dialog box itself, outside the sheet's content, is a click on the backdrop.
          onClick={(e) => e.target === e.currentTarget && close()}
          className="sheet-dialog fixed inset-x-0 top-auto bottom-0 m-0 flex max-h-[min(88dvh,680px)] w-full max-w-none flex-col overflow-hidden rounded-t-[26px] bg-white p-0 text-[#0E2A47] shadow-[0_-12px_40px_rgba(14,42,71,0.18)] backdrop:bg-[#0E2A47]/45"
          style={
            dragY
              ? { transform: `translateY(${dragY}px)`, transition: "none" }
              : undefined
          }
        >
          <div
            className="shrink-0 touch-none px-5 pt-2.5 pb-3"
            onPointerDown={onDragStart}
            onPointerMove={onDragMove}
            onPointerUp={onDragEnd}
            onPointerCancel={onDragEnd}
          >
            <span
              className="mx-auto mb-3 block h-1 w-10 rounded-full bg-[#D5DCE5]"
              aria-hidden
            />
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-0.5">
                <h2 id={titleId} className="text-lg font-medium">
                  Reporting period
                </h2>
                <p id={descriptionId} className="text-[13px] text-[#5E6B7E]">
                  Select the period you want to analyse.
                </p>
              </div>
              <button
                type="button"
                onClick={close}
                onPointerDown={(e) => e.stopPropagation()}
                aria-label="Close"
                className="-mt-0.5 -mr-1.5 grid size-11 shrink-0 place-items-center rounded-full text-[#46566B] hover:bg-[#F4F6FA] focus-visible:outline-2 focus-visible:outline-[#1D5296]"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>
          </div>

          <form
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(e) => {
              e.preventDefault();
              apply();
            }}
          >
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-3">
              <fieldset className="flex flex-col gap-2">
                <legend className="sr-only">Reporting period</legend>
                {presets.map((p) => (
                  <PeriodOption
                    key={p.days}
                    checked={option === p.days}
                    onSelect={() => setOption(p.days)}
                    label={`Last ${p.days} days`}
                    hint={rangeText(p.from, p.to)}
                  />
                ))}
                <PeriodOption
                  checked={option === "custom"}
                  onSelect={() => setOption("custom")}
                  label="Custom date range"
                  hint="Choose your preferred start and end dates."
                />
              </fieldset>

              {option === "custom" ? (
                <div className="report-fade mt-3 flex flex-col gap-2">
                  <div className="grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2">
                    <DateField
                      label="Start date"
                      value={from}
                      max={today}
                      onChange={setFrom}
                      describedBy={customError ? errorId : undefined}
                    />
                    <DateField
                      label="End date"
                      value={to}
                      max={today}
                      onChange={setTo}
                      describedBy={customError ? errorId : undefined}
                    />
                  </div>
                  <p
                    id={errorId}
                    role="alert"
                    className={cn(
                      "text-xs",
                      customError ? "text-[#B42318]" : "text-[#5E6B7E]",
                    )}
                  >
                    {customError ??
                      `Up to ${MAX_CUSTOM_KPI_DAYS} days, compared with the same number of days before.`}
                  </p>
                </div>
              ) : null}
            </div>

            <div className="shrink-0 border-t border-[#EDF0F4] bg-white px-5 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
              <button
                type="submit"
                disabled={customError !== null}
                className="h-12 w-full rounded-[14px] bg-[#0E2A47] text-[15px] font-medium text-white transition-[transform,background-color] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D5296] active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-[#B8C2CF] motion-reduce:transition-none"
              >
                Apply filter
              </button>
            </div>
          </form>
        </dialog>
      ) : null}
    </>
  );
}

function PeriodOption({
  checked,
  onSelect,
  label,
  hint,
}: {
  checked: boolean;
  onSelect: () => void;
  label: string;
  hint: string;
}) {
  return (
    <label
      className={cn(
        "flex min-h-[60px] cursor-pointer items-center gap-3 rounded-[14px] border px-4 py-3 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[#1D5296] motion-reduce:transition-none",
        checked
          ? "border-[#9DC0EA] bg-[#EAF2FC]"
          : "border-[#EDF0F4] bg-[#F6F8FA] hover:border-[#D5DCE5]",
      )}
    >
      <input
        type="radio"
        name="period"
        checked={checked}
        onChange={onSelect}
        className="sr-only"
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-medium text-[#0E2A47]">{label}</span>
        <span className="text-xs text-[#5E6B7E]">{hint}</span>
      </span>
      <span
        className={cn(
          "grid size-6 shrink-0 place-items-center rounded-full border-2",
          checked
            ? "border-[#1D5296] bg-[#1D5296] text-white"
            : "border-[#B8C2CF] bg-white",
        )}
        aria-hidden
      >
        {checked ? <Check className="size-3.5" strokeWidth={3} /> : null}
      </span>
    </label>
  );
}

function DateField({
  label,
  value,
  max,
  onChange,
  describedBy,
}: {
  label: string;
  value: string;
  max: string;
  onChange: (value: string) => void;
  describedBy?: string;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-[#46566B]">
      {label}
      <input
        type="date"
        required
        value={value}
        max={max}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={describedBy}
        aria-invalid={describedBy ? true : undefined}
        className="h-12 min-w-0 rounded-[12px] border border-[#D5DCE5] bg-white px-3 text-sm text-[#0E2A47] focus-visible:border-[#1D5296] focus-visible:outline-2 focus-visible:outline-[#1D5296]/30 aria-invalid:border-[#E58C82]"
      />
    </label>
  );
}
