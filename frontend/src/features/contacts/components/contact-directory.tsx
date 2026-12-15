"use client";

import { useState, useTransition, type KeyboardEvent } from "react";
import Link from "next/link";
import { LoaderCircle } from "lucide-react";
import { Avatar } from "@/components/shared/avatar";
import { SearchBox } from "@/components/shared/search-box";
import { cn } from "@/lib/utils";
import { listContactsAction } from "@backend/features/contacts/contacts.controller";
import type { ContactSummary, ContactType } from "@backend/features/contacts/contacts.types";
import { CONTACT_TYPE_LABELS } from "../contact-labels";
import { callAction } from "@/lib/call-action";

export interface DirectoryFilter {
  id: ContactType | "all";
  label: string;
  href: string;
}

interface ContactDirectoryProps {
  /** The first page, rendered by the server; further pages are fetched into the list. */
  items: ContactSummary[];
  total: number;
  pageSize: number;
  type: ContactType | "all";
  search?: string;
  filters: DirectoryFilter[];
  selectedId?: string;
  /** The current type and search as a query string, kept when a contact is opened. */
  listQuery: string;
}

/** The contact directory: search and filters on top, a list that scrolls on its own, and the count below. */
export function ContactDirectory({ items, total, pageSize, type, search, filters, selectedId, listQuery }: ContactDirectoryProps) {
  const [more, setMore] = useState<ContactSummary[]>([]);
  const [error, setError] = useState("");
  const [loading, startLoading] = useTransition();
  const shown = [...items, ...more];
  const nextPage = Math.floor(shown.length / pageSize) + 1;

  const loadMore = () =>
    startLoading(async () => {
      setError("");
      const result = await callAction(() => listContactsAction({ type, search, page: nextPage }));
      if (!result.success) {
        setError("More contacts couldn't be loaded. Please try again.");
        return;
      }
      const seen = new Set(shown.map((c) => c.id));
      setMore((m) => [...m, ...result.data.items.filter((c) => !seen.has(c.id))]);
    });

  // Up and down arrows move between contacts, like a list box.
  const moveFocus = (e: KeyboardEvent<HTMLUListElement>) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    const links = [...e.currentTarget.querySelectorAll<HTMLAnchorElement>("a[data-detail-link]")];
    const at = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (at < 0) return;
    e.preventDefault();
    links[Math.min(links.length - 1, Math.max(0, at + step))]?.focus();
  };

  return (
    <section aria-label="Contact directory" className="flex min-w-0 flex-col rounded-xl border border-report-border bg-white lg:min-h-0 lg:flex-1 lg:overflow-hidden">
      <header className="flex shrink-0 flex-col gap-3 border-b border-report-border p-4">
        <h2 className="text-[15px] font-semibold text-report-navy">Contact directory</h2>
        <SearchBox id="contact-search" label="Search contacts" placeholder="Search name, mobile or email" />
        <nav aria-label="Filter contacts" className="flex flex-wrap gap-1.5">
          {filters.map((f) => (
            <Link
              key={f.id}
              href={f.href}
              scroll={false}
              aria-current={type === f.id ? "page" : undefined}
              className={cn("inline-flex h-7 items-center rounded-full px-3 text-xs", type === f.id ? "bg-report-navy font-medium text-white" : "bg-report-head text-report-muted hover:text-report-navy")}
            >
              {f.label}
            </Link>
          ))}
        </nav>
      </header>

      <div className="lg:scroll-panel min-w-0 lg:min-h-0 lg:flex-1">
        {shown.length ? (
          <ul onKeyDown={moveFocus} className="flex flex-col gap-0.5 p-2">
            {shown.map((c) => {
              const on = c.id === selectedId;
              return (
                <li key={c.id}>
                  <Link
                    href={`/contacts?${listQuery ? `${listQuery}&` : ""}id=${c.id}`}
                    scroll={false}
                    data-detail-link
                    aria-current={on ? "page" : undefined}
                    className={cn(
                      "flex min-h-[60px] items-center gap-3 rounded-[10px] border-l-[3px] px-3 py-2.5 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-report-blue",
                      on ? "border-report-blue bg-[#e8f0fb]" : "border-transparent hover:bg-[#f4f7fb]",
                    )}
                  >
                    <Avatar name={c.fullName} letters={2} className="size-9 shrink-0 text-xs" />
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className={cn("truncate text-sm text-report-navy", on && "font-semibold")}>{c.fullName}</span>
                      <span className="truncate text-xs text-report-muted">{[CONTACT_TYPE_LABELS[c.contactType], c.patientNo, c.phone].filter(Boolean).join(" · ")}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="px-4 py-10 text-center text-sm text-report-muted">{search ? `No contacts match “${search}”.` : "No contacts in this category yet."}</p>
        )}
        {shown.length < total ? (
          <div className="flex flex-col items-center gap-2 px-4 pb-4">
            {error ? (
              <p role="alert" className="text-xs text-report-negative">
                {error}
              </p>
            ) : null}
            <button type="button" onClick={loadMore} disabled={loading} className="inline-flex h-9 items-center gap-2 rounded-lg border border-report-border px-4 text-[13px] font-medium text-report-navy hover:bg-report-head disabled:opacity-60">
              {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : null}
              {loading ? "Loading…" : `Load ${Math.min(pageSize, total - shown.length)} more`}
            </button>
          </div>
        ) : null}
      </div>

      <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-report-border px-4 py-2.5 text-xs text-report-muted">
        <span aria-live="polite">{shown.length < total ? `Showing ${shown.length.toLocaleString("en-PH")} of ${total.toLocaleString("en-PH")}` : `${total.toLocaleString("en-PH")} ${total === 1 ? "contact" : "contacts"}`}</span>
        <span>Sorted A–Z</span>
      </footer>
    </section>
  );
}
