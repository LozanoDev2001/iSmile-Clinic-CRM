import type { OpeningHours } from "@backend/features/settings/settings.types";

const DAY_NAMES: Record<OpeningHours["day"], string> = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" };

/** "13:30" → "1:30 PM". */
export function formatTime(time: string): string {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export const dayName = (day: OpeningHours["day"]) => DAY_NAMES[day];

export const hoursLabel = (h: OpeningHours) => (h.closed ? "Closed" : `${formatTime(h.open)} – ${formatTime(h.close)}`);

/** Consecutive days with the same hours, e.g. { days: "Mon – Sat", time: "9:00 AM – 6:00 PM" }. */
export function groupHours(hours: OpeningHours[]): { days: string; time: string }[] {
  const groups: { first: OpeningHours["day"]; last: OpeningHours["day"]; time: string }[] = [];
  for (const h of hours) {
    const time = hoursLabel(h);
    const previous = groups.at(-1);
    if (previous?.time === time) previous.last = h.day;
    else groups.push({ first: h.day, last: h.day, time });
  }
  return groups.map((g) => ({ days: g.first === g.last ? g.first : `${g.first} – ${g.last}`, time: g.time }));
}

/** True once the clinic has set at least one open day in the CRM. */
export const hasOpeningHours = (hours: OpeningHours[]) => hours.some((h) => !h.closed);

export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

export const mapsSearchUrl = (query: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
export const mapsEmbedUrl = (query: string) => `https://www.google.com/maps?q=${encodeURIComponent(query)}&output=embed`;
