"use client";

import { useState, type FormEvent } from "react";
import { Modal } from "@/components/shared/modal";
import { MAX_LABEL_LENGTH, type KeyedEntry } from "@backend/lib/keyed-list";
import { buttonClass } from "./team/team-workspace";

const MIN_LABEL_LENGTH = 2;

interface NameDialogProps {
  /** null when adding a category. */
  category: KeyedEntry | null;
  takenLabels: string[];
  onClose: () => void;
  /** Resolves with an error message to show, or null once saved. */
  onSave: (label: string) => Promise<string | null>;
}

/** Add or rename a category; names are checked here so a duplicate never reaches the server. */
export function CategoryNameDialog({ category, takenLabels, onClose, onSave }: NameDialogProps) {
  const [label, setLabel] = useState(category?.label ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const value = label.trim().replace(/\s+/g, " ");
    if (value.length < MIN_LABEL_LENGTH) return setError("Name the category.");
    if (takenLabels.some((t) => t.toLowerCase() === value.toLowerCase() && t !== category?.label)) return setError("Each service category needs a different name.");
    setPending(true);
    const problem = await onSave(value);
    setPending(false);
    if (problem) setError(problem);
  }

  return (
    <Modal open onClose={onClose} title={category ? `Rename ${category.label}` : "Add category"} className="w-[min(460px,calc(100vw-24px))]">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-xs text-[#46566B]">
          Category name
          <input
            autoFocus
            value={label}
            maxLength={MAX_LABEL_LENGTH}
            onChange={(e) => {
              setLabel(e.target.value);
              setError(null);
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "category-name-error" : undefined}
            className="h-[42px] rounded-xl border border-[#D5DCE5] bg-white px-3 text-sm text-[#0E2A47] outline-none focus-visible:border-[#1D5296] focus-visible:ring-3 focus-visible:ring-[#1D5296]/15"
          />
          {error ? (
            <span id="category-name-error" role="alert" className="text-xs text-[#A1301F]">
              {error}
            </span>
          ) : null}
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={buttonClass.soft}>
            Cancel
          </button>
          <button type="submit" disabled={pending} className={buttonClass.primary}>
            {pending ? "Saving…" : category ? "Save name" : "Add category"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Deleting is only offered for an empty category; otherwise this explains what to do first. */
export function DeleteCategoryDialog({ category, services, onClose, onDelete }: { category: KeyedEntry; services: number; onClose: () => void; onDelete: () => void }) {
  if (services) {
    return (
      <Modal
        open
        onClose={onClose}
        title={`Can't delete ${category.label}`}
        description={`Move or delete its ${services} ${services === 1 ? "service" : "services"} first.`}
        footer={
          <button type="button" autoFocus onClick={onClose} className={buttonClass.navy}>
            OK
          </button>
        }
      />
    );
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={`Delete ${category.label}?`}
      description="It has no services, so nothing else changes."
      footer={
        <>
          <button type="button" autoFocus onClick={onClose} className={buttonClass.soft}>
            Keep it
          </button>
          <button type="button" onClick={onDelete} className={buttonClass.dangerSolid}>
            Delete category
          </button>
        </>
      }
    />
  );
}

interface TurnOffDialogProps {
  name: string;
  /** "category" or "service", for the sentence. */
  noun: string;
  bookings: number;
  onClose: () => void;
  onConfirm: () => void;
}

/** Shown before switching something off that upcoming bookings still use; those bookings are kept. */
export function TurnOffDialog({ name, noun, bookings, onClose, onConfirm }: TurnOffDialogProps) {
  const lead = bookings === 1 ? `1 upcoming booking uses this ${noun}.` : `${bookings} upcoming bookings use this ${noun}.`;
  return (
    <Modal
      open
      onClose={onClose}
      title={`Turn off ${name}?`}
      description={`${lead} They'll stay booked, but no new bookings can be made. Turn it off?`}
      footer={
        <>
          <button type="button" autoFocus onClick={onClose} className={buttonClass.soft}>
            Keep it on
          </button>
          <button type="button" onClick={onConfirm} className={buttonClass.dangerSolid}>
            Turn it off
          </button>
        </>
      }
    />
  );
}
