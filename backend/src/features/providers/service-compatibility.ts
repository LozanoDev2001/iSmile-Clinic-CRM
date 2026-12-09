/** "verified" only when the provider is set up for every service on the visit; an empty setup is never read as "can do anything". */
export type ServiceCompatibility = "verified" | "unverified" | "not_configured";

export function serviceCompatibility(providerServiceIds: readonly string[], visitServiceIds: readonly string[]): ServiceCompatibility {
  if (!providerServiceIds.length) return "not_configured";
  if (!visitServiceIds.length) return "unverified";
  return visitServiceIds.every((id) => providerServiceIds.includes(id)) ? "verified" : "unverified";
}

/** Booking rule: a dentist with services set up may only be booked for those; one not set up yet stays bookable so setup never blocks the clinic. */
export function canBookFor(providerServiceIds: readonly string[], visitServiceIds: readonly string[]): boolean {
  return serviceCompatibility(providerServiceIds, visitServiceIds) !== "unverified" || !visitServiceIds.length;
}
