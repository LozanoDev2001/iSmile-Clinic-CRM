// Brings every clinic's categories and price list up to the current defaults; safe to run more than once.
import { config } from "dotenv";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../src/generated/prisma/client";
import { syncCatalogDefaults } from "./catalog-defaults";

config({ path: "../.env" });

const url = new URL(process.env.DATABASE_URL ?? "");
const prisma = new PrismaClient({
  adapter: new PrismaMariaDb({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.slice(1),
    connectionLimit: 2,
  }),
});

async function main() {
  for (const clinic of await prisma.clinic.findMany({ select: { id: true, name: true } })) {
    console.log(clinic.name, await syncCatalogDefaults(prisma, clinic.id));
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
