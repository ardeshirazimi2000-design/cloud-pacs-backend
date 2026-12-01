import "dotenv/config";
import bcrypt from "bcryptjs";
import { pool, query } from "./db.js";

const email = process.env.BOOTSTRAP_ADMIN_EMAIL;
const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
if (!email || !password || password.length < 16) {
  throw new Error("Set BOOTSTRAP_ADMIN_EMAIL and a BOOTSTRAP_ADMIN_PASSWORD of at least 16 characters");
}

const hash = await bcrypt.hash(password, 12);
await query(
  `INSERT INTO users(name, email, role, site_id, password_hash, mfa_enabled, status)
   VALUES($1, $2, 'tenant_admin', 'all', $3, false, 'active')
   ON CONFLICT(email) DO NOTHING`,
  [process.env.BOOTSTRAP_ADMIN_NAME || "Administrator", email, hash]
);

await query(
  `INSERT INTO sites(id, code, name, timezone, vlan, dicom_tls_enforced, replication_max_mbps, replication_window, status)
   VALUES
     ('site-thr-01', 'THR-01', 'مرکز تصویربرداری پارس (تهران)', 'Asia/Tehran', 'VLAN-10-MODALITY-SEC', true, 120, '00:00-23:59', 'active'),
     ('site-isf-01', 'ISF-01', 'کلینیک تخصصی سپهر (اصفهان)', 'Asia/Tehran', 'VLAN-20-RAD-ISFAHAN', true, 40, '00:00-23:59', 'active')
   ON CONFLICT(code) DO NOTHING`
);

console.log(`Bootstrap admin and initial sites ensured: ${email}`);
await pool.end();
