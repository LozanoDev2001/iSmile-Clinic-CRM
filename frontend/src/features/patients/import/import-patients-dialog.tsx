"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Upload, X } from "lucide-react";
import { toast } from "sonner";
import { primaryButtonClass, selectClass } from "@/components/forms/styles";
import { cn } from "@/lib/utils";
import { checkPatientImportAction, importPatientsAction } from "@backend/features/patients/import/import.controller";
import { IMPORT_MAX_ROWS } from "@backend/features/patients/import/import.schema";
import type { ImportCheck, ImportRowStatus } from "@backend/features/patients/import/import.types";
import { COLUMN_FIELDS, guessColumns, parseCsv, toImportRows, type ColumnField, type ColumnMap } from "./read-csv";
import { callAction } from "@/lib/call-action";

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const STEPS = ["Choose file", "Match columns", "Check rows", "Done"] as const;
type Step = 0 | 1 | 2 | 3;

const STATUSES: readonly ImportRowStatus[] = ["ready", "duplicate", "invalid"];
const STATUS_LABELS: Record<ImportRowStatus, string> = {
  ready: "Ready",
  duplicate: "Duplicate",
  invalid: "Skipped",
};
const COUNT_LABELS: Record<ImportRowStatus, string> = {
  ready: "Will be imported",
  duplicate: "Already a patient",
  invalid: "Can't be read",
};
const STATUS_STYLES: Record<ImportRowStatus, string> = {
  ready: "bg-[#E3F4EA] text-[#0B3D24]",
  duplicate: "bg-[#FFF1DC] text-[#7A4A0B]",
  invalid: "bg-[#FDECEA] text-[#A1301F]",
};

const secondaryButtonClass = "h-12 rounded-full border border-[#D5DCE5] bg-white px-6 text-[15px] disabled:opacity-60";

