"use client";

import { useState } from "react";
import { FileDown, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

/** Opens the print dialog for the report on screen; the page title becomes the suggested PDF file name. */
export function DownloadPdfButton({ fileName, className }: { fileName: string; className?: string }) {
  const [busy, setBusy] = useState(false);

  const download = async () => {
    if (busy) return;
    setBusy(true);
    const pageTitle = document.title;
    const restore = () => {
      document.title = pageTitle;
      setBusy(false);
    };
    try {
      await document.fonts.ready;
      window.addEventListener("afterprint", restore, { once: true });
      document.title = fileName;
      window.print();
    } catch (error) {
      window.removeEventListener("afterprint", restore);
      restore();
      console.error(error);
      toast.error("The PDF couldn't be prepared. Please try again.");
    }
  };

  return (
    <button
      type="button"
      onClick={download}
      disabled={busy}
      aria-busy={busy}
      className={cn(
        "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-[#D5DCE5] bg-white px-4 text-[13px] font-medium text-[#0E2A47] hover:bg-[#F4F6F9] disabled:opacity-60 print:hidden",
        className,
      )}
    >
      {busy ? <LoaderCircle className="size-[15px] animate-spin" aria-hidden /> : <FileDown className="size-[15px]" strokeWidth={2} aria-hidden />}
      {busy ? "Preparing PDF…" : "Download PDF"}
    </button>
  );
}
