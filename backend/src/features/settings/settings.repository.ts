import "server-only";
import type { Prisma } from "@backend/generated/prisma/client";
import { prisma, type TransactionClient } from "@backend/lib/prisma";

export const settingsRepository = {
  findClinicSettings(clinicId: string, tx: TransactionClient = prisma) {
    return tx.clinic.findUnique({ where: { id: clinicId }, select: { name: true, settings: true } });
  },

  updateClinicSettings(clinicId: string, settings: Prisma.InputJsonValue, tx: TransactionClient) {
    return tx.clinic.update({ where: { id: clinicId }, data: { settings }, select: { settings: true } });
  },

  /** Sets one field inside a section of clinics.settings, keeping everything else; call inside the transaction that read it. */
  async setSettingsField(clinicId: string, current: unknown, section: string, field: string, value: Prisma.InputJsonValue, tx: TransactionClient) {
    const settings = (current ?? {}) as Record<string, unknown>;
    const existing = typeof settings[section] === "object" && settings[section] !== null ? (settings[section] as Record<string, unknown>) : {};
    await tx.clinic.update({ where: { id: clinicId }, data: { settings: { ...settings, [section]: { ...existing, [field]: value } } as Prisma.InputJsonValue }, select: { id: true } });
  },

  updateClinicProfile(clinicId: string, data: { name: string; settings: Prisma.InputJsonValue }, tx: TransactionClient) {
    return tx.clinic.update({ where: { id: clinicId }, data, select: { id: true } });
  },
};
