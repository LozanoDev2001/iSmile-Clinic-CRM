/** Services & prices against a real database: the defaults sync and dentist-specific overrides. */
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Role } from "@backend/config/permissions";
import { connectTestDatabase, resetDatabase } from "../helpers/db";

const enabled = connectTestDatabase();
vi.mock("@backend/lib/auth", () => ({ auth: async () => null }));
vi.mock("@backend/lib/email/mailer", () => ({ sendEmail: vi.fn() }));

describe.skipIf(!enabled)("services and prices against the database", async () => {
  const { prisma } = await import("@backend/lib/prisma");
  const { syncCatalogDefaults } = await import("../../prisma/catalog-defaults");
  const { DEFAULT_DRAFT_SERVICES } = await import("@backend/features/catalog/default-price-list");
  const { providersRepository } = await import("@backend/features/providers/providers.repository");

  let clinicId: string;
  let roleIds: Map<Role, string>;

  beforeAll(async () => {
    roleIds = await resetDatabase(prisma);
    // A clinic that saved the earlier category list, one renamed by staff, and two standard items.
    const categories = [
      { key: "general_dentistry", label: "General dentistry", active: true },
      { key: "orthodontics", label: "Orthodontics", active: true },
      { key: "endodontics", label: "Root canals", active: true },
    ];
    clinicId = (await prisma.clinic.create({ data: { name: "Clinic", settings: { catalog: { categories } } } })).id;
    await prisma.service.createMany({
      data: [
        { clinicId, code: "RCT", name: "Root canal treatment, molar", price: 14000, kind: "service", durationMinutes: 90, categoryKey: "general_dentistry" },
        { clinicId, code: "PROPH", name: "Oral prophylaxis (cleaning)", price: 1300, kind: "service", durationMinutes: 60, categoryKey: "orthodontics" },
        { clinicId, code: "MED", name: "Prescribed medicine, pain relief", price: 450, kind: "product" },
      ],
    });
  });

  it("adds missing categories, keeps staff renames and filing, retypes medicines and adds unpriced drafts", async () => {
    const first = await syncCatalogDefaults(prisma, clinicId);
    const clinic = await prisma.clinic.findUniqueOrThrow({ where: { id: clinicId }, select: { settings: true } });
    const stored = clinic.settings as { catalog: { categories: { key: string; label: string; active: boolean }[] }; clinical: { specialties: { key: string }[] } };
    const list = stored.catalog.categories;

    // The clinic had no specialty list of its own, so the defaults are now stored as its data.
    expect(first.listsSaved).toBe(1);
    expect(stored.clinical.specialties.map((sp) => sp.key)).toEqual(["orthodontics", "pediatric_dentistry", "endodontics", "periodontics", "prosthodontics", "oral_surgery", "oral_medicine", "oral_radiology", "other_specialty"]);

    expect(list.find((c) => c.key === "general_dentistry")).toMatchObject({ active: false });
    expect(list.find((c) => c.key === "endodontics")).toMatchObject({ label: "Root canals" });
    expect(list.some((c) => c.key === "implant_dentistry")).toBe(true);

    const services = await prisma.service.findMany({ where: { clinicId }, select: { code: true, name: true, kind: true, categoryKey: true, active: true, price: true } });
    expect(services.find((s) => s.code === "RCT")?.categoryKey).toBe("endodontics");
    expect(services.find((s) => s.code === "PROPH")?.categoryKey).toBe("orthodontics");
    expect(services.find((s) => s.code === "MED")?.kind).toBe("medicine");

    // "Oral prophylaxis (cleaning)" is already on the list, so its draft is skipped.
    const drafts = services.filter((s) => s.code.startsWith("DEF-"));
    expect(drafts).toHaveLength(DEFAULT_DRAFT_SERVICES.length - 1);
    expect(drafts.every((s) => !s.active && s.price.toNumber() === 0)).toBe(true);
    expect(first.draftsAdded).toBe(DEFAULT_DRAFT_SERVICES.length - 1);
    expect(await prisma.dentistService.count()).toBe(0);
  });

  it("changes nothing when run again", async () => {
    await expect(syncCatalogDefaults(prisma, clinicId)).resolves.toEqual({ listsSaved: 0, specialtiesAdded: 0, categoriesAdded: 0, categoriesRenamed: 0, servicesFiled: 0, medicinesRetyped: 0, draftsAdded: 0 });
  });

  it("keeps a dentist's price and duration overrides when their service list is saved again", async () => {
    const dentist = await prisma.user.create({
      data: { clinicId, email: "dr@ismile.test", fullName: "Dr. Override", status: "active", userRoles: { create: { roleId: roleIds.get("DENTIST")! } } },
    });
    const [kept, dropped] = await prisma.service.findMany({ where: { clinicId, code: { in: ["RCT", "PROPH"] } }, orderBy: { code: "asc" }, select: { id: true } });
    const profile = { bookable: true, designation: "general" as const, qualifications: null, position: null, credentials: null, affiliations: null, primarySpecialty: null, practiceAreas: [] };
    await prisma.$transaction((tx) => providersRepository.saveProfile(clinicId, dentist.id, { ...profile, serviceIds: [kept.id, dropped.id] }, tx));
    await prisma.dentistService.update({ where: { userId_serviceId: { userId: dentist.id, serviceId: kept.id } }, data: { priceOverride: 1500, durationOverride: 45 } });

    await prisma.$transaction((tx) => providersRepository.saveProfile(clinicId, dentist.id, { ...profile, serviceIds: [kept.id] }, tx));

    const rows = await prisma.dentistService.findMany({ where: { userId: dentist.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ serviceId: kept.id, durationOverride: 45 });
    expect(rows[0].priceOverride?.toNumber()).toBe(1500);
    expect((await providersRepository.findProfile(dentist.id))?.designation).toBe("general");
  });
});
