require("dotenv").config();
process.env.NODE_ENV = "test";
const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");
const { Pool } = require("pg");
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

beforeAll(async () => {
  console.log("SETUP LOADED");
});

afterEach(async () => {
  console.log("AFTEREACH RUNNING");
  try {
    await prisma.session.deleteMany();
    await prisma.passwordResetToken.deleteMany();
    await prisma.emailVerificationToken.deleteMany();
    await prisma.user.deleteMany();
    const { clearDevOutbox } = require("../services/email.service");
    clearDevOutbox();
    console.log("AFTEREACH DONE");
  } catch (e) {
    console.log("AFTEREACH ERR", e.message);
  }
});

afterAll(async () => {
  await prisma.$disconnect();
  await pool.end();
});

global.prisma = prisma;
