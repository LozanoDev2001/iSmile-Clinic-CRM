import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ INFOBIP_API_KEY: "key" as string | undefined, INFOBIP_BASE_URL: "https://abc.api.infobip.com/", INFOBIP_VIBER_SENDER: "IBSelfServe" }));
vi.mock("@backend/lib/env", () => ({ env }));
vi.mock("@backend/lib/logging/logger", () => ({ logger: { warn: vi.fn() } }));

const { deliver } = await import("@backend/features/messaging/messaging.delivery");

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  env.INFOBIP_API_KEY = "key";
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const accepted = () => new Response(JSON.stringify({ messages: [{ messageId: "m-1" }] }), { status: 200 });

describe("deliver", () => {
  it("sends a Viber reply through Infobip with the number in international form", async () => {
    fetchMock.mockResolvedValue(accepted());
    const result = await deliver({ channel: "viber", to: "09674664117", body: "Hi, this is iSmile Dental Home." });

    expect(result).toEqual({ status: "sent", providerMessageId: "m-1" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://abc.api.infobip.com/viber/2/messages");
    expect(init.headers.Authorization).toBe("App key");
    expect(JSON.parse(init.body)).toEqual({
      messages: [{ sender: "IBSelfServe", destinations: [{ to: "639674664117" }], content: { type: "TEXT", text: "Hi, this is iSmile Dental Home." } }],
    });
  });

  it("marks the message failed when Infobip refuses it or can't be reached", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ requestError: {} }), { status: 401 }));
    expect(await deliver({ channel: "viber", to: "639674664117", body: "Hi" })).toEqual({ status: "failed", providerMessageId: null });
    fetchMock.mockRejectedValue(new Error("offline"));
    expect(await deliver({ channel: "viber", to: "639674664117", body: "Hi" })).toEqual({ status: "failed", providerMessageId: null });
  });

  it("never calls Infobip for other channels, missing settings, or no target", async () => {
    await deliver({ channel: "messenger", to: "639674664117", body: "Hi" });
    await deliver();
    env.INFOBIP_API_KEY = undefined;
    await deliver({ channel: "viber", to: "639674664117", body: "Hi" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
