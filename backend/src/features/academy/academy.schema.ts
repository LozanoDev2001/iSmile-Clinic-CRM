import { z } from "zod";

export const ACADEMY_DRILL_SIZE = 5;
export const ACADEMY_XP_PER_CORRECT = 10;

export const academyAnswerSchema = z.object({
  questionId: z.string().trim().min(1).max(40),
  choice: z.number().int().min(0),
});
