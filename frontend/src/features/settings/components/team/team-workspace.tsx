"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/shared/modal";

export interface ConfirmOptions {
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface TeamWorkspaceValue {
  setDirty: (id: string, dirty: boolean) => void;
  /** Resolves true when the person confirms. */
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  /** Navigates within the page, asking first when an editor has unsaved changes. */
  navigate: (href: string) => void;
  hasUnsaved: () => boolean;
  /** Bumped after changes that alter the employee directory, so it refetches. */
  directoryVersion: number;
  invalidateDirectory: () => void;
}

const TeamWorkspaceContext = createContext<TeamWorkspaceValue | null>(null);

export function useTeamWorkspace() {
  const value = useContext(TeamWorkspaceContext);
  if (!value) throw new Error("useTeamWorkspace must be used inside <TeamWorkspace>");
  return value;
}

/** Reports an editor's unsaved state; a no-op outside the Team & roles page so shared cards still work elsewhere. */
export function useUnsavedChanges(id: string, dirty: boolean) {
  const setDirty = useContext(TeamWorkspaceContext)?.setDirty;
  useEffect(() => {
    setDirty?.(id, dirty);
  }, [setDirty, id, dirty]);
  useEffect(() => () => setDirty?.(id, false), [setDirty, id]);
}

export const buttonClass = {
  primary: "fill-orange h-10 rounded-full px-5 text-sm font-medium text-[#0E2A47] hover:brightness-105 disabled:opacity-60",
  navy: "btn-navy h-10 rounded-full px-5 text-sm font-medium text-white disabled:opacity-60",
  soft: "h-10 rounded-full border border-[#D5DCE5] bg-white px-4 text-sm text-[#0E2A47] hover:bg-[#F4F6F9] disabled:opacity-60",
  danger: "h-10 rounded-full border border-[#E8A79E] bg-white px-4 text-sm text-[#A1301F] hover:bg-[#FDF1EF] disabled:opacity-60",
  dangerSolid: "h-10 rounded-full bg-[#A1301F] px-5 text-sm font-medium text-white hover:brightness-110 disabled:opacity-60",
} as const;

const DISCARD: ConfirmOptions = {
  title: "Discard unsaved changes?",
  body: "You have changes that are not saved yet. Save them first, or discard them to continue.",
  confirmLabel: "Discard changes",
  cancelLabel: "Keep editing",
  danger: true,
};

type Pending = ConfirmOptions & { resolve: (ok: boolean) => void };

/** Shared state for the Team & roles page: unsaved-change protection, confirmations and directory refreshes. */
export function TeamWorkspace({ children }: { children: ReactNode }) {
  const router = useRouter();
  const dirty = useRef(new Set<string>());
  const [anyDirty, setAnyDirty] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [directoryVersion, setDirectoryVersion] = useState(0);

  const setDirty = useCallback((id: string, isDirty: boolean) => {
    if (isDirty) dirty.current.add(id);
    else dirty.current.delete(id);
    setAnyDirty(dirty.current.size > 0);
  }, []);

  const confirm = useCallback((options: ConfirmOptions) => new Promise<boolean>((resolve) => setPending({ ...options, resolve })), []);

  const navigate = useCallback(
    async (href: string) => {
      if (dirty.current.size && !(await confirm(DISCARD))) return;
      // Editors unmount on navigation and clear their own flags.
      router.push(href, { scroll: false });
    },
    [confirm, router],
  );

  // Closing the tab or reloading with unsaved edits gets the browser's own warning.
  useEffect(() => {
    if (!anyDirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [anyDirty]);

  const value = useMemo<TeamWorkspaceValue>(
    () => ({
      setDirty,
      confirm,
      navigate: (href) => void navigate(href),
      hasUnsaved: () => dirty.current.size > 0,
      directoryVersion,
      invalidateDirectory: () => setDirectoryVersion((v) => v + 1),
    }),
    [setDirty, confirm, navigate, directoryVersion],
  );

  const settle = (ok: boolean) => {
    pending?.resolve(ok);
    setPending(null);
  };

  return (
    <TeamWorkspaceContext.Provider value={value}>
      {children}
      <Modal
        open={!!pending}
        onClose={() => settle(false)}
        title={pending?.title ?? ""}
        footer={
          <>
            <button type="button" onClick={() => settle(false)} className={buttonClass.soft}>
              {pending?.cancelLabel ?? "Cancel"}
            </button>
            <button type="button" autoFocus onClick={() => settle(true)} className={pending?.danger ? buttonClass.dangerSolid : buttonClass.navy}>
              {pending?.confirmLabel}
            </button>
          </>
        }
      >
        {pending?.body ? <div className="text-sm text-[#46566B]">{pending.body}</div> : null}
      </Modal>
    </TeamWorkspaceContext.Provider>
  );
}

/** A link that asks before leaving unsaved changes behind. */
export function GuardedLink({ href, onClick, ...rest }: ComponentProps<typeof Link> & { href: string }) {
  const { navigate, hasUnsaved } = useTeamWorkspace();
  return (
    <Link
      href={href}
      scroll={false}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || !hasUnsaved()) return;
        e.preventDefault();
        navigate(href);
      }}
      {...rest}
    />
  );
}
