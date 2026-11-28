import type { Prisma, PrismaClient } from "@prisma/client";

type Tx = PrismaClient | Prisma.TransactionClient;

/** يسجّل تعديلًا حساسًا. لا تمرر أرقام جوالات في data. */
export function audit(tx: Tx, actorId: string, action: string, entity: string, entityId: string, data?: Prisma.InputJsonValue) {
  return tx.auditLog.create({ data: { actorId, action, entity, entityId, data } });
}
