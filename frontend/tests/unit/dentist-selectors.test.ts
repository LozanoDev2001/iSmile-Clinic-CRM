import { describe, expect, it } from "vitest";
import {
  chairMinutes,
  doneCount,
  gridRange,
  nextPatient,
  runningTotals,
  singleChair,
  slotPreview,
  toDateTotal,
  todaySubline,
  upcomingPatients,
  utilisation,
} from "@/features/dashboard/dentist-selectors";
import { appointment } from "../fixtures/appointments";

const day = [
  appointment("a", "09:00", 30, "completed"),
  appointment("b", "09:30", 30, "completed"),
  appointment("c", "10:00", 60, "in_progress"),
  appointment("d", "14:00", 30, "confirmed"),
  appointment("e", "15:00", 60, "no_show"),
];

describe("today", () => {
  it("counts done visits and booked chair time without no-shows", () => {
    expect(doneCount(day)).toBe(2);
    expect(chairMinutes(day)).toBe(150);
  });

  it("names the chair only when every visit uses the same one", () => {
    expect(singleChair(day)).toBe("Chair 2");
    expect(singleChair([...day, appointment("f", "16:00", 30, "booked", "Chair 1")])).toBeNull();
    expect(singleChair([appointment("g", "16:00", 30, "booked", null)])).toBeNull();
  });

  it("writes the greeting line", () => {
    expect(todaySubline(day)).toBe("5 patients in Chair 2 today, 2 done so far");
    expect(todaySubline([appointment("h", "09:00", 30, "booked", null)])).toBe("1 patient today, 0 done so far");
    expect(todaySubline([])).toBe("No patients booked today");
  });

  it("finds the next patient still to be seen", () => {
    const upcoming = upcomingPatients(day);
    expect(upcoming.map((p) => p.id)).toEqual(["d"]);
    expect(nextPatient(upcoming, 13 * 60)?.id).toBe("d");
    expect(nextPatient(upcoming, 14 * 60 + 1)).toBeNull();
  });
});

describe("utilisation", () => {
  it("is booked minutes over open minutes, or null when closed", () => {
    expect(utilisation(210, 480)).toBe(44);
    expect(utilisation(0, 0)).toBeNull();
  });
});

describe("running totals", () => {
  it("adds up day by day and compares the same days", () => {
    expect(runningTotals([1, 0, 2])).toEqual([1, 1, 3]);
    expect(runningTotals([])).toEqual([]);
    expect(toDateTotal([1, 2, 3, 4], 2)).toBe(3);
    expect(toDateTotal([1, 2], 0)).toBe(0);
  });
});

describe("schedule", () => {
  it("previews slots and counts the rest", () => {
    expect(slotPreview([1, 2, 3], 2)).toEqual({ shown: [1, 2], more: 1 });
    expect(slotPreview([], 8)).toEqual({ shown: [], more: 0 });
  });

  it("covers opening hours, widened to whole hours around any visit outside them", () => {
    expect(gridRange({ open: 540, close: 1080 }, day)).toEqual({ first: 540, last: 1080 });
    expect(gridRange({ open: 540, close: 1080 }, [appointment("late", "18:30", 60, "booked")])).toEqual({ first: 540, last: 1200 });
    expect(gridRange(null, [])).toBeNull();
  });
});
