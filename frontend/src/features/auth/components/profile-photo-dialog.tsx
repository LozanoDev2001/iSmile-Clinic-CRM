"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Camera, X } from "lucide-react";
import { toast } from "sonner";
import { StaffAvatar } from "@/components/shared/staff-avatar";
import { primaryButtonClass } from "@/components/forms/styles";
import { updateProfilePhotoAction } from "@backend/features/auth/auth.controller";
import { callAction } from "@/lib/call-action";

const PHOTO_SIZE = 192;
const JPEG_QUALITY = 0.85;
const MAX_SOURCE_BYTES = 15 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Centre-crops the image to a square and shrinks it to a small JPEG data URL. */
async function toSmallJpeg(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = PHOTO_SIZE;
  canvas.height = PHOTO_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available in this browser.");
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", JPEG_QUALITY);
}

interface ProfilePhotoTriggerProps {
  name: string;
  photo: string | null;
  className?: string;
  children: ReactNode;
}

/** Wraps an avatar in a button that opens the profile photo editor. */
export function ProfilePhotoTrigger({ name, photo, className, children }: ProfilePhotoTriggerProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Change your profile photo" title="Change your profile photo" className={className}>
        {children}
      </button>
      {open ? <ProfilePhotoDialog name={name} photo={photo} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function ProfilePhotoDialog({ name, photo, onClose }: { name: string; photo: string | null; onClose: () => void }) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<string | null>(photo);
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  const pick = async (file: File | undefined) => {
    setError("");
    if (!file) return;
    if (!ACCEPTED_TYPES.includes(file.type)) return setError("Choose a JPEG, PNG or WebP photo.");
    if (file.size > MAX_SOURCE_BYTES) return setError("That photo is over 15 MB. Choose a smaller one.");
    try {
      setDraft(await toSmallJpeg(file));
    } catch {
      setError("This photo could not be read. Try another one.");
    }
  };

  const save = (next: string | null) =>
    startSaving(async () => {
      const result = await callAction(() => updateProfilePhotoAction({ photo: next }));
      if (!result.success) {
        setError(result.error.message);
        return;
      }
      toast.success(result.message ?? "Saved.");
      dialogRef.current?.close();
      router.refresh();
    });

  return (
    <dialog
      ref={dialogRef}
      aria-label="Profile photo"
      onClose={onClose}
      className="m-auto w-[min(420px,calc(100vw-32px))] rounded-[28px] bg-[#F7F9FC] p-0 text-[#0E2A47] shadow-2xl backdrop:bg-[#0E2A47]/40"
    >
      <div className="flex flex-col gap-5 p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-xl">Profile photo</h2>
            <p className="text-[13px] text-[#5E6B7E]">Shown to your team on the sidebar, top bar and dashboard.</p>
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

        <div className="flex flex-col items-center gap-4">
          <StaffAvatar name={name} photo={draft} className="size-32 text-4xl" />
          <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-[#D5DCE5] bg-white px-5 text-sm focus-within:ring-3 focus-within:ring-[#1D5296]/15">
            <Camera className="size-4" aria-hidden />
            Choose a photo from this device
            <input type="file" accept={ACCEPTED_TYPES.join(",")} className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
          </label>
        </div>

        {error ? (
          <p role="alert" className="rounded-xl bg-[#FDECEA] px-3 py-2 text-sm text-[#A1301F]">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          {photo ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => save(null)}
              className="h-11 rounded-full px-4 text-sm text-[#B3261E] hover:bg-[#FDF0EE] disabled:opacity-60"
            >
              Remove photo
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            disabled={saving || !draft || draft === photo}
            onClick={() => save(draft)}
            className={`${primaryButtonClass} disabled:opacity-60`}
          >
            {saving ? "Saving…" : "Save photo"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
