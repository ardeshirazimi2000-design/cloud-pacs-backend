import bcrypt from "bcryptjs";
import { z } from "zod";
import { query } from "./db.js";
import { authenticate, ROLES } from "./auth.js";
import { audit } from "./audit.js";
import { principalFromUserClaims, scopeClause, IMAGING_PERMISSIONS } from "./imaging.js";

const id = z.string().min(1).max(128);
const siteSchema = z.object({
  code: z.string().min(2),
  name: z.string().min(2),
  timezone: z.string().default("Asia/Tehran"),
  vlan: z.string().optional(),
  dicomTlsEnforced: z.boolean().default(true),
  replicationMaxMbps: z.number().int().positive().default(50),
  replicationWindow: z.string().default("00:00-23:59"),
  status: z.enum(["active", "inactive"]).default("active")
});

const deviceSchema = z.object({
  siteId: id,
  edgeId: id.optional(),
  label: z.string().min(2),
  aeTitle: z.string().min(1).max(16),
  host: z.string().min(1),
  port: z.number().int().min(1).max(65535),
  useTls: z.boolean().default(true),
  allowedSopClasses: z.array(z.string()).default([]),
  allowedTransferSyntaxes: z.array(z.string()).default([]),
  active: z.boolean().default(true)
});

const studySchema = z.object({
  studyInstanceUid: z.string(),
  siteId: id,
  patientName: z.string().optional(),
  patientId: z.string().optional(),
  patientSex: z.string().optional(),
  patientAge: z.string().optional(),
  accessionNumber: z.string().optional(),
  studyDate: z.string().optional(),
  modality: z.string(),
  studyDescription: z.string().optional(),
  referringPhysicianName: z.string().optional(),
  referringId: z.string().optional(),
  assignedTo: id.nullable().optional(),
  assignedToName: z.string().nullable().optional(),
  status: z.string().default("METADATA_SYNCED"),
  priority: z.enum(["normal", "urgent", "stat"]).default("normal"),
  seriesCount: z.number().int().default(0),
  instanceCount: z.number().int().default(0),
  series: z.array(z.any()).default([])
});

const userSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  role: z.enum(ROLES),
  siteId: z.string().default("all"),
  password: z.string().min(12),
  licenseId: z.string().nullable().optional(),
  referringId: z.string().nullable().optional(),
  mfaEnabled: z.boolean().default(false),
  status: z.enum(["active", "disabled"]).default("active")
});

const reportTemplateSchema = z.object({
  centerName: z.string().min(1).max(200),
  centerSubtitle: z.string().max(300).optional().default(""),
  licenseNumber: z.string().max(120).optional().default(""),
  address: z.string().max(500).optional().default(""),
  phone: z.string().max(200).optional().default(""),
  logoUrl: z.string().max(2_000_000).optional().default(""),
  logoPosition: z.enum(["right", "center", "left"]).default("right"),
  paperSize: z.enum(["A4", "A5"]).default("A4"),
  preprintedHeaderMode: z.boolean().default(false),
  reportDirection: z.enum(["ltr", "rtl"]).default("ltr"),
  fontFamily: z.enum(["sans", "serif", "mono"]).default("sans"),
  showQrCode: z.boolean().default(true),
  showSignatureStamp: z.boolean().default(true),
  fields: z.record(z.string(), z.boolean()).default({}),
  footerNote: z.string().max(1000).optional().default(""),
  sampleData: z.record(z.string(), z.any()).optional()
});

const mapStudy = (r) => ({
  id: r.id,
  studyInstanceUid: r.study_uid,
  siteId: r.site_id,
  patientName: r.patient_name,
  patientId: r.patient_id,
  patientSex: r.patient_sex,
  patientAge: r.patient_age,
  accessionNumber: r.accession_number,
  studyDate: r.study_date,
  modality: r.modality,
  studyDescription: r.study_description,
  referringPhysicianName: r.referring_physician_name,
  referringId: r.referring_id,
  assignedTo: r.assigned_to,
  assignedToName: r.assigned_to_name,
  status: r.status,
  priority: r.priority,
  seriesCount: r.series_count,
  instanceCount: r.instance_count,
  series: r.series || []
});

