import 'dotenv/config';
import argon2 from 'argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

const databaseUrl = process.env.DATABASE_URL;
const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const adminPassword = process.env.ADMIN_PASSWORD;

if (!databaseUrl || !adminEmail || !adminPassword || adminPassword.length < 8) {
  throw new Error('Set DATABASE_URL, ADMIN_EMAIL and an ADMIN_PASSWORD of at least 8 characters in backend/.env');
}

const adapter = new PrismaPg({ connectionString: databaseUrl });
const prisma = new PrismaClient({ adapter });

async function main() {
  const admin = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!admin) {
    throw new Error('Admin account was not found. This command only resets an existing ADMIN account.');
  }
  if (admin.role !== 'ADMIN') {
    throw new Error('The configured email belongs to a non-admin account. No role or password was changed.');
  }

  const passwordHash = await argon2.hash(adminPassword, { type: argon2.argon2id });
  await prisma.user.update({ where: { id: admin.id }, data: { passwordHash } });
  console.info(`Password updated for existing ADMIN account: ${adminEmail}`);
}

main()
  .catch(error => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
