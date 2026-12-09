import { describe, expect, it } from "vitest";
import { avatarTone, compactPeso, countdownLabel, dayWord, longDate, shortDate, durationLabel, fullPeso, greetingName, hhmm, initials, kpiDelta, kpiValue, percentChange } from "@/features/dashboard/format";

describe("money", () => {
  it("shortens pesos for cards and keeps the sign", () => {
    expect(compactPeso(91_300)).toBe("₱91.3K");
    expect(compactPeso(0)).toBe("₱0");
    expect(compactPeso(-1_200_000)).toBe("-₱1.2M");
  });

  it("writes whole pesos in full", () => {
    expect(fullPeso(91_300)).toBe("₱91,300");
  });
});

describe("percentChange", () => {
  it("compares with last month, or gives null when last month was zero", () => {
    expect(percentChange(91.3, 62.2)).toBe("+46.8%");
    expect(percentChange(50, 100)).toBe("−50%");
    expect(percentChange(10, 0)).toBeNull();
  });
});

describe("KPI values", () => {
  it("formats counts, percentages and response times", () => {
    expect(kpiValue(null, "count")).toBe("—");
    expect(kpiValue(33.94, "percent")).toBe("33.9%");
    expect(kpiValue(5, "seconds")).toBe("5 sec");
    expect(kpiDelta(30, 25, "count")).toBe("+5");
    expect(kpiDelta(20, 24.9, "percent")).toBe("−4.9 pts");
    expect(kpiDelta(null, 1, "count")).toBeNull();
  });
});

describe("durations", () => {
  it("writes chair time and booking length", () => {
    expect(durationLabel(210)).toBe("3h 30m");
    expect(durationLabel(0)).toBe("0h 00m");
    expect(hhmm(30)).toBe("00:30");
    expect(hhmm(90)).toBe("01:30");
  });

  it("counts down to the next visit", () => {
    expect(countdownLabel(0)).toBe("now");
    expect(countdownLabel(25)).toBe("in 25 min");
    expect(countdownLabel(65)).toBe("in 1h 05m");
  });
});

describe("names", () => {
  it("greets dentists by surname and others by first name", () => {
    expect(greetingName("Dr. Ana Reyes")).toBe("Dr. Reyes");
    expect(greetingName("Dr Lim")).toBe("Dr. Lim");
    expect(greetingName("Joy Ramirez")).toBe("Joy");
    expect(greetingName("Driscoll Tan")).toBe("Driscoll");
  });

  it("takes initials without the title", () => {
    expect(initials("Arvin Manalo")).toBe("AM");
    expect(initials("Dr. Ana Reyes")).toBe("AR");
  });
});

describe("dates", () => {
  it("writes clinic dates the Philippine way", () => {
    expect(longDate("2026-11-02")).toBe("Monday, 2 November 2026");
    expect(shortDate("2026-11-02")).toBe("Mon, 2 Nov");
  });
});

describe("dayWord", () => {
  it("says today, yesterday, or the date", () => {
    expect(dayWord("2026-11-02", "2026-11-02")).toBe("today");
    expect(dayWord("2026-11-01", "2026-11-02")).toBe("yesterday");
    expect(dayWord("2026-10-30", "2026-11-02")).toBe("Fri, 30 Oct");
  });
});

describe("avatarTone", () => {
  it("gives the same name the same tint from the palette", () => {
    expect(avatarTone("Arvin Manalo")).toBe(avatarTone("Arvin Manalo"));
    expect(["#DCEAFB", "#FDE3BD", "#D7F2E5", "#FBD9D4", "#E6E0FA"]).toContain(avatarTone("Kyle Ong"));
    expect(avatarTone("")).toBe("#DCEAFB");
  });
});
