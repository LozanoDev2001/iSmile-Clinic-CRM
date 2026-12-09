import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { env } from "@backend/lib/env";
import { Errors } from "@backend/lib/errors/app-error";
import type { z } from "zod";
import { miaDraftOutputSchema } from "./crwdforce.schema";
import { DRAFT_JSON_SCHEMA } from "./crwdforce.prompt";
import type { MiaDraftOutput } from "./crwdforce.types";

export const MIA_MODEL = "claude-opus-5-5";
const MAX_TOKENS = 16000;

let client: Anthropic | null = null;

export const isMiaConnected = () => !!env.ANTHROPIC_API_KEY;

function anthropic(): Anthropic {
  if (!env.ANTHROPIC_API_KEY)
    throw Errors.conflict(
      "Mia isn't connected yet. Add the clinic's ANTHROPIC_API_KEY to the server settings.",
    );
  client ??= new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  return client;
}

export interface MiaResult<T> {
  output: T;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

export type DraftResult = MiaResult<MiaDraftOutput>;

/** What Mia tells staff when a request fails, worded for the job she was asked to do. */
interface MiaMessages {
  failed: string;
  refused: string;
  cutOff: string;
  wrongShape: string;
}

/** Asks Claude for one JSON answer in a fixed shape and validates it. A request Claude declines falls back to another model server-side. */
export async function requestJson<T>(system: string, userContent: string, jsonSchema: Record<string, unknown>, output: z.ZodType<T>, messages: MiaMessages): Promise<MiaResult<T>> {
  let response: Anthropic.Beta.BetaMessage;
  try {
    response = await anthropic().beta.messages.create({
      model: MIA_MODEL,
      max_tokens: MAX_TOKENS,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      cache_control: { type: "ephemeral" },
      system,
      output_config: {
        effort: "medium",
        format: { type: "json_schema", schema: jsonSchema },
      },
      messages: [{ role: "user", content: userContent }],
    });
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) throw Errors.conflict("Mia couldn't sign in to Claude. Check the ANTHROPIC_API_KEY.");
    if (error instanceof Anthropic.RateLimitError) throw Errors.rateLimited("Mia is busy right now. Try again in a minute.");
    if (error instanceof Anthropic.APIError) throw Errors.conflict(messages.failed);
    throw error;
  }

  if (response.stop_reason === "refusal") throw Errors.conflict(messages.refused);
  if (response.stop_reason === "max_tokens") throw Errors.conflict(messages.cutOff);
  const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw Errors.conflict(messages.wrongShape);
  }
  const result = output.safeParse(parsed);
  if (!result.success) throw Errors.conflict(messages.wrongShape);
  return { output: result.data, model: response.model, inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens };
}

/** Asks Claude for one draft reply in the fixed JSON shape. */
export function requestDraft(system: string, userContent: string): Promise<DraftResult> {
  return requestJson(system, userContent, DRAFT_JSON_SCHEMA, miaDraftOutputSchema, {
    failed: "Mia couldn't write a draft just now. Try again.",
    refused: "Mia can't help with this message. Please reply yourself.",
    cutOff: "Mia's draft was cut off. Try again.",
    wrongShape: "Mia's draft came back in the wrong shape. Try again.",
  });
}