/** "Import old patient list" button and its step-by-step dialog. */
export function ImportPatientsButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-12 items-center gap-2 rounded-full border border-[#D5DCE5] bg-white px-5 text-[15px] hover:bg-[#F4F6F9]"
      >
        <Upload className="size-4" aria-hidden />
        Import old list
      </button>
      {open ? <ImportPatientsDialog onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function ImportPatientsDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<Step>(0);
  const [fileName, setFileName] = useState("");
  const [table, setTable] = useState<{
    header: string[];
    body: string[][];
  } | null>(null);
  const [columns, setColumns] = useState<ColumnMap | null>(null);
  const [check, setCheck] = useState<ImportCheck | null>(null);
  const [imported, setImported] = useState(0);
  const [error, setError] = useState("");
  const [busy, startBusy] = useTransition();

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  const pickFile = async (file: File | undefined) => {
    setError("");
    if (!file) return;
    if (!/\.(csv|tsv|txt)$/i.test(file.name)) return setError("Choose a CSV file. In Excel, use File › Save As › CSV first.");
    if (file.size > MAX_FILE_BYTES) return setError("That file is over 2 MB. Split it into smaller files.");
    const [header, ...body] = parseCsv(await file.text());
    if (!header || !body.length) return setError("The file has no patient rows under the header line.");
    if (body.length > IMPORT_MAX_ROWS) return setError(`The file has ${body.length} rows. Import at most ${IMPORT_MAX_ROWS} at a time.`);
    setFileName(file.name);
    setTable({ header, body });
    setColumns(guessColumns(header));
    setStep(1);
  };

  const hasName = columns !== null && (columns.fullName >= 0 || columns.firstName >= 0 || columns.lastName >= 0);

  const runCheck = () => {
    if (!table || !columns) return;
    setError("");
    startBusy(async () => {
      const result = await callAction(() => checkPatientImportAction({
        rows: toImportRows(table.body, columns),
      }));
      if (!result.success) return setError(result.error.message);
      setCheck(result.data);
      setStep(2);
    });
  };

  const runImport = () => {
    if (!table || !columns) return;
    setError("");
    startBusy(async () => {
      const result = await callAction(() => importPatientsAction({
        rows: toImportRows(table.body, columns),
      }));
      if (!result.success) return setError(result.error.message);
      setImported(result.data.imported);
      setStep(3);
      toast.success(`${result.data.imported} patients imported.`);
      router.refresh();
    });
  };

  const setColumn = (field: ColumnField, index: number) => setColumns((c) => (c ? { ...c, [field]: index } : c));
  const sample = (index: number) => (table && index >= 0 ? (table.body.find((r) => r[index]?.trim())?.[index] ?? "") : "");

  return (
    <dialog
      ref={dialogRef}
      aria-label="Import old patient list"
      onClose={onClose}
      className="m-auto w-[min(860px,calc(100vw-32px))] rounded-[28px] bg-[#F7F9FC] p-0 text-[#0E2A47] shadow-2xl backdrop:bg-[#0E2A47]/40"
    >
      <div className="flex max-h-[88vh] flex-col">
        <div className="flex items-start justify-between gap-3 border-b border-[#E3E7ED] px-6 pt-6 pb-4">
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-semibold tracking-[0.06em] text-[#5E6B7E] uppercase">{fileName || "Patients"}</span>
            <h2 className="text-xl">Import old patient list</h2>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close"
            className="grid size-9 place-items-center rounded-full hover:bg-white"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <ol aria-label="Steps" className="flex flex-wrap gap-2 px-6 pt-4">
          {STEPS.map((label, i) => (
            <li
              key={label}
              aria-current={i === step ? "step" : undefined}
              className={cn(
                "rounded-full px-3 py-1 text-xs",
                i === step ? "bg-[#0E2A47] text-white" : i < step ? "bg-[#E3F4EA] text-[#0B3D24]" : "bg-white text-[#5E6B7E]",
              )}
            >
              {i + 1}. {label}
            </li>
          ))}
        </ol>

        <div className="flex flex-col gap-4 overflow-y-auto px-6 py-5">
          {step === 0 ? (
            <label className="flex cursor-pointer flex-col items-center gap-2 rounded-[22px] border-2 border-dashed border-[#B9C6D8] bg-white px-6 py-10 text-center focus-within:ring-3 focus-within:ring-[#1D5296]/15">
              <Upload className="size-6 text-[#1D5296]" aria-hidden />
              <span className="text-[15px] font-medium">Choose the old patient file</span>
              <span className="text-[13px] text-[#5E6B7E]">
                A CSV file with a header row (Excel: File › Save As › CSV). Any column names and order, up to {IMPORT_MAX_ROWS} patients.
              </span>
              <input type="file" accept=".csv,.tsv,.txt,text/csv" className="sr-only" onChange={(e) => void pickFile(e.target.files?.[0])} />
            </label>
          ) : null}

          {step === 1 && columns ? (
            <>
              <p className="text-[13px] text-[#46566B]">
                We matched the columns we recognised. Check each one; pick “Not in this file” for anything missing. A name is required.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {COLUMN_FIELDS.map((field) => (
                  <label key={field.key} className="flex min-w-0 flex-col gap-1.5 text-sm text-[#46566B]">
                    {field.label}
                    <select value={columns[field.key]} onChange={(e) => setColumn(field.key, Number(e.target.value))} className={selectClass}>
                      <option value={-1}>Not in this file</option>
                      {table?.header.map((h, i) => (
                        <option key={i} value={i}>
                          {h.trim() || `Column ${i + 1}`}
                        </option>
                      ))}
                    </select>
                    <span className="truncate text-xs text-[#5E6B7E]">{sample(columns[field.key]) ? `e.g. ${sample(columns[field.key])}` : " "}</span>
                  </label>
                ))}
              </div>
            </>
          ) : null}

          {step === 2 && check ? (
            <>
              <div className="grid grid-cols-3 gap-3">
                {STATUSES.map((s) => (
                  <div key={s} className="flex flex-col rounded-2xl bg-white p-3">
                    <span className="text-xs text-[#5E6B7E]">{COUNT_LABELS[s]}</span>
                    <span className="text-2xl tabular-nums">{check.counts[s]}</span>
                  </div>
                ))}
              </div>
              <p className="text-[13px] text-[#46566B]">
                Names are tidied and birthdays read as month first (03/05/1980 is 5 March). Duplicates and unreadable rows are skipped. Imported patients are
                not opted in to marketing.
              </p>
              <div className="overflow-x-auto rounded-2xl bg-white">
                <table className="w-full min-w-[640px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E3E7ED] text-left text-xs text-[#5E6B7E]">
                      <th className="px-3 py-2 font-normal">Row</th>
                      <th className="px-3 py-2 font-normal">Status</th>
                      <th className="px-3 py-2 font-normal">Name</th>
                      <th className="px-3 py-2 font-normal">Mobile</th>
                      <th className="px-3 py-2 font-normal">Birthday</th>
                    </tr>
                  </thead>
                  <tbody>
                    {check.rows.map((r) => (
                      <tr key={r.row} className="border-b border-[#EDF0F4] align-top">
                        <td className="px-3 py-2 tabular-nums text-[#5E6B7E]">{r.row}</td>
                        <td className="px-3 py-2">
                          <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", STATUS_STYLES[r.status])}>{STATUS_LABELS[r.status]}</span>
                          {r.reason ? <span className="mt-1 block text-xs text-[#5E6B7E]">{r.reason}</span> : null}
                        </td>
                        <td className="px-3 py-2">
                          {r.fullName || "—"}
                          {r.originalName ? <span className="block text-xs text-[#5E6B7E]">was “{r.originalName}”</span> : null}
                        </td>
                        <td className="px-3 py-2 tabular-nums">{r.phone ?? "—"}</td>
                        <td className="px-3 py-2 tabular-nums">{r.dob ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}

          {step === 3 ? (
            <div className="flex flex-col gap-1 rounded-2xl bg-[#E3F4EA] p-4 text-[#0B3D24]">
              <span className="text-[17px] font-medium">{imported} patients imported</span>
              <span className="text-[13px]">They are on the Patients list now with new patient numbers.</span>
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="rounded-xl bg-[#FDECEA] px-3 py-2 text-sm text-[#A1301F]">
              {error}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap justify-end gap-3 border-t border-[#E3E7ED] px-6 pt-4 pb-6">
          {step === 1 ? (
            <>
              <button type="button" onClick={() => setStep(0)} className={secondaryButtonClass}>
                Choose another file
              </button>
              <button type="button" disabled={busy || !hasName} onClick={runCheck} className={cn(primaryButtonClass, "disabled:opacity-60")}>
                {busy ? "Checking…" : "Clean up and check the rows"}
              </button>
            </>
          ) : null}
          {step === 2 && check ? (
            <>
              <button type="button" disabled={busy} onClick={() => setStep(1)} className={secondaryButtonClass}>
                Back to the columns
              </button>
              <button type="button" disabled={busy || !check.counts.ready} onClick={runImport} className={cn(primaryButtonClass, "disabled:opacity-60")}>
                {busy ? "Importing…" : `Import ${check.counts.ready} patients`}
              </button>
            </>
          ) : null}
          {step === 3 ? (
            <button type="button" onClick={() => dialogRef.current?.close()} className={primaryButtonClass}>
              Done
            </button>
          ) : null}
        </div>
      </div>
    </dialog>
  );
}
