import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

const SIZES = {
  sm: { track: "h-[18px] w-8", knob: "size-3.5", on: "translate-x-3.5", icon: "size-2" },
  md: { track: "h-5 w-9", knob: "size-4", on: "translate-x-4", icon: "size-2.5" },
};

const TONES = {
  green: { track: "bg-[#2E9E63] hover:bg-[#278A56]", icon: "text-[#2E9E63]" },
  navy: { track: "bg-[#1D5296] hover:bg-[#174683]", icon: "text-[#1D5296]" },
};

interface SwitchProps {
  checked: boolean;
  /** Accessible name, e.g. "Orthodontics active". */
  label: string;
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  size?: keyof typeof SIZES;
  tone?: keyof typeof TONES;
  className?: string;
  title?: string;
  "aria-describedby"?: string;
}

/** On/off toggle with role="switch"; the knob shows a tick or a cross so the state never relies on colour alone. Without onChange it renders as a disabled placeholder. */
export function Switch({ checked, label, onChange, disabled, size = "sm", tone = "green", className, title, "aria-describedby": describedBy }: SwitchProps) {
  const s = SIZES[size];
  const t = TONES[tone];
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      title={title}
      disabled={disabled || !onChange}
      onClick={() => onChange?.(!checked)}
      className={cn(
        // The before: layer keeps a 44px tap target around the small track.
        "group/switch relative inline-flex shrink-0 items-center rounded-full p-0.5 shadow-[inset_0_1px_2px_rgba(14,42,71,0.18)] transition-colors duration-200 ease-out before:absolute before:top-1/2 before:left-1/2 before:size-11 before:-translate-1/2 before:content-['']",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D5296] disabled:cursor-not-allowed disabled:opacity-50",
        s.track,
        checked ? t.track : "bg-[#D5DCE5] hover:bg-[#C3CCD8]",
        className,
      )}
    >
      <span
        className={cn(
          "grid place-items-center rounded-full bg-white shadow-[0_1px_3px_rgba(14,42,71,0.25)] transition-transform duration-200 ease-out group-active/switch:scale-90",
          s.knob,
          checked && s.on,
        )}
        aria-hidden
      >
        {checked ? <Check className={cn(s.icon, t.icon)} strokeWidth={3} /> : <X className={cn(s.icon, "text-[#8A97A8]")} strokeWidth={3} />}
      </span>
    </button>
  );
}
