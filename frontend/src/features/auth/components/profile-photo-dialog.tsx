"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Camera, X } from "lucide-react";
import { toast } from "sonner";
import { StaffAvatar } from "@/components/shared/staff-avatar";
import { primaryButtonClass } from "@/components/forms/styles";
import { updateProfilePhotoAction } from "@backend/features/auth/auth.controller";
import { callAction } from "@/lib/call-action";
import { toPortraitJpeg, type SquareCrop } from "@/features/auth/lib/portrait-photo";
import { PhotoCropper } from "./photo-cropper";

const MAX_SOURCE_BYTES = 15 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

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
  const [source, setSource] = useState<{ file: File; url: string } | null>(null);
  const [crop, setCrop] = useState<SquareCrop | null>(null);
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  useEffect(() => (source ? () => URL.revokeObjectURL(source.url) : undefined), [source]);

  const pick = (file: File | undefined) => {
    setError("");
    if (!file) return;
    if (!ACCEPTED_TYPES.includes(file.type)) return setError("Choose a JPEG, PNG or WebP photo.");
    if (file.size > MAX_SOURCE_BYTES) return setError("That photo is over 15 MB. Choose a smaller one.");
    setCrop(null);
    setSource({ file, url: URL.createObjectURL(file) });
  };

  const unreadable = () => {
    setSource(null);
    setError("This photo could not be read. Try another one.");
  };

  const persist = async (next: string | null) => {
    const result = await callAction(() => updateProfilePhotoAction({ photo: next }));
    if (!result.success) {
      setError(result.error.message);
      return;
    }
    toast.success(result.message ?? "Saved.");
    dialogRef.current?.close();
    router.refresh();
  };

  const saveCrop = () =>
    startSaving(async () => {
      if (!source || !crop) return;
      let jpeg: string;
      try {
        jpeg = await toPortraitJpeg(source.file, crop);
      } catch {
        return unreadable();
      }
      await persist(jpeg);
    });

  const remove = () => startSaving(() => persist(null));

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
          {source ? (
            <PhotoCropper key={source.url} src={source.url} onChange={setCrop} onError={unreadable} />
          ) : (
            <StaffAvatar name={name} photo={photo} className="size-32 text-4xl" />
          )}
          <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-[#D5DCE5] bg-white px-5 text-sm focus-within:ring-3 focus-within:ring-[#1D5296]/15">
            <Camera className="size-4" aria-hidden />
            {source ? "Choose a different photo" : "Choose a photo from this device"}
            <input
              type="file"
              accept={ACCEPTED_TYPES.join(",")}
              className="sr-only"
              onChange={(e) => {
                pick(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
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
              onClick={remove}
              className="h-11 rounded-full px-4 text-sm text-[#B3261E] hover:bg-[#FDF0EE] disabled:opacity-60"
            >
              Remove photo
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            disabled={saving || !crop}
            onClick={saveCrop}
            className={`${primaryButtonClass} disabled:opacity-60`}
          >
            {saving ? "Saving…" : "Save photo"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
