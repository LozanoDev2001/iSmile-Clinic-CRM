// Adds or updates iSmile's real dentists (from the clinic website's Our Doctors page) with their profile and photo.
// Run from backend/: npx tsx ../scripts/db/seed-ismile-doctors.ts   (uses DATABASE_URL from the root .env)
import { config } from "dotenv";
import sharp from "sharp";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../../backend/src/generated/prisma/client";

config({ path: "../.env" });

const url = new URL(process.env.DATABASE_URL ?? "");
const database = url.pathname.slice(1);
if (process.env.NODE_ENV === "production" || !database) throw new Error("Refusing to run: point DATABASE_URL at a development database.");

const prisma = new PrismaClient({
  adapter: new PrismaMariaDb({ host: url.hostname, port: Number(url.port || 3306), user: decodeURIComponent(url.username), password: decodeURIComponent(url.password), database, connectionLimit: 2 }),
});

const CLINIC_ID = "00000000-0000-4000-8000-000000000001";
const PHOTO_BASE = "https://darkseagreen-marten-538889.hostingersite.com/wp-content/uploads";
const PHOTO_SIZE = 600;
const PHOTO_QUALITY = 82;

interface Doctor {
  name: string;
  email: string;
  credentials: string;
  position: "head_dentist" | "consultant" | null;
  designation: "general" | "specialist";
  primarySpecialty: string | null;
  photo: string;
  education: string[];
  affiliations: string[];
}

// Placeholder @ismile.test emails: none of these doctors signs in until a real address is set and an invite sent.
const DOCTORS: Doctor[] = [
  {
    name: "Dr. Paul Plaridel A. Abaya Jr.",
    email: "abaya@ismile.test",
    credentials: "DMD, FPPDSI, DPBPD, FICD",
    position: "head_dentist",
    designation: "specialist",
    primarySpecialty: "pediatric_dentistry",
    photo: "2026/01/teaser-photo-abaya-02.jpg",
    education: [
      "Post-Doctoral Residency in Pediatric Dentistry, New York University College of Dentistry, New York, USA, 2001–2003",
      "Doctor of Dental Medicine, Tufts University School of Dental Medicine, Boston, USA, 1994–1998",
      "Bachelor of Arts in Biology, Minor in Chemistry, University of San Diego, USA, 1990–1994",
    ],
    affiliations: [
      "Fellow, Philippine Pediatric Dentistry Society Inc. (PPDSI), 2003–present",
      "President, Philippine Pediatric Dentistry Society Inc. (PPDSI), 2019–2022",
      "Diplomate, Philippine Board of Pediatric Dentistry (PBPD), 2013–present",
      "Member, American Academy of Pediatric Dentistry (AAPD), 2001–present",
      "Member, International Association of Pediatric Dentistry (IAPD), 2013–present",
      "Member, International College of Dentists (ICD), 2019–present",
    ],
  },
  {
    name: "Dr. Anna Christina Pastor Capicoy",
    email: "capicoy@ismile.test",
    credentials: "DMD",
    position: "consultant",
    designation: "specialist",
    primarySpecialty: "orthodontics",
    photo: "2026/01/teaser-photo-capicoy.jpg",
    education: [
      "Doctor of Dental Medicine, Centro Escolar University",
      "Post-Graduate Studies, Oral Surgery Externship, UP-PGH",
      "Preceptorship: One Plant (Dental Implant), Light Orthodontics (Basic and Advanced), Craniodontic TMJ and Sleep Apnea",
      "Advanced Implant Training, DIO Implant Philippines",
      "Craniodontic TMJ Specialist and Invisalign Accredited Dentist",
    ],
    affiliations: [
      "Philippine Dental Association (PDA)",
      "Makati Dental Society",
      "Operation Smile",
      "International Association of Orthodontics (IAO)",
      "Association of Orthodontists",
      "Craniodontic TMJ Group",
      "Philippine Academy of Implant Dentistry (PAID)",
      "Philippine College of Oral Implantology (PCOI)",
    ],
  },
  {
    name: "Dr. Juan Vicente R. Jaurigue",
    email: "jaurigue@ismile.test",
    credentials: "DMD, Fellow PBP",
    position: "consultant",
    designation: "specialist",
    primarySpecialty: "periodontics",
    photo: "2026/01/teaser-photo-jaurigue-02_0.jpg",
    education: [
      "Philippine Society of Periodontology Workshop, 1993",
      "Preceptorship in Oral Surgery with Dr. Jose V. Francisco, Makati Medical Center, 1990",
      "On-the-job training, Philippine Airlines Dental Infirmary, 1989",
      "Doctor of Dental Medicine, University of the East, Manila, 1989",
    ],
    affiliations: ["President, Philippine Society of Periodontology, 2019–2022", "Fellow, Philippine Society of Periodontology"],
  },
  {
    name: "Dr. Mary Grace S. Flores",
    email: "flores@ismile.test",
    credentials: "DMD",
    position: null,
    designation: "general",
    primarySpecialty: null,
    photo: "2026/04/WhatsApp-Image-2026-04-28-at-11.21.35-AM.jpeg",
    education: [
      "Comprehensive Restorative and Esthetic Dentistry, University of the Philippines College of Dentistry, 2025",
      "Doctor of Dental Medicine, University of the Philippines College of Dentistry, 2023",
    ],
    affiliations: [
      "Senior Lecturer I (Operative Section), University of the Philippines College of Dentistry",
      "Lecturer, UPCD Review Center",
      "Member, Philippine Dental Association",
    ],
  },
  {
    name: "Dr. Ma. Bianca B. Barrameda",
    email: "barrameda@ismile.test",
    credentials: "DMD",
    position: null,
    designation: "general",
    primarySpecialty: null,
    photo: "2026/09/AIEnhancer_AI_Image_WhatsApp_Image_2026-09-02_at_10_processed.jpg",
    education: [
      "Doctor of Dental Medicine, University of the Philippines College of Dentistry, 2024",
      "Best in Endodontics, University of the Philippines College of Dentistry, 2024",
      "Comprehensive Restorative and Esthetic Dentistry, University of the Philippines College of Dentistry, 2025",
      "Published work: Infection Control Practices of Dentists in an Urbanized City During the Pandemic, Acta Medica, 2026",
    ],
    affiliations: [
      "Senior Lecturer, Operative Dentistry Section, University of the Philippines College of Dentistry",
      "Lecturer, UPCD Review Center",
      "Member, Philippine Dental Association",
    ],
  },
  {
    name: "Dr. Bernadette Cecille F. Borromeo",
    email: "borromeo@ismile.test",
    credentials: "DMD",
    position: "consultant",
    designation: "specialist",
    primarySpecialty: "pediatric_dentistry",
    photo: "2026/01/teaser-Bernadette-Cecil-Borromeo.jpg",
    education: [
      "Certificate, Post-Graduate Externship Training Program in Pediatric Dentistry, Pediatric Dentistry Center Philippines, 2000",
      "Doctor of Dental Medicine, Centro Escolar University, 1998",
    ],
    affiliations: [
      "Past Director, Philippine Pediatric Dental Society, Inc.",
      "Active Member, Philippine Pediatric Dental Society, Inc.",
      "Member, International Association of Pediatric Dentistry",
      "Member, Philippine Dental Association",
    ],
  },
  {
    name: "Dr. Ma. Salome L. Zapanta",
    email: "zapanta@ismile.test",
    credentials: "DMD",
    position: "consultant",
    designation: "specialist",
    primarySpecialty: "pediatric_dentistry",
    photo: "2026/01/teaser-Maria-Salome-Zapanta.jpg",
    education: [
      "Certificate, Post-Graduate Externship Training Program in Pediatric Dentistry, Pediatric Dentistry Center Philippines, 2000",
      "Preceptorship in Orthodontics, Center for Advance Dental Studies, 1998",
      "Doctor of Dental Medicine, Centro Escolar University, 1997",
    ],
    affiliations: [
      "Past Secretary and Auditor, Philippine Pediatric Dental Society, Inc.",
      "Active Member, Philippine Pediatric Dental Society, Inc.",
      "Member, International Association of Pediatric Dentistry",
      "Member, Philippine Dental Association",
    ],
  },
  {
    name: "Dr. Gerald Hernandez",
    email: "hernandez@ismile.test",
    credentials: "DMD",
    position: "consultant",
    designation: "specialist",
    primarySpecialty: "oral_surgery",
    photo: "2026/02/dental_surgery_philippines.png",
    education: [
      "Doctor of Dental Medicine, University of the East, 2013",
      "Oral Surgery Training Program, Metropolitan Medical Center",
      "Externship Program in Hospital Dentistry, Philippine General Hospital",
      "Modular A & B Seminar Workshop on Fundamental and Contemporary Endodontics, Endodontic Society of the Philippines",
      "KUDC Implant Training Program",
      "Department of Oral and Maxillofacial Surgery, Buddhist Tzu Chi Taipei Medical Hospital",
      "Osstem Master Intensive Course",
      "Full Arch Club",
    ],
    affiliations: [],
  },
];

