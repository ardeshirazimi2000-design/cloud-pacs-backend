import { query } from "./db.js";
import { randomUUID, createHash } from "node:crypto";

export async function audit(req, action, category, outcome = "success", objectId = null, metadata = {}) {
  const previous = await query("SELECT event_hash FROM audit_events ORDER BY id DESC LIMIT 1");
  const prevHash = previous.rows[0]?.event_hash || "0".repeat(64);
  const event = {
    id: randomUUID(),
    actor_id: req.user?.sub || null,
    actor_role: req.user?.role || "anonymous",
    category,
    action,
    outcome,
    object_id: objectId,
    correlation_id: req.id,
    occurred_at: new Date().toISOString(),
    previous_hash: prevHash,
    metadata: scrub(metadata)
  };
  const eventHash = createHash("sha256").update(JSON.stringify(event)).digest("hex");
  await query(
    `INSERT INTO audit_events(event_uuid, actor_id, actor_role, category, action, outcome, object_id,
      correlation_id, previous_hash, event_hash, metadata)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      event.id,
      event.actor_id,
      event.actor_role,
      event.category,
      event.action,
      event.outcome,
      event.object_id,
      event.correlation_id,
      event.previous_hash,
      eventHash,
      JSON.stringify(event.metadata)
    ]
  );
}

function scrub(value) {
  const s = JSON.stringify(value || {});
  if (/patient|patientName|patientId|birth|accession|dicom|token|password/i.test(s)) {
    return { redacted: true };
  }
  return value || {};
}
