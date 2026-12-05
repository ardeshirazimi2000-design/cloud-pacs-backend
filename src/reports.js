import { createHash } from "node:crypto";
import { query } from "./db.js";

/** Append a report version to the study's hash chain and move the study to REPORT_DRAFT. */
export async function saveReportVersion(studyId, { source, authorName, content }) {
  const prev = await query("SELECT version_no,chain_hash FROM reports WHERE study_id=$1 ORDER BY version_no DESC LIMIT 1", [
    studyId
  ]);
  const version = (prev.rows[0]?.version_no || 0) + 1;
  const prevHash = prev.rows[0]?.chain_hash || "0".repeat(64);
  const contentHash = createHash("sha256").update(JSON.stringify(content)).digest("hex");
  const chainHash = createHash("sha256").update(prevHash + contentHash + version).digest("hex");
  const { rows } = await query(
    "INSERT INTO reports(study_id,version_no,source,author_name,content,content_hash,prev_chain_hash,chain_hash,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'draft') RETURNING *",
    [studyId, version, source, authorName, JSON.stringify(content), contentHash, prevHash, chainHash]
  );
  await query("UPDATE studies SET status='REPORT_DRAFT',updated_at=now() WHERE id=$1", [studyId]);
  return rows[0];
}
