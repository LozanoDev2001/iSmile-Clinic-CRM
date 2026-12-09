import { MESSAGE_CHANNELS } from "@backend/features/patients/patient.schema";
import type { ConversationSummary } from "@backend/features/messaging/messaging.types";

export const SECTIONS = ["inbox", "birthdays", "broadcasts", "replies"] as const;
export type Section = (typeof SECTIONS)[number];

export const SECTION_LABELS: Record<Section, string> = { inbox: "Inbox", birthdays: "Birthday greetings", broadcasts: "Broadcasts", replies: "Saved replies" };

/** What the Messaging screen shows is driven by the URL. */
export interface MessagingState {
  section: Section;
  channel: string;
  status: "open" | "done" | "all";
  who: string;
  q?: string;
  c?: string;
  log?: boolean;
  /** Opens "Message on Viber". */
  start?: boolean;
}

export interface MessagingSearchParams {
  section?: string;
  channel?: string;
  status?: string;
  who?: string;
  q?: string;
  c?: string;
  log?: string;
  start?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseMessagingState(p: MessagingSearchParams): MessagingState {
  const { section = "", channel = "", status = "", who = "", c = "" } = p;
  return {
    section: (SECTIONS as readonly string[]).includes(section) ? (section as Section) : "inbox",
    channel: (MESSAGE_CHANNELS as readonly string[]).includes(channel) ? channel : "all",
    status: status === "done" || status === "all" ? status : "open",
    who: UUID.test(who) || ["me", "none"].includes(who) ? who : "all",
    q: p.q?.trim().slice(0, 100) || undefined,
    c: UUID.test(c) ? c : undefined,
    log: p.log === "1",
    start: p.start === "1",
  };
}

export function messagingHref(state: MessagingState, patch: Partial<MessagingState> = {}): string {
  const next = { ...state, ...patch };
  const params = new URLSearchParams();
  if (next.section !== "inbox") params.set("section", next.section);
  if (next.channel !== "all") params.set("channel", next.channel);
  if (next.status !== "open") params.set("status", next.status);
  if (next.who !== "all") params.set("who", next.who);
  if (next.q) params.set("q", next.q);
  if (next.c) params.set("c", next.c);
  if (next.log) params.set("log", "1");
  if (next.start) params.set("start", "1");
  const qs = params.toString();
  return qs ? `/messaging?${qs}` : "/messaging";
}

export const DELIVERY_LABELS: Record<string, string> = {
  not_sent: "Not sent yet",
  sent_manually: "Sent from the app",
  simulated: "Delivered (simulated)",
  sent: "Sent",
  failed: "Not delivered",
};

/** Waiting-for-a-reply counts per channel plus "all", from the open conversations; the side menu badge counts the same way. */
export function waitingByChannel(
  openConversations: Pick<ConversationSummary, "channel" | "needsReply">[],
): Record<string, number> {
  const counts: Record<string, number> = { all: 0 };
  for (const c of openConversations) {
    if (!c.needsReply) continue;
    counts.all += 1;
    counts[c.channel] = (counts[c.channel] ?? 0) + 1;
  }
  return counts;
}

export interface EmptyListCopy {
  title: string;
  hint: string;
  reset?: { href: string; label: string };
}

const FILTERED_HINT =
  "There are no conversations matching your current filters.";

/** What an empty conversation list says, and how to widen it; a search is cleared from the search box itself. */
export function emptyListCopy(
  state: MessagingState,
  channelName: string,
): EmptyListCopy {
  if (state.q)
    return {
      title: "No matching conversations",
      hint: "Try another name or mobile number.",
    };
  const status = state.status === "all" ? "" : `${state.status} `;
  const filtered = state.status !== "all" || state.who !== "all";
  if (state.channel !== "all") {
    return {
      title: `No ${status}${channelName} conversations`,
      hint: filtered
        ? FILTERED_HINT
        : "Conversations from this channel will appear here.",
      reset: {
        href: messagingHref(state, { channel: "all" }),
        label: "Show all channels",
      },
    };
  }
  return {
    title: `No ${status}conversations`,
    hint: filtered ? FILTERED_HINT : "Conversations will appear here.",
    reset: filtered
      ? {
          href: messagingHref(state, { status: "all", who: "all" }),
          label: "Show all conversations",
        }
      : undefined,
  };
}
