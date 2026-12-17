"use server";

import { runAction, type ActionResult } from "@backend/lib/api/response";
import { requireAuth } from "@backend/lib/authorization";
import { getActivityDetail } from "./activity.service";
import type { ActivityDetail } from "./activity.types";

/** One activity's details; the service checks `audit.read` and the module's read permission. */
export async function getActivityDetailAction(id: string): Promise<ActionResult<ActivityDetail>> {
  return runAction(async () => getActivityDetail(await requireAuth(), id));
}
