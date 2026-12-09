import { beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, clinicToday } from "@backend/config/clinic";
import { makeUser } from "../helpers/fixtures";

const mocks = vi.hoisted(() => ({ repo: { answersSince: vi.fn(), saveOnce: vi.fn() } }));

vi.mock("@backend/features/academy/academy.repository", () => ({ academyRepository: mocks.repo }));

const { answerAcademyQuestion, drillFor, getAcademy, streakOf } = await import("@backend/features/academy/academy.service");
const { ACADEMY_QUESTIONS } = await import("@backend/features/academy/academy.questions");

const frontDesk = makeUser("FRONT_DESK");
const dentist = makeUser("DENTIST");
const asDay = (iso: string) => new Date(`${iso}T00:00:00Z`);

beforeEach(() => vi.clearAllMocks());

describe("drillFor", () => {
  it("gives five different questions, the same for the whole day", () => {
    const drill = drillFor("2026-11-20");
    expect(new Set(drill.map((q) => q.id)).size).toBe(5);
    expect(drillFor("2026-11-20")).toEqual(drill);
    expect(drillFor("2026-11-21").map((q) => q.id)).not.toEqual(drill.map((q) => q.id));
  });

  it("only asks questions whose answer is one of the options", () => {
    for (const q of ACADEMY_QUESTIONS) expect(q.answer).toBeLessThan(q.options.length);
  });
});

describe("streakOf", () => {
  it("counts back from today, or from yesterday while today is still open", () => {
    expect(streakOf(new Set(["2026-11-18", "2026-11-19", "2026-11-20"]), "2026-11-20")).toBe(3);
    expect(streakOf(new Set(["2026-11-18", "2026-11-19"]), "2026-11-20")).toBe(2);
    expect(streakOf(new Set(["2026-11-17"]), "2026-11-20")).toBe(0);
  });
});

describe("getAcademy", () => {
  it("adds up the streak, this week's XP and accuracy", async () => {
    const today = clinicToday();
    const yesterday = addDays(today, -1);
    const drill = drillFor(yesterday);
    mocks.repo.answersSince.mockResolvedValue(drill.map((q, i) => ({ day: asDay(yesterday), questionId: q.id, choice: 0, correct: i < 4 })));
    const summary = await getAcademy(frontDesk);
    expect(summary.streak).toBe(1);
    expect(summary.accuracy).toBe(80);
    expect(summary.questions).toHaveLength(5);
    expect(summary.results).toEqual([]);
    expect(summary.questions[0]).not.toHaveProperty("answer");
  });

  it("is limited to the front desk dashboard", async () => {
    await expect(getAcademy(dentist)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("answerAcademyQuestion", () => {
  it("marks the answer and keeps the first one saved", async () => {
    const question = drillFor(clinicToday())[0];
    mocks.repo.saveOnce.mockImplementation(async (data: { choice: number; correct: boolean }) => ({ choice: data.choice, correct: data.correct }));
    const result = await answerAcademyQuestion(frontDesk, { questionId: question.id, choice: question.answer });
    expect(result).toMatchObject({ correct: true, answer: question.answer, why: question.why });
    expect(mocks.repo.saveOnce).toHaveBeenCalledWith(expect.objectContaining({ userId: frontDesk.id, clinicId: frontDesk.clinicId, correct: true }));
  });

  it("refuses questions outside today's drill and answers that are not options", async () => {
    const outside = ACADEMY_QUESTIONS.find((q) => !drillFor(clinicToday()).some((d) => d.id === q.id));
    await expect(answerAcademyQuestion(frontDesk, { questionId: outside?.id, choice: 0 })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(answerAcademyQuestion(frontDesk, { questionId: drillFor(clinicToday())[0].id, choice: 9 })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(mocks.repo.saveOnce).not.toHaveBeenCalled();
  });
});