const mapSite = (r) => ({
  id: r.id,
  code: r.code,
  name: r.name,
  timezone: r.timezone,
  vlan: r.vlan,
  dicomTlsEnforced: r.dicom_tls_enforced,
  replicationMaxMbps: r.replication_max_mbps,
  replicationWindow: r.replication_window,
  status: r.status
});

const mapDevice = (r) => ({
  id: r.id,
  siteId: r.site_id,
  edgeId: r.edge_id,
  label: r.label,
  aeTitle: r.ae_title,
  host: r.host,
  port: r.port,
  useTls: r.use_tls,
  allowedSopClasses: r.allowed_sop_classes,
  allowedTransferSyntaxes: r.allowed_transfer_syntaxes,
  active: r.active
});

const mapReportRow = (r) => ({
  id: r.id,
  studyId: r.study_id,
  versionNo: r.version_no,
  source: r.source,
  authorName: r.author_name,
  createdAt: r.created_at,
  content: r.content,
  contentHash: r.content_hash,
  prevChainHash: r.prev_chain_hash,
  chainHash: r.chain_hash,
  status: r.status,
  signature: r.signature
});

export async function registerRoutes(app) {
  app.get("/health", async () => ({
    status: "ok",
    service: "cloud-pacs-api",
    time: new Date().toISOString()
  }));

  app.post("/api/auth/login", async (req, reply) => {
    const body = z.object({ email: z.string().email(), password: z.string().min(1) }).safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "VALIDATION_ERROR" });
    const user = await authenticate(body.data.email, body.data.password);
    if (!user) {
      await audit(req, "LOGIN_FAILED", "auth", "denied");
      return reply.code(401).send({ error: "INVALID_CREDENTIALS" });
    }
    const token = app.jwt.sign(
      { sub: user.id, email: user.email, name: user.name, role: user.role, siteId: user.site_id },
      { expiresIn: "15m" }
    );
    await audit({ ...req, user: { sub: user.id, role: user.role } }, "LOGIN_SUCCESS", "auth");
    return {
      accessToken: token,
      tokenType: "Bearer",
      expiresIn: 900,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        siteId: user.site_id,
        mfaEnabled: user.mfa_enabled
      }
    };
  });

  app.get("/api/auth/me", { preHandler: app.auth }, async (req) => ({ user: req.user }));
  app.post("/api/auth/logout", { preHandler: app.auth }, async (req) => {
    await audit(req, "LOGOUT", "auth");
    return { ok: true };
  });

  const auth = { preHandler: app.auth };

  app.get("/api/dashboard", { ...auth }, async () => {
    const [studies, sites, edges, devices, auditRows] = await Promise.all([
      query("SELECT count(*)::int n FROM studies"),
      query("SELECT count(*)::int n FROM sites WHERE status='active'"),
      query("SELECT count(*)::int n FROM edges WHERE status='ACTIVE'"),
      query("SELECT count(*)::int n FROM devices WHERE active=true"),
      query("SELECT count(*)::int n FROM audit_events")
    ]);
    return {
      studies: studies.rows[0].n,
      sites: sites.rows[0].n,
      activeEdges: edges.rows[0].n,
      activeDevices: devices.rows[0].n,
      auditEvents: auditRows.rows[0].n
    };
  });

  app.get("/api/studies", auth, async (req, reply) => {
    // Same access scope as the DICOMweb proxy: the worklist lists only studies the user may open.
    const p = await principalFromUserClaims(req.user);
    if (!p) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    const scope = scopeClause(p, 2);
    const { rows } = await query(
      `SELECT * FROM studies WHERE ($1::text IS NULL OR status=$1) AND ${scope.sql}
       ORDER BY study_date DESC LIMIT 500`,
      [req.query.status || null, ...scope.params]
    );
    return rows.map(mapStudy);
  });

  app.post("/api/studies", auth, async (req, reply) => {
    const p = studySchema.safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: "VALIDATION_ERROR", details: p.error.flatten() });
    const d = p.data;
    const { rows } = await query(
      `INSERT INTO studies(study_uid,site_id,patient_name,patient_id,patient_sex,patient_age,accession_number,study_date,modality,study_description,referring_physician_name,referring_id,assigned_to,assigned_to_name,status,priority,series_count,instance_count,series)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING *`,
      [
        d.studyInstanceUid,
        d.siteId,
        d.patientName || null,
        d.patientId || null,
        d.patientSex || null,
        d.patientAge || null,
        d.accessionNumber || null,
        d.studyDate || null,
        d.modality,
        d.studyDescription || null,
        d.referringPhysicianName || null,
        d.referringId || null,
        d.assignedTo || null,
        d.assignedToName || null,
        d.status,
        d.priority,
        d.seriesCount,
        d.instanceCount,
        JSON.stringify(d.series)
      ]
    );
    await audit(req, "STUDY_CREATED", "workflow", "success", rows[0].id);
    return reply.code(201).send(mapStudy(rows[0]));
  });

  app.patch("/api/studies/:id/assignment", auth, async (req, reply) => {
    if (req.user.role !== "worklist_manager" && req.user.role !== "tenant_admin") {
      return reply.code(403).send({ error: "FORBIDDEN" });
    }
    const p = z.object({ assignedTo: id, assignedToName: z.string() }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: "VALIDATION_ERROR" });
    const { rows } = await query(
      "UPDATE studies SET assigned_to=$1,assigned_to_name=$2,status=CASE WHEN status='METADATA_SYNCED' THEN 'QUEUED_FOR_READING' ELSE status END,updated_at=now() WHERE id=$3 RETURNING *",
      [p.data.assignedTo, p.data.assignedToName, req.params.id]
    );
    if (!rows[0]) return reply.code(404).send({ error: "NOT_FOUND" });
    await audit(req, "STUDY_ASSIGNED", "workflow", "success", req.params.id);
    return mapStudy(rows[0]);
  });

  app.patch("/api/studies/:id/status", auth, async (req, reply) => {
    const p = z
      .object({
        status: z.enum([
          "METADATA_SYNCED",
          "QUEUED_FOR_READING",
          "READING_IN_PROGRESS",
          "REPORT_DRAFT",
          "REPORT_REVIEWED",
          "REPORT_FINAL",
          "ARCHIVED"
        ])
      })
      .safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: "VALIDATION_ERROR" });
    const { rows } = await query("UPDATE studies SET status=$1,updated_at=now() WHERE id=$2 RETURNING *", [
      p.data.status,
      req.params.id
    ]);
    if (!rows[0]) return reply.code(404).send({ error: "NOT_FOUND" });
    await audit(req, "STUDY_STATUS_CHANGED", "workflow", "success", req.params.id);
    return mapStudy(rows[0]);
  });

  app.get("/api/sites", auth, async () => {
    const { rows } = await query("SELECT * FROM sites ORDER BY name");
    return rows.map(mapSite);
  });

  app.post("/api/sites", { preHandler: [app.auth, app.role("tenant_admin")] }, async (req, reply) => {
    const p = siteSchema.safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: "VALIDATION_ERROR" });
    const d = p.data;
    const { rows } = await query(
      "INSERT INTO sites(code,name,timezone,vlan,dicom_tls_enforced,replication_max_mbps,replication_window,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *",
      [d.code, d.name, d.timezone, d.vlan || null, d.dicomTlsEnforced, d.replicationMaxMbps, d.replicationWindow, d.status]
    );
    await audit(req, "SITE_CREATED", "admin", "success", rows[0].id);
    return reply.code(201).send(mapSite(rows[0]));
  });

  // Per-center report template endpoints (aligned with CenterReportTemplateBuilder)
  app.get("/api/sites/:siteId/report-template", auth, async (req) => {
    const { rows } = await query("SELECT site_id, template, updated_at FROM report_templates WHERE site_id=$1", [
      req.params.siteId
    ]);
    if (!rows[0]) return { siteId: req.params.siteId, template: null };
    return { siteId: rows[0].site_id, template: rows[0].template, updatedAt: rows[0].updated_at };
  });

  app.put(
    "/api/sites/:siteId/report-template",
    { preHandler: [app.auth, app.role("tenant_admin")] },
    async (req, reply) => {
      const p = reportTemplateSchema.safeParse(req.body);
      if (!p.success) return reply.code(400).send({ error: "VALIDATION_ERROR", details: p.error.flatten() });
      const { rows } = await query(
        `INSERT INTO report_templates(site_id, template, updated_by, updated_at)
         VALUES($1, $2::jsonb, $3, now())
         ON CONFLICT(site_id) DO UPDATE SET template=EXCLUDED.template, updated_by=EXCLUDED.updated_by, updated_at=now()
         RETURNING site_id, template, updated_at`,
        [req.params.siteId, JSON.stringify(p.data), req.user.sub]
      );
      await audit(req, "REPORT_TEMPLATE_UPDATED", "admin", "success", req.params.siteId);
      return { siteId: rows[0].site_id, template: rows[0].template, updatedAt: rows[0].updated_at };
    }
  );

  app.get("/api/devices", auth, async () => {
    const { rows } = await query("SELECT * FROM devices ORDER BY label");
    return rows.map(mapDevice);
  });

  app.post("/api/devices", { preHandler: [app.auth, app.role("tenant_admin")] }, async (req, reply) => {
    const p = deviceSchema.safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: "VALIDATION_ERROR" });
    const d = p.data;
    const { rows } = await query(
      "INSERT INTO devices(site_id,edge_id,label,ae_title,host,port,use_tls,allowed_sop_classes,allowed_transfer_syntaxes,active) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *",
      [
        d.siteId,
        d.edgeId || null,
        d.label,
        d.aeTitle,
        d.host,
        d.port,
        d.useTls,
        JSON.stringify(d.allowedSopClasses),
        JSON.stringify(d.allowedTransferSyntaxes),
        d.active
      ]
    );
    await audit(req, "DEVICE_CREATED", "edge", "success", rows[0].id);
    return reply.code(201).send(mapDevice(rows[0]));
  });

  app.delete("/api/devices/:id", { preHandler: [app.auth, app.role("tenant_admin")] }, async (req, reply) => {
    const r = await query("DELETE FROM devices WHERE id=$1", [req.params.id]);
    if (!r.rowCount) return reply.code(404).send({ error: "NOT_FOUND" });
    await audit(req, "DEVICE_DELETED", "edge", "success", req.params.id);
    return { ok: true };
  });

  app.get("/api/edges", auth, async () => {
    const { rows } = await query("SELECT * FROM edges ORDER BY name");
    return rows.map((r) => ({
      id: r.id,
      siteId: r.site_id,
      name: r.name,
      status: r.status,
      agentVersion: r.agent_version,
      orthancVersion: r.orthanc_version,
      lastSeenAt: r.last_seen_at,
      queuePending: r.queue_pending,
      queueRejected: r.queue_rejected,
      storagePct: r.storage_pct,
      certDaysLeft: r.cert_days_left,
      certSerial: r.cert_serial
    }));
  });

  app.get("/api/users", auth, async (req, reply) => {
    if (!["tenant_admin", "security_auditor"].includes(req.user.role)) {
      return reply.code(403).send({ error: "FORBIDDEN" });
    }
    const { rows } = await query(
      "SELECT id,name,email,role,site_id,license_id,referring_id,mfa_enabled,status FROM users ORDER BY name"
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      role: r.role,
      siteId: r.site_id,
      licenseId: r.license_id,
      referringId: r.referring_id,
      mfaEnabled: r.mfa_enabled,
      status: r.status
    }));
  });

  app.post("/api/users", { preHandler: [app.auth, app.role("tenant_admin")] }, async (req, reply) => {
    const p = userSchema.safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: "VALIDATION_ERROR" });
    const d = p.data;
    const hash = await bcrypt.hash(d.password, 12);
    const { rows } = await query(
      "INSERT INTO users(name,email,role,site_id,password_hash,license_id,referring_id,mfa_enabled,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id,name,email,role,site_id,license_id,referring_id,mfa_enabled,status",
      [d.name, d.email, d.role, d.siteId, hash, d.licenseId || null, d.referringId || null, d.mfaEnabled, d.status]
    );
    await audit(req, "USER_CREATED", "admin", "success", rows[0].id);
    return reply.code(201).send(rows[0]);
  });

  // Support both /api/reports/:studyId and /api/reports/:studyId/versions for full API-MAP alignment
  const listReportVersions = async (req) => {
    const { rows } = await query("SELECT * FROM reports WHERE study_id=$1 ORDER BY version_no", [req.params.studyId]);
    return rows.map(mapReportRow);
  };
  app.get("/api/reports/:studyId", auth, listReportVersions);
  app.get("/api/reports/:studyId/versions", auth, listReportVersions);

  app.post("/api/reports/:studyId/versions", auth, async (req, reply) => {
    if (req.user.role !== "radiologist") return reply.code(403).send({ error: "FORBIDDEN" });
    const p = z
      .object({
        content: z.object({
          technique: z.string().optional(),
          findings: z.string().optional(),
          impression: z.string().optional()
        }),
        source: z.enum(["clinician", "ai_draft"])
      })
      .safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: "VALIDATION_ERROR" });
    const prev = await query("SELECT version_no,chain_hash FROM reports WHERE study_id=$1 ORDER BY version_no DESC LIMIT 1", [
      req.params.studyId
    ]);
    const version = (prev.rows[0]?.version_no || 0) + 1;
    const prevHash = prev.rows[0]?.chain_hash || "0".repeat(64);
    const crypto = await import("node:crypto");
    const contentHash = crypto.createHash("sha256").update(JSON.stringify(p.data.content)).digest("hex");
    const chainHash = crypto.createHash("sha256").update(prevHash + contentHash + version).digest("hex");
    const { rows } = await query(
      "INSERT INTO reports(study_id,version_no,source,author_name,content,content_hash,prev_chain_hash,chain_hash,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'draft') RETURNING *",
      [
        req.params.studyId,
        version,
        p.data.source,
        req.user.name,
        JSON.stringify(p.data.content),
        contentHash,
        prevHash,
        chainHash
      ]
    );
    await query("UPDATE studies SET status='REPORT_DRAFT',updated_at=now() WHERE id=$1", [req.params.studyId]);
    await audit(req, "REPORT_VERSION_SAVED", "workflow", "success", req.params.studyId);
    return reply.code(201).send(mapReportRow(rows[0]));
  });

  app.post("/api/reports/:studyId/review", { preHandler: [app.auth, app.role("radiologist")] }, async (req, reply) => {
    const r = await query(
      "UPDATE reports SET status='reviewed' WHERE study_id=$1 AND id=(SELECT id FROM reports WHERE study_id=$1 ORDER BY version_no DESC LIMIT 1) RETURNING id",
      [req.params.studyId]
    );
    if (!r.rowCount) return reply.code(404).send({ error: "REPORT_NOT_FOUND" });
    await query("UPDATE studies SET status='REPORT_REVIEWED' WHERE id=$1", [req.params.studyId]);
    await audit(req, "REPORT_REVIEWED", "workflow", "success", req.params.studyId);
    return { ok: true };
  });

  app.post("/api/reports/:studyId/sign", { preHandler: [app.auth, app.role("radiologist")] }, async (req, reply) => {
    return reply
      .code(501)
      .send({ error: "SIGNING_NOT_CONFIGURED", message: "امضای نهایی تا اتصال KMS/HSM و MFA مرحله‌ای فعال نیست." });
  });

  app.get("/api/audit", auth, async (req, reply) => {
    if (!["tenant_admin", "security_auditor"].includes(req.user.role)) {
      return reply.code(403).send({ error: "FORBIDDEN" });
    }
    const { rows } = await query(
      "SELECT id,event_uuid,actor_id,actor_role,category,action,outcome,object_id,correlation_id,occurred_at,previous_hash,event_hash,metadata FROM audit_events ORDER BY id DESC LIMIT 500"
    );
    return rows;
  });

  app.get("/api/rbac/matrix", auth, async () => ({
    roles: ROLES,
    actions: [
      "study.list",
      "study.view_images",
      "report.edit",
      "report.sign",
      "import.upload",
      "user.manage",
      "edge.manage",
      "audit.view"
    ],
    imaging: IMAGING_PERMISSIONS
  }));

  app.get("/api/settings", auth, async () => {
    const { rows } = await query("SELECT key,value FROM settings ORDER BY key");
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  });

  app.put("/api/settings", { preHandler: [app.auth, app.role("tenant_admin")] }, async (req, reply) => {
    const p = z.record(z.string(), z.any()).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: "VALIDATION_ERROR" });
    for (const [k, v] of Object.entries(p.data)) {
      await query(
        "INSERT INTO settings(key,value) VALUES($1,$2::jsonb) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_at=now()",
        [k, JSON.stringify(v)]
      );
    }
    await audit(req, "SETTINGS_UPDATED", "admin");
    return { ok: true };
  });

  app.get("/api/sessions", auth, async (req) => [
    { id: "current", device: "Current browser session", current: true, userId: req.user.sub }
  ]);

  app.delete("/api/sessions/:id", auth, async (req, reply) =>
    req.params.id === "current" ? reply.code(400).send({ error: "CANNOT_REVOKE_CURRENT_SESSION" }) : { ok: true }
  );

  app.get("/api/support/grants", auth, async () => {
    const { rows } = await query("SELECT * FROM support_grants ORDER BY requested_at DESC");
    return rows;
  });

  app.post("/api/support/grants", { preHandler: [app.auth, app.role("support_operator")] }, async (req, reply) => {
    const p = z
      .object({
        scope: z.enum(["config", "phi"]),
        reason: z.string().min(10),
        durationHours: z.number().int().min(1).max(4)
      })
      .safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: "VALIDATION_ERROR" });
    const { rows } = await query(
      "INSERT INTO support_grants(grantee_id,scope,reason,duration_hours,status) VALUES($1,$2,$3,$4,'pending') RETURNING *",
      [req.user.sub, p.data.scope, p.data.reason, p.data.durationHours]
    );
    await audit(req, "SUPPORT_GRANT_REQUESTED", "admin", "success", rows[0].id);
    return reply.code(201).send(rows[0]);
  });

  app.post(
    "/api/support/grants/:id/approve",
    { preHandler: [app.auth, app.role("tenant_admin")] },
    async (req, reply) => {
      const { rows } = await query(
        "UPDATE support_grants SET status='active',approved_by=$1,approved_at=now(),expires_at=now()+duration_hours*interval '1 hour' WHERE id=$2 AND status='pending' RETURNING *",
        [req.user.sub, req.params.id]
      );
      if (!rows[0]) return reply.code(404).send({ error: "PENDING_GRANT_NOT_FOUND" });
      await audit(req, "SUPPORT_GRANT_APPROVED", "admin", "success", req.params.id);
      return rows[0];
    }
  );

  app.get("/api/edge-jobs", auth, async () => {
    const { rows } = await query("SELECT * FROM edge_jobs ORDER BY created_at DESC LIMIT 200");
    return rows;
  });

  app.post(
    "/api/edge-jobs",
    { preHandler: [app.auth, app.role("tenant_admin", "support_operator")] },
    async (req, reply) => {
      const p = z
        .object({
          edgeId: id,
          deviceId: id,
          kind: z.enum(["C_ECHO", "ASSOCIATION_TEST", "QUEUE_STATUS"])
        })
        .safeParse(req.body);
      if (!p.success) return reply.code(400).send({ error: "VALIDATION_ERROR" });
      const { rows } = await query(
        "INSERT INTO edge_jobs(edge_id,device_id,kind,status,requested_by) VALUES($1,$2,$3,'queued',$4) RETURNING *",
        [p.data.edgeId, p.data.deviceId, p.data.kind, req.user.sub]
      );
      await audit(req, "EDGE_DIAGNOSTIC_JOB_QUEUED", "edge", "success", rows[0].id);
      return reply.code(202).send(rows[0]);
    }
  );
}
