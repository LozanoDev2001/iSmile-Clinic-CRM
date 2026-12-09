const MONTH_LONG = new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric", timeZone: "UTC" });
export const monthLong = (m: string) => MONTH_LONG.format(new Date(`${m}-01T00:00:00Z`));
