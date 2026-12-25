import AuditLog from "../../models/AuditLog.model.js";

export async function writeAudit({
  action,
  entityType,
  entityId = "",
  actor = "dev-user",
  metadata = {},
}) {
  return AuditLog.create({
    action,
    entityType,
    entityId,
    actor,
    metadata,
  });
}
