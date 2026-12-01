import bcrypt from "bcryptjs";
import { query } from "./db.js";

export const ROLES = [
  "tenant_admin",
  "radiologist",
  "referring_physician",
  "technician",
  "worklist_manager",
  "support_operator",
  "security_auditor"
];

export async function authenticate(email, password) {
  const { rows } = await query(
    `SELECT id, email, name, role, site_id, password_hash, status, mfa_enabled
     FROM users WHERE lower(email) = lower($1) LIMIT 1`,
    [email]
  );
  const user = rows[0];
  if (!user || user.status !== "active" || !(await bcrypt.compare(password, user.password_hash))) {
    return null;
  }
  return user;
}

export function requireAuth(req, reply, done) {
  try {
    req.user = req.server.jwt.verify(req.headers.authorization?.replace(/^Bearer\s+/i, "") || "");
    done();
  } catch {
    reply.code(401).send({ error: "UNAUTHENTICATED", message: "ورود معتبر لازم است" });
  }
}

export function allowRoles(...roles) {
  return async (req, reply) => {
    if (!req.user) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    if (!roles.includes(req.user.role)) return reply.code(403).send({ error: "FORBIDDEN" });
  };
}