/** A square JPEG data URL, small enough for the profile photo limit; transparent backgrounds become white. */
async function photoDataUrl(path: string): Promise<string> {
  const response = await fetch(`${PHOTO_BASE}/${path}`);
  if (!response.ok) throw new Error(`Photo ${path}: HTTP ${response.status}`);
  const jpeg = await sharp(Buffer.from(await response.arrayBuffer()))
    .resize(PHOTO_SIZE, PHOTO_SIZE, { fit: "cover", position: "top" })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: PHOTO_QUALITY, mozjpeg: true })
    .toBuffer();
  return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
}

async function main() {
  const dentistRole = await prisma.role.findFirstOrThrow({ where: { code: "DENTIST" }, select: { id: true } });
  for (const d of DOCTORS) {
    const photo = await photoDataUrl(d.photo);
    const profile = {
      designation: d.designation,
      primarySpecialty: d.primarySpecialty,
      position: d.position,
      credentials: d.credentials,
      qualifications: d.education.join("\n"),
      affiliations: d.affiliations.join("\n") || null,
    };
    await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({ where: { clinicId_email: { clinicId: CLINIC_ID, email: d.email } }, select: { id: true } });
      const user = existing
        ? await tx.user.update({ where: { id: existing.id }, data: { fullName: d.name, photo }, select: { id: true } })
        : await tx.user.create({ data: { clinicId: CLINIC_ID, fullName: d.name, email: d.email, status: "active", photo, userRoles: { create: { roleId: dentistRole.id } } }, select: { id: true } });
      await tx.dentistProfile.upsert({
        where: { userId: user.id },
        create: { userId: user.id, clinicId: CLINIC_ID, bookable: true, practiceAreas: [], ...profile },
        update: profile,
      });
    });
    console.log(`✓ ${d.name}`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
