import "server-only";
import { toInternationalPhone } from "@backend/features/assessments/assessment.schema";
import { env } from "@backend/lib/env";
import { logger } from "@backend/lib/logging/logger";

export type DeliveryResult = {
  status: "simulated" | "not_sent" | "sent" | "failed";
  providerMessageId: string | null;
};

/** Who and what to send through a connected platform. */
export interface DeliveryTarget {
  channel: string;
  /** The conversation's address on the platform: a phone number for Viber. */
  to: string | null;
  body: string;
}

const PROVIDER_TIMEOUT_MS = 10_000;

/** Development pretends messages are delivered so the inbox can be tried end to end. */
const simulatorOn = () => process.env.NODE_ENV === "development";

const infobip = () =>
  env.INFOBIP_API_KEY && env.INFOBIP_BASE_URL && env.INFOBIP_VIBER_SENDER
    ? { key: env.INFOBIP_API_KEY, baseUrl: env.INFOBIP_BASE_URL.replace(/^https?:\/\//, "").replace(/\/+$/, ""), sender: env.INFOBIP_VIBER_SENDER }
    : null;

/** True when Viber messages really leave the clinic. */
export const isViberConnected = () => infobip() !== null;

/** Infobip wants digits with the country code: 0917… becomes 63917…. */
const toInfobipNumber = (to: string) => toInternationalPhone(to)?.replace(/\D/g, "") ?? "";

async function sendViber(config: NonNullable<ReturnType<typeof infobip>>, to: string, body: string): Promise<DeliveryResult> {
  try {
    const response = await fetch(`https://${config.baseUrl}/viber/2/messages`, {
      method: "POST",
      headers: { Authorization: `App ${config.key}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ messages: [{ sender: config.sender, destinations: [{ to: toInfobipNumber(to) }], content: { type: "TEXT", text: body } }] }),
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });
    const data = (await response.json().catch(() => null)) as { messages?: { messageId?: string }[] } | null;
    const providerMessageId = data?.messages?.[0]?.messageId ?? null;
    if (!response.ok || !providerMessageId) {
      // Status only: the response can echo the recipient's number.
      logger.warn("Viber message not accepted by Infobip", { status: response.status });
      return { status: "failed", providerMessageId: null };
    }
    return { status: "sent", providerMessageId };
  } catch (error) {
    logger.warn("Viber message could not reach Infobip", { error: error instanceof Error ? error.name : "unknown" });
    return { status: "failed", providerMessageId: null };
  }
}

/**
 * Sends one message. Only a given target on a connected platform goes out for real (today: Viber through Infobip);
 * everything else is simulated in development or left "not sent" for staff to send from the app.
 */
export async function deliver(target?: DeliveryTarget): Promise<DeliveryResult> {
  const viber = infobip();
  if (target?.channel === "viber" && target.to && viber) return sendViber(viber, target.to, target.body);
  return { status: simulatorOn() ? "simulated" : "not_sent", providerMessageId: null };
}

export const isSimulatorOn = simulatorOn;
