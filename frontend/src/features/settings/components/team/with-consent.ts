import { toast } from "sonner";
import type { ActionResult } from "@backend/lib/api/response";
import type { ConfirmOptions } from "./team-workspace";
import { callAction } from "@/lib/call-action";

/**
 * Runs a save; when the server reports upcoming appointments the change leaves behind,
 * shows its notice once and retries with consent. Toasts the outcome and resolves whether it saved.
 */
export async function withConsent<T>(
  action: (confirmImpact: boolean) => Promise<ActionResult<T>>,
  confirm: (options: ConfirmOptions) => Promise<boolean>,
): Promise<ActionResult<T> | null> {
  let result = await callAction(() => action(false));
  const notice = !result.success && result.error.fields?.confirmImpact?.[0];
  if (notice) {
    if (!(await confirm({ title: "Upcoming appointments affected", body: notice, confirmLabel: "Save anyway", cancelLabel: "Keep editing" }))) return null;
    result = await callAction(() => action(true));
  }
  if (result.success) toast.success(result.message ?? "Saved.");
  else toast.error(result.error.message);
  return result;
}
