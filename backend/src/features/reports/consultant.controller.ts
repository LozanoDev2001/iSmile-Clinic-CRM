"use server";

import { runAction, type ActionResult } from "@backend/lib/api/response";
import { requireAuth } from "@backend/lib/authorization";
import { getConsultantAdvice } from "./consultant.service";
import type { ConsultantAdvice } from "./reports.types";

export async function getConsultantAdviceAction(query: Record<string, string | undefined>): Promise<ActionResult<ConsultantAdvice>> {
  return runAction(async () => getConsultantAdvice(await requireAuth(), query));
}
