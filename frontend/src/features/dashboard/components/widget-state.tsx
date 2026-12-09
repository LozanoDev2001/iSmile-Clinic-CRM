"use client";

import { Component, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { RotateCw } from "lucide-react";
import { cn } from "@/lib/utils";

const card = "glass-card flex min-w-0 flex-col gap-3 rounded-[22px] px-5 py-[18px] max-[720px]:rounded-[20px] max-[720px]:p-4";

function WidgetError({ title, onReset }: { title: string; onReset: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <section aria-label={title} role="alert" className={card}>
      <h2 className="text-lg font-medium">{title}</h2>
      <p className="text-[13px] text-[#5E6B7E]">This part of the dashboard couldn&apos;t load. The rest of the page still works.</p>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(() => {
            router.refresh();
            onReset();
          })
        }
        className="inline-flex h-9 items-center gap-1.5 self-start rounded-full border border-[#D5DCE5] bg-white px-3.5 text-[13px] hover:bg-[#F4F6F9] disabled:opacity-50"
      >
        <RotateCw className="size-3.5" aria-hidden />
        Try again
      </button>
    </section>
  );
}

/** Keeps one widget's failure inside its own card, with a retry. */
export class WidgetBoundary extends Component<{ title: string; children: ReactNode; inline?: boolean }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error(`Dashboard widget "${this.props.title}" failed`, error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    if (this.props.inline) return <span role="alert"> · {this.props.title} couldn&apos;t load</span>;
    return <WidgetError title={this.props.title} onReset={() => this.setState({ failed: false })} />;
  }
}

/** Loading placeholder sized like the finished widget, so nothing shifts when data arrives. */
export function WidgetSkeleton({ title, className, rows = 3 }: { title: string; className?: string; rows?: number }) {
  return (
    <section aria-label={title} aria-busy="true" className={cn(card, className)}>
      <span className="sr-only">Loading {title}</span>
      <span className="h-5 w-40 animate-pulse rounded-full bg-[#E9EEF5]" />
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className="h-12 animate-pulse rounded-xl bg-[#F4F6FA]" />
      ))}
    </section>
  );
}
