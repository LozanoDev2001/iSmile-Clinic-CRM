import "server-only";
import { prisma } from "@backend/lib/prisma";

export const academyRepository = {
  answersSince(userId: string, from: Date) {
    return prisma.academyAnswer.findMany({
      where: { userId, day: { gte: from } },
      select: { day: true, questionId: true, choice: true, correct: true },
    });
  },

  /** Keeps the first answer, so answering twice never counts twice. */
  saveOnce(data: { clinicId: string; userId: string; day: Date; questionId: string; choice: number; correct: boolean }) {
    return prisma.academyAnswer.upsert({
      where: { userId_day_questionId: { userId: data.userId, day: data.day, questionId: data.questionId } },
      create: data,
      update: {},
      select: { choice: true, correct: true },
    });
  },
};
