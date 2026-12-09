import { describe, expect, it } from "vitest";
import {
  emptyListCopy,
  messagingHref,
  parseMessagingState,
  waitingByChannel,
} from "@/features/messaging/messaging-state";

const CONVERSATION_ID = "11111111-1111-4111-8111-111111111111";
const state = (params: Record<string, string> = {}) =>
  parseMessagingState(params);

describe("waitingByChannel", () => {
  it("counts only conversations waiting for a reply, per channel and in total", () => {
    const counts = waitingByChannel([
      { channel: "whatsapp", needsReply: true },
      { channel: "whatsapp", needsReply: true },
      { channel: "viber", needsReply: false },
      { channel: "email", needsReply: true },
    ]);
    expect(counts).toEqual({ all: 3, whatsapp: 2, email: 1 });
  });

  it("is zero for an empty inbox", () => {
    expect(waitingByChannel([])).toEqual({ all: 0 });
  });
});

describe("messagingHref", () => {
  it("keeps the search, status and open conversation when the channel changes", () => {
    const current = state({
      channel: "whatsapp",
      status: "done",
      q: "ana",
      c: CONVERSATION_ID,
    });
    expect(messagingHref(current, { channel: "messenger" })).toBe(
      `/messaging?channel=messenger&status=done&q=ana&c=${CONVERSATION_ID}`,
    );
  });

  it("drops the channel for the unified inbox", () => {
    expect(messagingHref(state({ channel: "sms" }), { channel: "all" })).toBe(
      "/messaging",
    );
  });
});

describe("emptyListCopy", () => {
  it("talks about the search when one is active", () => {
    expect(
      emptyListCopy(state({ channel: "viber", q: "0917" }), "Viber"),
    ).toEqual({
      title: "No matching conversations",
      hint: "Try another name or mobile number.",
    });
  });

  it("names the channel and offers all channels", () => {
    expect(
      emptyListCopy(state({ channel: "whatsapp", status: "all" }), "WhatsApp"),
    ).toEqual({
      title: "No WhatsApp conversations",
      hint: "Conversations from this channel will appear here.",
      reset: { href: "/messaging?status=all", label: "Show all channels" },
    });
  });

  it("names the status when filtered", () => {
    expect(emptyListCopy(state(), "all")).toMatchObject({
      title: "No open conversations",
      reset: { href: "/messaging?status=all", label: "Show all conversations" },
    });
  });

  it("has nothing to reset when no filter is on", () => {
    expect(
      emptyListCopy(state({ status: "all" }), "all").reset,
    ).toBeUndefined();
  });
});
