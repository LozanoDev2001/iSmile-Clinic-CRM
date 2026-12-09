"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Select } from "@base-ui/react/select";
import { Check, ChevronDown, LoaderCircle } from "lucide-react";
import { ChannelIcon } from "./channel-icon";

export interface ChannelOption {
  value: string;
  label: string;
  href: string;
  /** Open conversations waiting for a reply. */
  waiting: number;
}

/** Picks which channel the conversation list shows; the choice lives in the URL like the other filters. */
export function ChannelSelect({
  value,
  options,
}: {
  value: string;
  options: ChannelOption[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const selected = options.find((o) => o.value === value) ?? options[0];

  const choose = (next: string | null) => {
    const option = options.find((o) => o.value === next);
    if (!option || option.value === value) return;
    startTransition(() => router.push(option.href, { scroll: false }));
  };

  return (
    <Select.Root
      value={value}
      onValueChange={choose}
      items={options.map(({ value, label }) => ({ value, label }))}
    >
      <Select.Trigger
        aria-label={`Channel: ${selected.label}`}
        aria-busy={pending || undefined}
        className="flex h-[52px] w-full shrink-0 items-center gap-3 rounded-[14px] border border-[#DCE3EC] bg-white px-3 text-left text-[#0E2A47] outline-none hover:bg-[#F7F9FC] focus-visible:border-[#1D5296] focus-visible:ring-3 focus-visible:ring-[#1D5296]/15 active:bg-[#EEF2F7] data-[popup-open]:border-[#9DC0EA]"
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-[#F1F4F8]">
          <ChannelIcon channel={selected.value} className="size-[18px]" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col leading-tight">
          <span className="truncate text-sm font-medium">{selected.label}</span>
          <span className="truncate text-xs text-[#5E6B7E]">
            {selected.value === "all"
              ? "Unified messaging inbox"
              : "Filtered conversations"}
          </span>
        </span>
        {pending ? (
          <LoaderCircle
            className="size-4 shrink-0 animate-spin text-[#5E6B7E]"
            aria-hidden
          />
        ) : (
          <ChevronDown className="size-4 shrink-0 text-[#5E6B7E]" aria-hidden />
        )}
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner
          alignItemWithTrigger={false}
          sideOffset={6}
          collisionPadding={12}
          className="z-50 outline-none"
        >
          <Select.Popup className="max-h-[min(var(--available-height),420px)] w-[var(--anchor-width)] min-w-[240px] origin-[var(--transform-origin)] overflow-y-auto overscroll-contain rounded-[14px] border border-[#DCE3EC] bg-white p-1 shadow-[0_12px_32px_-12px_rgba(14,42,71,0.28)] outline-none transition-[opacity,transform] duration-150 data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0 motion-reduce:transition-none">
            <Select.List>
              {options.map((o) => (
                <Select.Item
                  key={o.value}
                  value={o.value}
                  label={o.label}
                  className="flex h-11 cursor-default items-center gap-3 rounded-[10px] px-2.5 text-sm text-[#0E2A47] outline-none select-none data-[highlighted]:bg-[#F4F6F9] data-[selected]:bg-[#EAF1FA] data-[selected]:font-medium"
                >
                  <ChannelIcon channel={o.value} className="size-[18px]" />
                  <Select.ItemText className="min-w-0 flex-1 truncate">
                    {o.label}
                  </Select.ItemText>
                  {o.waiting > 0 ? (
                    <span className="rounded-full bg-[#FDEBD0] px-2 py-0.5 text-xs font-medium text-[#8A4B00] tabular-nums">
                      {o.waiting}
                      <span className="sr-only"> waiting for a reply</span>
                    </span>
                  ) : null}
                  <span className="grid size-4 shrink-0 place-items-center">
                    <Select.ItemIndicator>
                      <Check className="size-4 text-[#1D5296]" aria-hidden />
                    </Select.ItemIndicator>
                  </span>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
