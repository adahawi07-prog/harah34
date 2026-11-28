import { PrismaClient } from "@prisma/client";

// عميل Prisma واحد طوال عمر التطبيق (يمنع فتح اتصالات كثيرة أثناء التطوير)
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
