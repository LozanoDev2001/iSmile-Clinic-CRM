"use server";

import { revalidatePath } from "next/cache";
import { runAction, type ActionResult } from "@backend/lib/api/response";
import { requireAuth } from "@backend/lib/authorization";
import { answerAcademyQuestion } from "./academy.service";
import type { AcademyAnswerInput, AcademyResult } from "./academy.types";

export async function answerAcademyQuestionAction(input: AcademyAnswerInput): Promise<ActionResult<AcademyResult>> {
  return runAction(async () => {
    const result = await answerAcademyQuestion(await requireAuth(), input);
    revalidatePath("/dashboard");
    return result;
  });
}
