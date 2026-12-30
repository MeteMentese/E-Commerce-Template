import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { getDb, type Tx } from "@/lib/database/client";

export type AuditEntry = {
  /** null for actions taken by the system, such as payment settlement. */
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  /** Ids, codes and amounts only. Never names, emails, addresses or tokens. */
  metadata?: Prisma.InputJsonObject;
};

export async function recordAudit(
  entry: AuditEntry,
  client: Tx | ReturnType<typeof getDb> = getDb(),
) {
  await client.auditLog.create({
    data: {
      actorId: entry.actorId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      metadata: entry.metadata ?? {},
    },
  });
}
