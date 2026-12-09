import "server-only";
import { addDays, clinicToday, weekdayOf } from "@backend/config/clinic";
import { assertPermission, type AuthUser } from "@backend/lib/authorization";
import { Errors } from "@backend/lib/errors/app-error";
import { ACADEMY_QUESTIONS, type AcademyQuestion } from "./academy.questions";
import { academyRepository } from "./academy.repository";
import { ACADEMY_DRILL_SIZE, ACADEMY_XP_PER_CORRECT, academyAnswerSchema } from "./academy.schema";
import type { AcademyResult, AcademySummary } from "./academy.types";

const MS_PER_DAY = 86_400_000;
const PERCENT = 100;
const HISTORY_DAYS = 90;
const DAYS_PER_WEEK = 7;
// weekdayOf counts from Sunday; adding 6 makes Monday day 0.
const DAYS_TO_MONDAY = 6;

const asDay = (isoDate: string) => new Date(`${isoDate}T00:00:00Z`);
const isoOf = (day: Date) => day.toISOString().slice(0, 10);

/** The same five questions for everyone on a given day, moving through the bank day by day. */
export function drillFor(isoDate: string): AcademyQuestion[] {
  const start = (Math.floor(asDay(isoDate).getTime() / MS_PER_DAY) * ACADEMY_DRILL_SIZE) % ACADEMY_QUESTIONS.length;
  return Array.from({ length: ACADEMY_DRILL_SIZE }, (_, i) => ACADEMY_QUESTIONS[(start + i) % ACADEMY_QUESTIONS.length]);
}

const resultOf = (q: AcademyQuestion, choice: number, correct: boolean): AcademyResult => ({ questionId: q.id, choice, correct, answer: q.answer, why: q.why });

/** Consecutive completed days ending today, or yesterday when today's drill is still open. */
export function streakOf(completedDays: Set<string>, today: string): number {
  let day = completedDays.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (completedDays.has(day)) {
    streak += 1;
    day = addDays(day, -1);
  }
  return streak;
}

export async function getAcademy(user: AuthUser): Promise<AcademySummary> {
  assertPermission(user, "dashboards.frontdesk");
  const today = clinicToday();
  const monday = addDays(today, -((weekdayOf(today) + DAYS_TO_MONDAY) % DAYS_PER_WEEK));
  const rows = (await academyRepository.answersSince(user.id, asDay(addDays(today, -HISTORY_DAYS)))).map((r) => ({ ...r, day: isoOf(r.day) }));

  const perDay = new Map<string, number>();
  for (const r of rows) perDay.set(r.day, (perDay.get(r.day) ?? 0) + 1);
  const completed = new Set([...perDay].filter(([, n]) => n >= ACADEMY_DRILL_SIZE).map(([day]) => day));
  const correct = rows.filter((r) => r.correct).length;

  const drill = drillFor(today);
  const answeredToday = new Map(rows.filter((r) => r.day === today).map((r) => [r.questionId, r]));
  return {
    streak: streakOf(completed, today),
    xpThisWeek: rows.filter((r) => r.correct && r.day >= monday).length * ACADEMY_XP_PER_CORRECT,
    accuracy: rows.length ? Math.round((correct / rows.length) * PERCENT) : null,
    drillSize: ACADEMY_DRILL_SIZE,
    questions: drill.map(({ id, topic, question, options }) => ({ id, topic, question, options })),
    results: drill.flatMap((q) => {
      const a = answeredToday.get(q.id);
      return a ? [resultOf(q, a.choice, a.correct)] : [];
    }),
  };
}

export async function answerAcademyQuestion(user: AuthUser, input: unknown): Promise<AcademyResult> {
  assertPermission(user, "dashboards.frontdesk");
  const { questionId, choice } = academyAnswerSchema.parse(input);
  const today = clinicToday();
  const question = drillFor(today).find((q) => q.id === questionId);
  if (!question) throw Errors.validation({ questionId: ["This question is not in today's drill"] });
  if (choice >= question.options.length) throw Errors.validation({ choice: ["Choose one of the answers"] });
  const saved = await academyRepository.saveOnce({ clinicId: user.clinicId, userId: user.id, day: asDay(today), questionId, choice, correct: choice === question.answer });
  return resultOf(question, saved.choice, saved.correct);
}
