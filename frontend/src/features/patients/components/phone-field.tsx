"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

const COUNTRIES = [
  { code: "+63", label: "PH +63" },
  { code: "+1", label: "US/CA +1" },
  { code: "+44", label: "UK +44" },
  { code: "+61", label: "AU +61" },
  { code: "+64", label: "NZ +64" },
  { code: "+65", label: "SG +65" },
  { code: "+60", label: "MY +60" },
  { code: "+62", label: "ID +62" },
  { code: "+66", label: "TH +66" },
  { code: "+84", label: "VN +84" },
  { code: "+852", label: "HK +852" },
  { code: "+86", label: "CN +86" },
  { code: "+81", label: "JP +81" },
  { code: "+82", label: "KR +82" },
  { code: "+971", label: "AE +971" },
  { code: "+966", label: "SA +966" },
  { code: "+974", label: "QA +974" },
  { code: "+965", label: "KW +965" },
];
const OTHER = "other";
const DEFAULT_CODE = "+63";
const BY_LENGTH = [...COUNTRIES].sort((a, b) => b.code.length - a.code.length);

function split(value: string | null) {
  if (!value) return { code: DEFAULT_CODE, number: "" };
  const match = BY_LENGTH.find((c) => value.startsWith(c.code));
  return match ? { code: match.code, number: value.slice(match.code.length) } : { code: OTHER, number: value };
}

/** Joins code and number; a leading 0 is the local trunk prefix and isn't dialled from abroad. */
function compose(code: string, number: string): string | null {
  if (code === OTHER) return number.trim() || null;
  const digits = number.replace(/\D/g, "").replace(/^0/, "");
  return digits ? `${code}${digits}` : null;
}

interface PhoneFieldProps {
  id: string;
  value: string | null;
  onChange: (value: string | null) => void;
  invalid?: boolean;
  disabled?: boolean;
  describedBy?: string;
  fieldClass: string;
}

/** Country code plus number, stored as one international number (+639171234567). */
export function PhoneField({ id, value, onChange, invalid, disabled, describedBy, fieldClass }: PhoneFieldProps) {
  const [parts, setParts] = useState(() => split(value));
  const update = (next: { code: string; number: string }) => {
    setParts(next);
    onChange(compose(next.code, next.number));
  };
  return (
    <div className="flex gap-2">
      <select
        aria-label="Country code"
        value={parts.code}
        disabled={disabled}
        onChange={(e) => update({ ...parts, code: e.target.value })}
        className={cn(fieldClass, "w-[118px] shrink-0 px-3")}
      >
        {COUNTRIES.map((c) => (
          <option key={c.code} value={c.code}>
            {c.label}
          </option>
        ))}
        <option value={OTHER}>Other (type +code)</option>
      </select>
      <input
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="off"
        value={parts.number}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        placeholder={parts.code === OTHER ? "+country code and number" : "917 123 4567"}
        onChange={(e) => update({ ...parts, number: e.target.value })}
        className={cn(fieldClass, "min-w-0 flex-1")}
      />
    </div>
  );
}
