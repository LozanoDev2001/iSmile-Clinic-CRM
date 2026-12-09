import Link from "next/link";
import { Avatar } from "@/components/shared/avatar";
import { ListScreen } from "@/components/shared/master-detail";
import { SearchBox } from "@/components/shared/search-box";
import { cn } from "@/lib/utils";
import { formatLeadTime } from "@/features/leads/format";
import { CHANNEL_LABELS, labelOf } from "@/features/patients/format";
import type { ConversationDetail, ConversationSummary, SavedReply } from "@backend/features/messaging/messaging.types";
import { MESSAGE_CHANNELS } from "@backend/features/patients/patient.schema";
import type { NamedRef } from "@backend/features/patients/patients.types";
import { DELIVERY_LABELS, emptyListCopy, messagingHref, type MessagingState } from "../messaging-state";
import { ChannelIcon } from "./channel-icon";
import { ChannelSelect, type ChannelOption } from "./channel-select";
import { Composer, type MiaAssist } from "./composer";
import { AssignSelect, MarkSentButton, StatusButton } from "./conversation-actions";

const KIND_LABELS: Record<string, string> = { birthday: "Birthday greeting", broadcast: "Broadcast" };
const channelLabel = (c: string) => labelOf(CHANNEL_LABELS, c) ?? c;
const STATUS_TABS = [
  ["open", "Open"],
  ["done", "Done"],
  ["all", "All"],
] as const;
const tab = (on: boolean) =>
  cn(
    "-mb-px grid h-11 flex-1 place-items-center border-b-2 text-sm font-medium outline-none focus-visible:rounded-t-md focus-visible:bg-[#F4F6F9]",
    on ? "border-[#0E2A47] text-[#0E2A47]" : "border-transparent text-[#5E6B7E] hover:text-[#0E2A47]",
  );

interface ConversationListProps {
  state: MessagingState;
  conversations: ConversationSummary[];
  waiting: Record<string, number>;
  /** An open conversation that the current filters leave out of the list. */
  openElsewhere: boolean;
}

