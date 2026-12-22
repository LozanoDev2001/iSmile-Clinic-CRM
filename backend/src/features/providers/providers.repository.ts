import "server-only";
import { CLINICAL_PROVIDER_ROLES } from "@backend/config/permissions";
import { z } from "zod";
import { Prisma } from "@backend/generated/prisma/client";
import { prisma, type TransactionClient } from "@backend/lib/prisma";
import { DAYS_PER_WEEK, type Interval, type WeeklyHours } from "./availability";
import { toDesignation, type ClinicalProfile } from "./providers.types";

/** Statuses of an appointment that still holds its time slot in the future. */
export const UPCOMING_STATUSES = ["booked", "confirmed"];

/** The one rule for "clinical provider": active staff member, eligible role, with a profile; `bookableOnly` adds "takes new appointments". */
export function providerWhere(clinicId: string, options: { bookableOnly?: boolean } = {}): Prisma.UserWhereInput {
  return {
    clinicId,
    status: "active",
    userRoles: { some: { role: { code: { in: [...CLINICAL_PROVIDER_ROLES] } } } },
    dentistProfile: options.bookableOnly ? { is: { bookable: true } } : { isNot: null },
  };
}

export interface Schedule {
  weekly: WeeklyHours | null;
  overrides: Map<string, Interval[]>;
}

// DATE columns hold clinic-local dates, stored as UTC midnight.
const asDate = (day: string) => new Date(`${day}T00:00:00Z`);
const dateKey = (date: Date) => date.toISOString().slice(0, 10);

const intervalSchema = z.object({ start: z.number().int(), end: z.number().int() });
const parseDay = (value: Prisma.JsonValue): Interval[] => z.array(intervalSchema).catch([]).parse(value);
const parseWeekly = (value: Prisma.JsonValue | null): WeeklyHours | null => {
  if (value === null) return null;
  const parsed = z.array(z.array(intervalSchema)).length(DAYS_PER_WEEK).safeParse(value);
  // A malformed stored schedule must not quietly widen availability to clinic hours.
  return parsed.success ? parsed.data : Array.from({ length: DAYS_PER_WEEK }, () => []);
};

const parseAreas =(value: Prisma.JsonValue): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);

