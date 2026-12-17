"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
}

/** Native modal dialog: focus is trapped and restored by the browser, Escape closes it. */
export function Modal({ open, onClose, title, description, children, footer, className }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className={cn(
        "motion-dialog m-auto w-[min(520px,calc(100vw-24px))] max-w-none overflow-hidden rounded-[24px] bg-[#F7F9FC] p-0 text-[#0E2A47] shadow-[0_24px_64px_rgba(14,42,71,0.28)] backdrop:bg-[#0E2A47]/40",
        className,
      )}
    >
      {open ? (
        <div className="flex max-h-[min(90dvh,760px)] flex-col">
          <header className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E3E7ED] px-5 py-4">
            <div className="flex min-w-0 flex-col gap-0.5">
              <h2 id={titleId} className="text-lg font-medium">
                {title}
              </h2>
              {description ? <div className="text-[13px] text-[#46566B]">{description}</div> : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="grid size-9 shrink-0 place-items-center rounded-full text-[#46566B] hover:bg-white focus-visible:outline-2 focus-visible:outline-[#1D5296]"
            >
              <X className="size-4" aria-hidden />
            </button>
          </header>
          {children ? <div className="min-h-0 overflow-y-auto px-5 py-4">{children}</div> : null}
          {footer ? <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-[#E3E7ED] px-5 py-3">{footer}</footer> : null}
        </div>
      ) : null}
    </dialog>
  );
}
