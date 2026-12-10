import { db } from "../db.ts";

export function createNotification(params: {
  businessId: number;
  targetRole: "admin" | "customer";
  userId?: number | null;
  title: string;
  message: string;
  type?: "info" | "warning" | "success" | "alert";
}): number {
  const res = db
    .prepare(
      `INSERT INTO notifications (business_id, target_role, user_id, title, message, type)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      params.businessId,
      params.targetRole,
      params.userId ?? null,
      params.title,
      params.message,
      params.type ?? "info"
    );
  return Number(res.lastInsertRowid);
}

export function logActivity(params: {
  businessId: number;
  actorId?: number | null;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: number | null;
  details: string;
}): void {
  db.prepare(
    `INSERT INTO activity_logs (business_id, actor_id, actor_role, action, entity_type, entity_id, details)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.businessId,
    params.actorId ?? null,
    params.actorRole,
    params.action,
    params.entityType,
    params.entityId ?? null,
    params.details
  );
}
