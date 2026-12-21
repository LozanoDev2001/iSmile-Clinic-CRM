import { describe, expect, it } from "vitest";
import { OUTSIDE_METRO_MANILA, optionalCity } from "@backend/features/locations/city";
import { LOCALITIES, contactCityData, findLocality, localityOf } from "@backend/features/locations/localities";

const MAKATI = "1380300000";
const ANTIPOLO = "0405802000";

describe("localities", () => {
  it("lists every Philippine city and municipality once, with the 17 of Metro Manila inside", () => {
    expect(LOCALITIES).toHaveLength(1642);
    expect(new Set(LOCALITIES.map((l) => l.psgc)).size).toBe(LOCALITIES.length);
    expect(LOCALITIES.filter((l) => l.inside)).toHaveLength(17);
  });

  it("finds places by code", () => {
    expect(findLocality(ANTIPOLO)).toMatchObject({ name: "Antipolo City", province: "Rizal", inside: false, regionName: "Calabarzon" });
    expect(findLocality("0000000000")).toBeNull();
    expect(findLocality(null)).toBeNull();
  });

  it("reads a contact's place from its code, else a Metro Manila name, never from other text", () => {
    expect(localityOf({ city: null, cityPsgc: ANTIPOLO })?.name).toBe("Antipolo City");
    expect(localityOf({ city: "Makati", cityPsgc: null })?.psgc).toBe(MAKATI);
    expect(localityOf({ city: OUTSIDE_METRO_MANILA, cityPsgc: null })).toBeNull();
    expect(localityOf({ city: null, cityPsgc: null })).toBeNull();
  });
});

describe("contactCityData", () => {
  it("leaves the city alone when none is sent", () => {
    expect(contactCityData(undefined)).toEqual({});
  });

  it("keeps a Metro Manila city's code in step with its name", () => {
    expect(contactCityData("Makati")).toEqual({ city: "Makati", cityPsgc: MAKATI });
  });

  it("stores Outside Metro Manila and a blank without a code", () => {
    expect(contactCityData(OUTSIDE_METRO_MANILA)).toEqual({ city: OUTSIDE_METRO_MANILA, cityPsgc: null });
    expect(contactCityData(null)).toEqual({ city: null, cityPsgc: null });
  });
});

describe("optionalCity", () => {
  it("accepts a listed city, treats blank as none and keeps an omitted field omitted", () => {
    expect(optionalCity.parse("Pasig")).toBe("Pasig");
    expect(optionalCity.parse(OUTSIDE_METRO_MANILA)).toBe(OUTSIDE_METRO_MANILA);
    expect(optionalCity.parse("")).toBeNull();
    expect(optionalCity.parse(null)).toBeNull();
    expect(optionalCity.parse(undefined)).toBeUndefined();
    expect(optionalCity.safeParse("Antipolo").success).toBe(false);
  });
});