export const providersRepository = {
  /** Providers who take new appointments, with the services they are set up for. */
  async bookable(clinicId: string, tx: TransactionClient = prisma) {
    const rows = await tx.user.findMany({
      where: providerWhere(clinicId, { bookableOnly: true }),
      select: { id: true, fullName: true, dentistProfile: { select: { services: { select: { serviceId: true, priceOverride: true, durationOverride: true } } } } },
      orderBy: { fullName: "asc" },
    });
    return rows.map((r) => {
      const services = r.dentistProfile?.services ?? [];
      const overrides = services.filter((s) => s.priceOverride !== null || s.durationOverride !== null);
      return {
        id: r.id,
        fullName: r.fullName,
        serviceIds: services.map((s) => s.serviceId),
        overrides: overrides.map((s) => ({ serviceId: s.serviceId, price: s.priceOverride?.toNumber() ?? null, durationMinutes: s.durationOverride })),
      };
    });
  },

  isBookable(clinicId: string, userId: string, tx: TransactionClient = prisma) {
    return tx.user.count({ where: { id: userId, ...providerWhere(clinicId, { bookableOnly: true }) } });
  },

  async findProfile(userId: string, tx: TransactionClient = prisma): Promise<ClinicalProfile | null> {
    const row = await tx.dentistProfile.findUnique({
      where: { userId },
      select: { bookable: true, designation: true, qualifications: true, position: true, credentials: true, affiliations: true, primarySpecialty: true, practiceAreas: true, services: { select: { serviceId: true } } },
    });
    if (!row) return null;
    return {
      bookable: row.bookable,
      designation: toDesignation(row.designation),
      qualifications: row.qualifications,
      position: row.position,
      credentials: row.credentials,
      affiliations: row.affiliations,
      primarySpecialty: row.primarySpecialty,
      practiceAreas: parseAreas(row.practiceAreas),
      serviceIds: row.services.map((s) => s.serviceId),
    };
  },

  async saveProfile(clinicId: string, userId: string, profile: ClinicalProfile, tx: TransactionClient) {
    const data = {
      bookable: profile.bookable,
      designation: profile.designation,
      qualifications: profile.qualifications,
      position: profile.position,
      credentials: profile.credentials,
      affiliations: profile.affiliations,
      primarySpecialty: profile.primarySpecialty,
      practiceAreas: profile.practiceAreas,
    };
    await tx.dentistProfile.upsert({ where: { userId }, create: { userId, clinicId, ...data }, update: data });
    // Only removed services go and only new ones are added, so dentist-specific prices and durations survive a save.
    await tx.dentistService.deleteMany({ where: { userId, serviceId: { notIn: profile.serviceIds } } });
    if (profile.serviceIds.length) await tx.dentistService.createMany({ data: profile.serviceIds.map((serviceId) => ({ userId, serviceId })), skipDuplicates: true });
  },

  /** Gives a new or re-roled dentist the bookable profile the DENTIST role used to imply; an existing profile is left as it is. */
  ensureProfile(clinicId: string, userId: string, tx: TransactionClient) {
    return tx.dentistProfile.upsert({ where: { userId }, create: { userId, clinicId, bookable: true, practiceAreas: [] }, update: {}, select: { userId: true } });
  },

  /** The provider's bookings from `from` on that still hold a slot, with their services. */
  upcomingAppointments(clinicId: string, dentistId: string, from: Date, tx: TransactionClient = prisma) {
    return tx.appointment.findMany({
      where: { clinicId, dentistId, status: { in: UPCOMING_STATUSES }, startsAt: { gte: from } },
      select: {
        id: true,
        startsAt: true,
        endsAt: true,
        patient: { select: { contact: { select: { fullName: true } } } },
        services: { select: { service: { select: { id: true, name: true } } }, orderBy: { position: "asc" } },
      },
      orderBy: { startsAt: "asc" },
    });
  },

  countUpcoming(clinicId: string, dentistId: string, from: Date, tx: TransactionClient = prisma) {
    return tx.appointment.count({ where: { clinicId, dentistId, status: { in: UPCOMING_STATUSES }, startsAt: { gte: from } } });
  },

  /** Weekly hours plus the overrides between two clinic-local dates (inclusive), in one query; no profile means no own schedule. */
  async schedule(userId: string, from: string, to: string, tx: TransactionClient = prisma): Promise<Schedule> {
    const row = await tx.dentistProfile.findUnique({
      where: { userId },
      select: { weeklyHours: true, scheduleOverrides: { where: { date: { gte: asDate(from), lte: asDate(to) } }, select: { date: true, intervals: true } } },
    });
    return {
      weekly: parseWeekly(row?.weeklyHours ?? null),
      overrides: new Map((row?.scheduleOverrides ?? []).map((o) => [dateKey(o.date), parseDay(o.intervals)])),
    };
  },

  async listOverrides(userId: string, from: string) {
    const rows = await prisma.dentistScheduleOverride.findMany({
      where: { userId, date: { gte: asDate(from) } },
      select: { date: true, intervals: true, note: true },
      orderBy: { date: "asc" },
    });
    return rows.map((r) => ({ date: dateKey(r.date), intervals: parseDay(r.intervals), note: r.note }));
  },

  saveWeekly(userId: string, weekly: WeeklyHours | null, tx: TransactionClient) {
    return tx.dentistProfile.update({ where: { userId }, data: { weeklyHours: weekly ? (weekly as unknown as Prisma.InputJsonValue) : Prisma.DbNull }, select: { userId: true } });
  },

  saveOverride(clinicId: string, userId: string, data: { date: string; intervals: Interval[]; note: string | null; updatedById: string }, tx: TransactionClient) {
    const values = { intervals: data.intervals as unknown as Prisma.InputJsonValue, note: data.note, updatedById: data.updatedById };
    return tx.dentistScheduleOverride.upsert({
      where: { userId_date: { userId, date: asDate(data.date) } },
      create: { clinicId, userId, date: asDate(data.date), ...values },
      update: values,
      select: { id: true },
    });
  },

  removeOverride(userId: string, date: string, tx: TransactionClient) {
    return tx.dentistScheduleOverride.deleteMany({ where: { userId, date: asDate(date) } });
  },
};
