import { cn } from "@/lib/utils";

/** A staff member's profile photo, or their initial when they have none. */
export function StaffAvatar({ name, photo, className }: { name: string; photo: string | null; className?: string }) {
  if (photo) {
    // A data URL from our own database; next/image adds nothing for inline images.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photo} alt="" className={cn("size-10 shrink-0 rounded-full object-cover", className)} />;
  }
  return (
    <span className={cn("grid size-10 shrink-0 place-items-center rounded-full bg-[#DCEAFB] text-base font-medium text-[#0E2A47]", className)}>
      {name
        .replace(/^Dr\.?\s*/i, "")
        .charAt(0)
        .toUpperCase()}
    </span>
  );
}
