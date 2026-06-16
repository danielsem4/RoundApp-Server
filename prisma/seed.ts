import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, Role } from "../src/generated/prisma/client";
import bcrypt from "bcrypt";
import pg from "pg";
import "dotenv/config";

const pool = new pg.Pool({
  connectionString: process.env["DATABASE_URL"],
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const SALT_ROUNDS = 10;

async function main() {
  const email = (process.env["SEED_ADMIN_EMAIL"] ?? "admin@roundapp.local").toLowerCase();
  const password = process.env["SEED_ADMIN_PASSWORD"] ?? "changeme";

  console.log(`Seeding bootstrap super-admin: ${email}`);

  const hashPassword = await bcrypt.hash(password, SALT_ROUNDS);

  await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      name: "Super Admin",
      role: Role.SUPER_ADMIN,
      hashPassword,
    },
  });

  if (process.env["NODE_ENV"] !== "production") {
    console.log(`  email:    ${email}`);
    console.log(`  password: ${password}`);
  }

  console.log("Seeding complete.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
