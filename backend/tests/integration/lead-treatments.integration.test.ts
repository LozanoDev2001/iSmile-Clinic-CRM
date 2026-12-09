/** The lead treatment picker against a real database: search and paging over a large price list, and saving the chosen list. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Role } from "@backend/config/permissions";
import { resetDatabase, connectTestDatabase } from "../helpers/db";

const enabled = connectTestDatabase();
const session = vi.hoisted(() => ({ current: null as null | { user: { id: string; role: string }; sessionId: string; sessionSecret: string } }));
vi.mock("@backend/lib/auth", () => ({ auth: async () => session.current }));
vi.mock("@backend/lib/email/mailer", () => ({ sendEmail: vi.fn() }));

const TREATMENTS = 10_000;
const CATEGORIES = ["orthodontics", "endodontics", "diagnostics"];
const LONG_NAME = "Full-mouth rehabilitation with porcelain-fused-to-metal crowns on every posterior tooth, staged over several visits";
// Generous ceiling for a shared dev machine; a page normally returns in a few milliseconds.
const PAGE_BUDGET_MS = 1500;

describe.skipIf(!enabled)("lead treatment picker against the database", async () => {
  const { prisma } = await import("@backend/lib/prisma");
  const authz = await import("@backend/lib/authorization");
  const { startSession } = await import("@backend/features/auth/auth.service");
  const leads = await import("@backend/features/leads/leads.service");
  const ids: Record<string, string> = {};

  const signIn = async () => {
    session.current = { user: { id: ids.frontDesk, role: "x" }, ...(await startSession(ids.frontDesk, false)) };
    return authz.requireAuth();
  };

  beforeAll(async () => {
    const roleIds: Map<Role, string> = await resetDatabase(prisma);
    ids.clinic = (await prisma.clinic.create({ data: { name: "Clinic", settings: {} } })).id;
    ids.frontDesk = (
      await prisma.user.create({ data: { email: "fd@ismile.test", fullName: "Joy", status: "active", passwordHash: "unused", clinicId: ids.clinic, userRoles: { create: { roleId: roleIds.get("FRONT_DESK")! } } } })
    ).id;
    // Every fourth treatment is uncategorized; names are zero-padded so their sort order is predictable.
    await prisma.service.createMany({
      data: Array.from({ length: TREATMENTS }, (_, i) => ({
        clinicId: ids.clinic,
        code: `T${i}`,
        name: i === 0 ? LONG_NAME : `Treatment ${String(i).padStart(5, "0")}${i % 10 === 0 ? " Crown" : ""}`,
        price: 1000,
        kind: "service",
        categoryKey: i % 4 === 3 ? null : CATEGORIES[i % 4],
      })),
    });
    await prisma.service.create({ data: { clinicId: ids.clinic, code: "OLD", name: "Archived crown", price: 1, kind: "service", active: false } });
    const contact = await prisma.contact.create({ data: { clinicId: ids.clinic, contactType: "lead", fullName: "Ana", phone: "+63 917 000 0000" } });
    ids.lead = (await prisma.lead.create({ data: { clinicId: ids.clinic, contactId: contact.id, stage: "new" } })).id;
  }, 120_000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("finds treatments by any part of the name, ignoring case, and never offers archived ones", async () => {
    const user = await signIn();
    const page = await leads.searchLeadTreatments(user, { q: "cROwN" });
    expect(page.items.length).toBe(50);
    expect(page.items.every((t) => t.name.toLowerCase().includes("crown"))).toBe(true);
    expect(page.items.some((t) => t.name === "Archived crown")).toBe(false);
    expect((await leads.searchLeadTreatments(user, { q: "porcelain-fused" })).items).toEqual([{ id: expect.any(String), name: LONG_NAME }]);
  });

  it("pages through a category without repeating or skipping treatments, within budget", async () => {
    const user = await signIn();
    const seen = new Set<string>();
    let page = 0;
    let hasMore = true;
    let slowest = 0;
    while (hasMore && page < 6) {
      const started = performance.now();
      const result = await leads.searchLeadTreatments(user, { category: "orthodontics", page });
      slowest = Math.max(slowest, performance.now() - started);
      result.items.forEach((t) => seen.add(t.id));
      hasMore = result.hasMore;
      page++;
    }
    expect(seen.size).toBe(300);
    expect(slowest).toBeLessThan(PAGE_BUDGET_MS);
    const filed = await prisma.service.count({ where: { id: { in: [...seen] }, categoryKey: { not: "orthodontics" } } });
    expect(filed).toBe(0);
  });

  it("lists uncategorized treatments, including ones filed under a category that no longer exists", async () => {
    const user = await signIn();
    const result = await leads.searchLeadTreatments(user, { category: "uncategorized" });
    const rows = await prisma.service.findMany({ where: { id: { in: result.items.map((t) => t.id) } }, select: { categoryKey: true } });
    expect(rows.every((r) => r.categoryKey === null || !["general_dentistry", "cosmetic_dentistry", "orthodontics", "pediatric_dentistry", "endodontics", "oral_surgery", "diagnostics"].includes(r.categoryKey))).toBe(true);
    expect(result.items.length).toBe(50);
  });

  it("saves the chosen list in order, mirrors the main one, and refuses a stale save", async () => {
    const user = await signIn();
    const [a, b, c] = (await leads.searchLeadTreatments(user, { q: "Crown" })).items;
    await leads.updateLead(user, ids.lead, { type: "set_services", serviceIds: [b.id, a.id], expectedServiceIds: [] });
    const saved = await prisma.lead.findUniqueOrThrow({ where: { id: ids.lead }, select: { interestedServiceId: true, services: { orderBy: { position: "asc" }, select: { serviceId: true } } } });
    expect(saved.services.map((s) => s.serviceId)).toEqual([b.id, a.id]);
    expect(saved.interestedServiceId).toBe(b.id);

    // A second editor still holding the empty list can't overwrite the first editor's save.
    await expect(leads.updateLead(user, ids.lead, { type: "set_services", serviceIds: [c.id], expectedServiceIds: [] })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(prisma.leadService.count({ where: { leadId: ids.lead } })).resolves.toBe(2);

    // Removing a treatment from the lead never touches the price list itself.
    await leads.updateLead(user, ids.lead, { type: "set_services", serviceIds: [a.id], expectedServiceIds: [b.id, a.id] });
    await expect(prisma.service.count({ where: { id: b.id, active: true } })).resolves.toBe(1);
    await expect(prisma.lead.findUniqueOrThrow({ where: { id: ids.lead }, select: { interestedServiceId: true } })).resolves.toEqual({ interestedServiceId: a.id });
  });
});
