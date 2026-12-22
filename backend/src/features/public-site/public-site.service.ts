import "server-only";
import { offeredFrom, treatmentCategoriesFrom } from "@backend/features/catalog/offered-services";
import { DESIGNATION_LABELS, toDesignation } from "@backend/features/providers/providers.types";
import { positionsFrom, specialtiesFrom } from "@backend/features/providers/specialties";
import { settingsRepository } from "@backend/features/settings/settings.repository";
import { clinicProfileFrom } from "@backend/features/settings/settings.types";
import { Errors } from "@backend/lib/errors/app-error";
import { publicSiteRepository } from "./public-site.repository";
import type { PublicCategory, PublicDentist, PublicService, PublicSiteData } from "./public-site.types";

// Services not filed under a switched-on category are grouped here.
const OTHER_CATEGORY: PublicCategory = { key: "", slug: "other-services", label: "Other Services" };

const lines = (text: string | null | undefined) => (text ?? "").split("\n").map((l) => l.trim()).filter(Boolean);

const slugify = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** URL slugs from names; a repeated name gets the record's own suffix so every slug stays unique and stable. */
function uniqueSlugs<T>(items: T[], name: (item: T) => string, suffix: (item: T) => string): string[] {
  const counts = new Map<string, number>();
  const bases = items.map((item) => slugify(name(item)) || slugify(suffix(item)));
  bases.forEach((base) => counts.set(base, (counts.get(base) ?? 0) + 1));
  return items.map((item, i) => ((counts.get(bases[i]) ?? 0) > 1 ? `${bases[i]}-${slugify(suffix(item))}` : bases[i]));
}

/** Everything the public clinic website shows, for one clinic: profile, offered treatments and dentists. */
export async function getPublicSiteData(clinicId: string): Promise<PublicSiteData> {
  const [clinicRow, serviceRows, dentistRows] = await Promise.all([
    settingsRepository.findClinicSettings(clinicId),
    publicSiteRepository.services(clinicId),
    publicSiteRepository.dentists(clinicId),
  ]);
  if (!clinicRow) throw Errors.notFound("clinic");

  const { name, tagline, phone, email, address, hours } = clinicProfileFrom(clinicRow.name, clinicRow.settings);
  const allCategories = treatmentCategoriesFrom(clinicRow.settings);
  const activeCategories = allCategories.filter((c) => c.active);
  const categoryByKey = new Map(activeCategories.map((c) => [c.key, { key: c.key, slug: slugify(c.label) || slugify(c.key), label: c.label }]));
  const categoryOf = (key: string | null) => (key && categoryByKey.get(key)) || OTHER_CATEGORY;

  const offered = offeredFrom(serviceRows, allCategories);
  const serviceSlugs = uniqueSlugs(offered, (s) => s.name, (s) => s.code);
  const slugByServiceId = new Map(offered.map((s, i) => [s.id, serviceSlugs[i]]));

  const specialtyLabel = new Map(specialtiesFrom(clinicRow.settings).map((s) => [s.key, s.label]));
  // Dentists follow the clinic position list order (Head Dentist first); those without a position come last.
  const positions = positionsFrom(clinicRow.settings);
  const rank = (key: string | null | undefined) => {
    const index = positions.findIndex((p) => p.key === key);
    return index < 0 ? positions.length : index;
  };
  dentistRows.sort((a, b) => rank(a.dentistProfile?.position) - rank(b.dentistProfile?.position));
  const dentistSlugs = uniqueSlugs(dentistRows, (d) => d.fullName, (d) => d.id.slice(0, 8));
  const dentists: PublicDentist[] = dentistRows.map((row, i) => {
    const profile = row.dentistProfile;
    const designation = toDesignation(profile?.designation ?? null);
    const performed = (profile?.services ?? []).flatMap(({ service }) => {
      const slug = slugByServiceId.get(service.id);
      return slug ? [{ ...service, slug }] : [];
    });
    const areaKeys = new Set(performed.map((s) => categoryOf(s.categoryKey).key));
    return {
      id: row.id,
      slug: dentistSlugs[i],
      name: row.fullName,
      credentials: profile?.credentials?.trim() || null,
      position: positions.find((p) => p.key === profile?.position)?.label ?? null,
      designation: designation ? DESIGNATION_LABELS[designation] : null,
      specialty: designation === "specialist" && profile?.primarySpecialty ? (specialtyLabel.get(profile.primarySpecialty) ?? null) : null,
      education: lines(profile?.qualifications),
      affiliations: lines(profile?.affiliations),
      photo: row.photo,
      treatmentAreas: [...activeCategories.filter((c) => areaKeys.has(c.key)).map((c) => c.label), ...(areaKeys.has("") ? [OTHER_CATEGORY.label] : [])],
      serviceSlugs: performed.map((s) => s.slug),
    };
  });

  const services: PublicService[] = offered.map((row, i) => {
    const category = categoryOf(row.categoryKey);
    return {
      id: row.id,
      slug: serviceSlugs[i],
      name: row.name,
      description: row.description?.trim() || null,
      durationMinutes: row.durationMinutes,
      categoryKey: category.key,
      categorySlug: category.slug,
      categoryLabel: category.label,
      dentistSlugs: dentists.filter((d) => d.serviceSlugs.includes(serviceSlugs[i])).map((d) => d.slug),
    };
  });

  const usedCategories = new Set(services.map((s) => s.categorySlug));
  const categories = [...categoryByKey.values(), OTHER_CATEGORY].filter((c) => usedCategories.has(c.slug));

  return { clinic: { name, tagline, phone, email, address, hours }, categories, services, dentists };
}