function ConversationList({ state, conversations, waiting, openElsewhere }: ConversationListProps) {
  const channels: ChannelOption[] = ["all", ...MESSAGE_CHANNELS].map((c) => ({
    value: c,
    label: c === "all" ? "All channels" : channelLabel(c),
    href: messagingHref(state, { channel: c }),
    waiting: waiting[c] ?? 0,
  }));
  const empty = conversations.length === 0 ? emptyListCopy(state, channelLabel(state.channel)) : null;

  return (
    <section aria-label="Conversations" className="glass-card flex min-w-0 flex-col rounded-[24px] p-4 xl:min-h-0 xl:flex-1">
      <div className="flex shrink-0 flex-col gap-2.5">
        <SearchBox id="conversation-search" label="Search conversations" placeholder="Search name or mobile" clearable />
        <ChannelSelect value={state.channel} options={channels} />
        <nav aria-label="Conversation status" className="flex border-b border-[#E3E7ED]">
          {STATUS_TABS.map(([s, l]) => (
            <Link key={s} href={messagingHref(state, { status: s })} scroll={false} aria-current={state.status === s ? "page" : undefined} className={tab(state.status === s)}>
              {l}
            </Link>
          ))}
          {/* Mine narrows by assignee on top of the status, so it toggles on its own. */}
          <span aria-hidden className="my-3 w-px bg-[#E3E7ED]" />
          <Link href={messagingHref(state, { who: state.who === "me" ? "all" : "me" })} scroll={false} aria-current={state.who === "me" ? "page" : undefined} className={tab(state.who === "me")}>
            Mine
          </Link>
        </nav>
      </div>
      {openElsewhere ? <p className="mt-2 shrink-0 rounded-[12px] bg-[#F4F6F9] px-3 py-2 text-xs text-[#5E6B7E]">The open conversation isn&apos;t in this list.</p> : null}
      {/* Below xl the page itself scrolls, so the list's position can be restored on return; a new filter starts the list at the top. */}
      <ul key={`${state.channel}|${state.status}|${state.who}|${state.q ?? ""}`} className="-mx-1 mt-2 flex flex-col gap-0.5 px-1 xl:min-h-0 xl:flex-1 xl:overflow-y-auto xl:overscroll-contain">
        {conversations.map((c) => (
          <li key={c.id}>
            <Link
              href={messagingHref(state, { c: c.id })}
              data-detail-link
              aria-current={c.id === state.c ? "page" : undefined}
              className={cn("flex min-h-14 items-center gap-3 rounded-[16px] border p-2.5 focus-visible:outline-2 focus-visible:outline-[#1D5296] active:bg-[#EAF0F7]", c.id === state.c ? "border-[#BCD3F2] bg-[#E5EEF9]" : "border-transparent hover:bg-[#F4F6F9]")}
            >
              <span className="relative shrink-0">
                <Avatar name={c.contact.name} letters={2} />
                <span className="absolute -right-1 -bottom-1 grid size-[18px] place-items-center rounded-full bg-white shadow-[0_0_0_1.5px_#fff,0_0_0_2.5px_#DCE3EC]">
                  <ChannelIcon channel={c.channel} className="size-3" />
                </span>
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex items-center gap-2">
                  <span title={c.contact.name} className={cn("truncate text-[15px] text-[#0E2A47]", c.needsReply ? "font-semibold" : "font-medium")}>
                    {c.contact.name}
                  </span>
                  <span className="sr-only">on {channelLabel(c.channel)}</span>
                  {c.needsReply ? <span className="ml-auto size-2 shrink-0 rounded-full bg-[#F39A1E]" role="img" aria-label="Waiting for a reply" /> : null}
                </span>
                <span className={cn("truncate text-[13px]", c.needsReply ? "text-[#3B4A5E]" : "text-[#5E6B7E]")}>
                  {c.lastMessage ? `${c.lastMessage.direction === "out" ? "You: " : ""}${c.lastMessage.body ?? ""}` : "No messages"}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {empty ? (
        <div className="flex flex-col items-center gap-1 px-4 py-8 text-center">
          <p className="text-sm font-medium text-[#0E2A47]">{empty.title}</p>
          <p className="text-[13px] text-[#5E6B7E]">{empty.hint}</p>
          {empty.reset ? (
            <Link href={empty.reset.href} scroll={false} className="mt-2 inline-flex h-11 items-center rounded-full px-4 text-sm font-medium text-[#1D5296] hover:bg-[#F4F6F9]">
              {empty.reset.label}
            </Link>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function Thread({ conversation: c, savedReplies, canSend, mia }: { conversation: ConversationDetail; savedReplies: SavedReply[]; canSend: boolean; mia: MiaAssist | null }) {
  return (
    <section aria-label={`Conversation with ${c.contact.name}`} className="glass-card flex h-[75dvh] min-h-[420px] min-w-0 flex-col gap-3 rounded-[24px] p-4 max-xl:screen-in-right xl:h-auto xl:min-h-0">
      <div className="flex shrink-0 items-center gap-3 border-b border-[#E3E7ED] pb-3">
        <Avatar name={c.contact.name} letters={2} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-lg">{c.contact.name}</span>
          <span className="text-xs text-[#5E6B7E]">
            {channelLabel(c.channel)} · {c.status === "open" ? "Open" : "Done"}
          </span>
        </span>
        {canSend ? <StatusButton conversationId={c.id} status={c.status} /> : null}
      </div>
      {/* Reversed column: the thread opens scrolled to the newest message without any script. */}
      <ol aria-label="Messages" className="flex min-h-0 flex-1 flex-col-reverse gap-2 overflow-y-auto pr-1">
        {[...c.messages].reverse().map((m) => (
          <li key={m.id} className={cn("flex max-w-[80%] flex-col gap-0.5", m.direction === "out" ? "self-end items-end" : "self-start")}>
            {KIND_LABELS[m.kind] ? <span className="text-[11px] text-[#5E6B7E]">{KIND_LABELS[m.kind]}</span> : null}
            <span className={cn("rounded-2xl px-3.5 py-2 text-sm whitespace-pre-line", m.direction === "out" ? "bg-[#1D5296] text-white" : "bg-white text-[#0E2A47] shadow-sm")}>{m.body}</span>
            <span className="flex flex-wrap items-center gap-x-2 text-[11px] text-[#5E6B7E]">
              {formatLeadTime(m.sentAt)}
              {m.direction === "out" && m.senderName ? ` · ${m.senderName}` : ""}
              {m.direction === "out" && m.deliveryStatus ? (
                <span className={m.deliveryStatus === "not_sent" ? "font-medium text-[#A55A00]" : undefined}>· {DELIVERY_LABELS[m.deliveryStatus] ?? m.deliveryStatus}</span>
              ) : null}
              {m.direction === "out" && m.deliveryStatus === "not_sent" && canSend ? <MarkSentButton messageId={m.id} /> : null}
            </span>
          </li>
        ))}
      </ol>
      {canSend ? (
        <div className="shrink-0 border-t border-[#E3E7ED] pt-3">
          <Composer conversationId={c.id} savedReplies={savedReplies} fill={c.fill} channelLabel={channelLabel(c.channel)} mia={mia} />
        </div>
      ) : null}
    </section>
  );
}

function ContextPanel({ conversation: c, staff, canSend, canBook }: { conversation: ConversationDetail; staff: NamedRef[]; canSend: boolean; canBook: boolean }) {
  return (
    <aside aria-label="About this person" className="glass-card flex min-w-0 flex-col gap-3 rounded-[24px] p-4 text-sm max-xl:screen-in-right xl:max-h-full xl:self-start xl:overflow-y-auto">
      <h2 className="text-base font-medium">About {c.contact.name.split(" ")[0]}</h2>
      <dl className="grid grid-cols-[90px_minmax(0,1fr)] gap-x-2 gap-y-1.5">
        <dt className="text-[#5E6B7E]">Type</dt>
        <dd className="capitalize">{c.contact.contactType}</dd>
        <dt className="text-[#5E6B7E]">Mobile</dt>
        <dd>{c.contactPhone ?? "—"}</dd>
        <dt className="text-[#5E6B7E]">Email</dt>
        <dd className="truncate">{c.contactEmail ?? "—"}</dd>
        {c.fill.next_appointment ? (
          <>
            <dt className="text-[#5E6B7E]">Next visit</dt>
            <dd>{c.fill.next_appointment}</dd>
          </>
        ) : null}
      </dl>
      <div className="flex flex-col gap-1.5">
        {c.patient ? (
          <Link href={`/patients/${c.patient.id}`} className="text-[#1D5296] underline">
            Patient file {c.patient.patientNo}
          </Link>
        ) : null}
        {c.openLead ? (
          <Link href={`/leads?lead=${c.openLead.id}`} className="text-[#1D5296] underline">
            Open lead
          </Link>
        ) : null}
        {c.patient && canBook ? (
          <Link href={`/calendar?form=new&patient=${c.patient.id}`} className="text-[#1D5296] underline">
            Book a visit
          </Link>
        ) : null}
        <Link href={`/contacts?id=${c.contact.id}`} className="text-[#1D5296] underline">
          Contact details
        </Link>
      </div>
      {canSend ? <AssignSelect conversationId={c.id} assigneeId={c.assignee?.id ?? null} staff={staff} /> : <p>Handled by {c.assignee?.name ?? "no one yet"}</p>}
    </aside>
  );
}

interface InboxViewProps {
  state: MessagingState;
  conversations: ConversationSummary[];
  waiting: Record<string, number>;
  conversation: ConversationDetail | null;
  savedReplies: SavedReply[];
  staff: NamedRef[];
  canSend: boolean;
  canBook: boolean;
  mia: MiaAssist | null;
}

export function InboxView({ state, conversations, waiting, conversation, savedReplies, staff, canSend, canBook, mia }: InboxViewProps) {
  return (
    // Wide screens: the inbox fills the window below the tabs, and each panel scrolls on its own.
    // Below xl the list and an open conversation are separate screens, as on Patients.
    <div className="grid gap-4 xl:h-[calc(100dvh-15.5rem)] xl:min-h-[420px] xl:grid-cols-[320px_minmax(0,1fr)_260px]">
      <ListScreen singleScreen="(width < 80rem)" returnClass="max-xl:screen-in-left" className={cn("xl:flex xl:min-h-0 xl:flex-col", conversation && "max-xl:hidden")}>
        <ConversationList state={state} conversations={conversations} waiting={waiting} openElsewhere={!!conversation && !conversations.some((c) => c.id === conversation.id)} />
      </ListScreen>
      {conversation ? (
        <>
          <Thread conversation={conversation} savedReplies={savedReplies} canSend={canSend} mia={mia} />
          <ContextPanel conversation={conversation} staff={staff} canSend={canSend} canBook={canBook} />
        </>
      ) : (
        <section className="glass-card self-start rounded-[24px] p-10 text-center text-sm text-[#5E6B7E] max-xl:hidden xl:col-span-2">Pick a conversation to read it and reply.</section>
      )}
    </div>
  );
}
