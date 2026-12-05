/**
 * Imaging access layer: Orthanc (DICOMweb) + OHIF, gated by the platform's RBAC.
 *
 * Orthanc is never exposed to browsers. Every DICOMweb request goes through
 *   /dicom-web/*  (this service)  ->  ORTHANC_URL/dicom-web/*  (internal, Basic auth)
 * and is authorised against the platform's `studies` table and the caller's role.
 *
 * OHIF is launched through POST /api/viewer/launch, which returns a short-lived,
 * read-only "viewer token" bound to one study. OHIF sends it back as
 * `Authorization: Bearer <token>` on every DICOMweb call.
 */
import { z } from "zod";
import { query } from "./db.js";
import { audit } from "./audit.js";

const ORTHANC_URL = (process.env.ORTHANC_URL || "http://orthanc:8042").replace(/\/+$/, "");
const ORTHANC_AUTH =
  process.env.ORTHANC_USERNAME && process.env.ORTHANC_PASSWORD
    ? "Basic " + Buffer.from(`${process.env.ORTHANC_USERNAME}:${process.env.ORTHANC_PASSWORD}`).toString("base64")
    : null;
const OHIF_URL = (process.env.OHIF_URL || "http://localhost:3000").replace(/\/+$/, "");
const VIEWER_TTL = Number(process.env.VIEWER_TOKEN_TTL_SECONDS || 1800);
const DICOMWEB_RATE_LIMIT = Number(process.env.DICOMWEB_RATE_LIMIT_PER_MIN || 6000);

/** Public prefix == Orthanc's DICOMweb root, so URLs Orthanc writes into responses stay valid. */
const PREFIX = "/dicom-web";

/**
 * Image access per platform role.
 *   view:  all | site | site_or_assigned | referred | grant | none
 *   upload: may send STOW-RS
 */
export const IMAGING_PERMISSIONS = Object.freeze({
  tenant_admin: { view: "all", upload: true },
  radiologist: { view: "site_or_assigned", upload: false },
  technician: { view: "site", upload: true },
  worklist_manager: { view: "site", upload: false },
  referring_physician: { view: "referred", upload: false },
  support_operator: { view: "grant", upload: false },
  security_auditor: { view: "none", upload: false }
});

const permsFor = (role) => IMAGING_PERMISSIONS[role] || { view: "none", upload: false };

/* ------------------------------ principal ------------------------------ */

/**
 * Resolve the caller from the JWT and the *current* database row, so a disabled
 * user or a changed role/site takes effect immediately, not when the token expires.
 */
async function loadPrincipal(app, req) {
  const raw = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!raw) return null;
  let claims;
  try {
    claims = app.jwt.verify(raw);
  } catch {
    return null;
  }
  const p = await principalFromUserClaims(claims);
  if (!p) return null;
  p.viewer = claims.typ === "viewer";
  p.studies = p.viewer ? (Array.isArray(claims.studies) ? claims.studies : []) : null;
  return p;
}

/**
 * SQL condition (on table `studies`) describing which studies the principal may see.
 * Returns { sql, params } with placeholders starting at $start.
 */
export function scopeClause(p, start = 1) {
  const view = permsFor(p.role).view;
  const allSites = !p.siteId || p.siteId === "all";
  switch (view) {
    case "all":
      return { sql: "TRUE", params: [] };
    case "site":
      return allSites ? { sql: "TRUE", params: [] } : { sql: `site_id = $${start}`, params: [p.siteId] };
    case "site_or_assigned":
      return allSites
        ? { sql: "TRUE", params: [] }
        : { sql: `(site_id = $${start} OR assigned_to = $${start + 1})`, params: [p.siteId, p.sub] };
    case "referred":
      return p.referringId
        ? { sql: `referring_id = $${start}`, params: [p.referringId] }
        : { sql: "FALSE", params: [] };
    case "grant":
      return { sql: p.hasPhiGrant ? "TRUE" : "FALSE", params: [] };
    default:
      return { sql: "FALSE", params: [] };
  }
}

/** Also used by /api/studies so the worklist shows exactly the studies the user can open. */
export async function principalFromUserClaims(claims) {
  const { rows } = await query("SELECT id, role, site_id, referring_id, status FROM users WHERE id=$1", [claims.sub]);
  const u = rows[0];
  if (!u || u.status !== "active") return null;
  let hasPhiGrant = false;
  if (permsFor(u.role).view === "grant") {
    const g = await query(
      "SELECT 1 FROM support_grants WHERE grantee_id=$1 AND scope='phi' AND status='active' AND expires_at > now() LIMIT 1",
      [u.id]
    );
    hasPhiGrant = g.rowCount > 0;
  }
  return { sub: u.id, role: u.role, siteId: u.site_id, referringId: u.referring_id, hasPhiGrant };
}

const isUnrestricted = (p) => !p.viewer && permsFor(p.role).view === "all";

async function canViewStudy(p, studyUid) {
  if (p.viewer && !p.studies.includes(studyUid)) return false;
  if (permsFor(p.role).view === "all") return true;
  const s = scopeClause(p, 2);
  const { rowCount } = await query(`SELECT 1 FROM studies WHERE study_uid=$1 AND ${s.sql} LIMIT 1`, [studyUid, ...s.params]);
  return rowCount > 0;
}

async function allowedStudyUids(p) {
  if (p.viewer) {
    const ok = [];
    for (const uid of p.studies) if (await canViewStudy(p, uid)) ok.push(uid);
    return new Set(ok);
  }
  const sc = scopeClause(p, 1);
  const { rows } = await query(`SELECT study_uid FROM studies WHERE ${sc.sql}`, sc.params);
  return new Set(rows.map((r) => r.study_uid));
}

/* ------------------------------ Orthanc I/O ------------------------------ */

function orthancHeaders(req, extra = {}) {
  const h = { ...extra };
  if (ORTHANC_AUTH) h.authorization = ORTHANC_AUTH;
  if (req) {
    if (req.headers.accept) h.accept = req.headers.accept;
    // Let Orthanc build RetrieveURL / BulkDataURI with the public host instead of its internal one.
    const host = req.headers["x-forwarded-host"] || req.headers.host;
    if (host) h.forwarded = `proto=${req.protocol};host=${host}`;
  }
  return h;
}

export async function orthancJson(path, init = {}) {
  const res = await fetch(`${ORTHANC_URL}${path}`, {
    ...init,
    headers: { accept: "application/dicom+json", ...(ORTHANC_AUTH ? { authorization: ORTHANC_AUTH } : {}), ...(init.headers || {}) }
  });
  if (!res.ok) throw Object.assign(new Error(`Orthanc ${res.status} on ${path}`), { statusCode: 502 });
  const text = await res.text();
  return text ? JSON.parse(text) : [];
}

const PASS_HEADERS = ["content-type", "content-disposition", "etag", "last-modified"];

function copyHeaders(upstream, reply) {
  for (const name of PASS_HEADERS) {
    const v = upstream.headers.get(name);
    if (v) reply.header(name, v);
  }
  reply.header("cache-control", "private, no-store");
}

/* ------------------------------ DICOM JSON helpers ------------------------------ */

const tag = (obj, t) => obj?.[t]?.Value?.[0];
const pnText = (v) => (v && typeof v === "object" ? v.Alphabetic || v.Ideographic || "" : v || "");

function studyRowFromQido(s) {
  const modalities = s["00080061"]?.Value || [];
  return {
    uid: tag(s, "0020000D"),
    patientName: pnText(tag(s, "00100010")) || null,
    patientId: tag(s, "00100020") || null,
    patientSex: tag(s, "00100040") || null,
    patientAge: tag(s, "00101010") || null,
    accession: tag(s, "00080050") || null,
    studyDate: tag(s, "00080020") || null,
    modality: modalities[0] || tag(s, "00080060") || "OT",
    description: tag(s, "00081030") || null,
    referring: pnText(tag(s, "00080090")) || null,
    seriesCount: Number(tag(s, "00201206") || 0),
    instanceCount: Number(tag(s, "00201208") || 0)
  };
}

const QIDO_FIELDS = ["00080061", "00101010", "00081030", "00080090", "00201206", "00201208"]
  .map((f) => `includefield=${f}`)
  .join("&");

/** Insert (or refresh counts of) a study that exists in Orthanc into the platform DB. */
export async function registerStudy(studyUid, siteId) {
  const list = await orthancJson(`${PREFIX}/studies?StudyInstanceUID=${encodeURIComponent(studyUid)}&${QIDO_FIELDS}`);
  if (!list.length) return null;
  const r = studyRowFromQido(list[0]);
  const { rows } = await query(
    `INSERT INTO studies(study_uid,site_id,patient_name,patient_id,patient_sex,patient_age,accession_number,study_date,
       modality,study_description,referring_physician_name,series_count,instance_count)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     ON CONFLICT(study_uid) DO UPDATE SET series_count=EXCLUDED.series_count, instance_count=EXCLUDED.instance_count, updated_at=now()
     RETURNING (xmax = 0) AS inserted`,
    [r.uid, siteId, r.patientName, r.patientId, r.patientSex, r.patientAge, r.accession, r.studyDate, r.modality,
      r.description, r.referring, r.seriesCount, r.instanceCount]
  );
  return { uid: r.uid, inserted: rows[0].inserted };
}

/* ------------------------------ path parsing ------------------------------ */

const SEGMENT = /^[A-Za-z0-9._,\-]+$/;

function parsePath(wildcard) {
  const segs = (wildcard || "").split("/").filter(Boolean);
  if (!segs.length || segs.some((s) => s === "." || s === ".." || !SEGMENT.test(s))) return null;
  const top = segs[0];
  if (!["studies", "series", "instances"].includes(top)) return null;
  return { segs, top, studyUid: top === "studies" && segs[1] ? segs[1] : null };
}

/* ------------------------------ routes ------------------------------ */

export async function registerImagingRoutes(app) {
  // STOW-RS bodies are streamed straight to Orthanc; never buffered or parsed here.
  app.addContentTypeParser("multipart/related", (req, payload, done) => done(null, payload));
  app.addContentTypeParser("application/dicom", (req, payload, done) => done(null, payload));

  const deny = async (req, reply, code, error, objectId = null) => {
    await audit(req, "IMAGE_ACCESS_DENIED", "imaging", "denied", objectId, { error });
    return reply.code(code).send({ error });
  };

  const proxy = async (req, reply) => {
    const p = await loadPrincipal(app, req);
    if (!p) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    req.user = { sub: p.sub, role: p.role };

    const parsed = parsePath(req.params["*"]);
    if (!parsed) return reply.code(404).send({ error: "NOT_FOUND" });
    const { segs, top, studyUid } = parsed;
    const qs = new URLSearchParams(req.raw.url.split("?")[1] || "");
    const isPost = req.method === "POST";

    if (isPost) {
      if (p.viewer || !permsFor(p.role).upload) return deny(req, reply, 403, "UPLOAD_NOT_PERMITTED");
      if (top !== "studies" || segs.length > 2) return reply.code(405).send({ error: "METHOD_NOT_ALLOWED" });
      if (studyUid && !(await canViewStudy(p, studyUid)) && !isUnrestricted(p)) {
        const exists = await query("SELECT 1 FROM studies WHERE study_uid=$1", [studyUid]);
        if (exists.rowCount) return deny(req, reply, 403, "STUDY_OUT_OF_SCOPE", studyUid);
      }
    } else if (studyUid) {
      if (!(await canViewStudy(p, studyUid))) return deny(req, reply, 403, "STUDY_OUT_OF_SCOPE", studyUid);
    } else if (top !== "studies" && !isUnrestricted(p)) {
      // Cross-study series/instance search: only when narrowed to one permitted study.
      const q = qs.get("StudyInstanceUID") || qs.get("0020000D");
      if (!q || !(await canViewStudy(p, q))) return deny(req, reply, 403, "STUDY_FILTER_REQUIRED");
    }

    // QIDO study search for restricted users: query Orthanc, then keep only permitted studies.
    const filterStudies = !isPost && top === "studies" && segs.length === 1 && !isUnrestricted(p);
    let limit = null, offset = 0;
    if (filterStudies) {
      limit = qs.has("limit") ? Math.max(0, Number(qs.get("limit")) || 0) : null;
      offset = Math.max(0, Number(qs.get("offset")) || 0);
      qs.delete("limit");
      qs.delete("offset");
    }

    const target = `${ORTHANC_URL}${PREFIX}/${segs.join("/")}${qs.toString() ? "?" + qs : ""}`;
    const controller = new AbortController();
    reply.raw.on("close", () => {
      if (!reply.raw.writableFinished) controller.abort();
    });

    let upstream;
    try {
      upstream = await fetch(target, {
        method: req.method,
        headers: orthancHeaders(req, isPost ? { "content-type": req.headers["content-type"] } : {}),
        body: isPost ? req.body : undefined,
        duplex: isPost ? "half" : undefined,
        signal: controller.signal
      });
    } catch (err) {
      req.log.error({ err }, "orthanc unreachable");
      return reply.code(502).send({ error: "PACS_UNAVAILABLE" });
    }

    if (filterStudies && upstream.ok) {
      const all = upstream.status === 204 ? [] : await upstream.json();
      const allowed = await allowedStudyUids(p);
      let out = all.filter((s) => allowed.has(tag(s, "0020000D")));
      out = out.slice(offset, limit === null ? undefined : offset + limit);
      reply.header("cache-control", "private, no-store");
      return reply.code(200).type("application/dicom+json").send(out);
    }

    if (isPost) {
      const text = await upstream.text();
      let uploaded = [];
      try {
        const body = JSON.parse(text);
        const url = tag(body, "00081190");
        const m = url && url.match(/\/studies\/([^/?]+)/);
        if (m) uploaded = [decodeURIComponent(m[1])];
      } catch {
        /* XML or empty response: nothing to register */
      }
      if (upstream.ok && p.siteId && p.siteId !== "all") {
        for (const uid of uploaded) await registerStudy(uid, p.siteId).catch((err) => req.log.warn({ err }, "register failed"));
      }
      await audit(req, "IMAGES_UPLOADED", "imaging", upstream.ok ? "success" : "failure", uploaded[0] || null);
      copyHeaders(upstream, reply);
      return reply.code(upstream.status).send(text);
    }

    copyHeaders(upstream, reply);
    reply.code(upstream.status);
    return reply.send(upstream.body ? upstream.body : "");
  };

  const routeConfig = { config: { rateLimit: { max: DICOMWEB_RATE_LIMIT, timeWindow: "1 minute" } } };
  app.get(`${PREFIX}/*`, routeConfig, proxy);
  app.post(`${PREFIX}/*`, routeConfig, proxy);

  /* ---- viewer launch: one study, read-only, short-lived ---- */
  app.post("/api/viewer/launch", { preHandler: app.auth }, async (req, reply) => {
    const body = z
      .object({ studyInstanceUid: z.string().min(1).max(64).optional(), studyId: z.string().min(1).max(128).optional() })
      .refine((b) => b.studyInstanceUid || b.studyId)
      .safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "VALIDATION_ERROR" });

    let uid = body.data.studyInstanceUid;
    if (!uid) {
      const r = await query("SELECT study_uid FROM studies WHERE id=$1", [body.data.studyId]);
      if (!r.rows[0]) return reply.code(404).send({ error: "NOT_FOUND" });
      uid = r.rows[0].study_uid;
    }

    const p = await principalFromUserClaims(req.user);
    if (!p) return reply.code(401).send({ error: "UNAUTHENTICATED" });
    if (!(await canViewStudy({ ...p, viewer: false }, uid))) {
      await audit(req, "VIEWER_LAUNCH_DENIED", "imaging", "denied", uid);
      return reply.code(403).send({ error: "STUDY_OUT_OF_SCOPE" });
    }

    const token = app.jwt.sign({ sub: p.sub, role: p.role, typ: "viewer", studies: [uid] }, { expiresIn: VIEWER_TTL });
    const url = `${OHIF_URL}/viewer?StudyInstanceUIDs=${encodeURIComponent(uid)}&token=${encodeURIComponent(token)}`;
    await audit(req, "VIEWER_LAUNCHED", "imaging", "success", uid);
    return { url, viewerToken: token, expiresIn: VIEWER_TTL, studyInstanceUid: uid };
  });

  /* ---- what the current user may do with images (for the frontend) ---- */
  app.get("/api/imaging/permissions", { preHandler: app.auth }, async (req) => {
    const p = await principalFromUserClaims(req.user);
    const perms = permsFor(p?.role);
    return {
      role: p?.role || null,
      view: perms.view === "grant" ? (p?.hasPhiGrant ? "grant_active" : "none") : perms.view,
      upload: perms.upload,
      siteId: p?.siteId || null,
      dicomWebRoot: PREFIX,
      viewerUrl: OHIF_URL
    };
  });

  /* ---- Orthanc health ---- */
  app.get("/api/imaging/status", { preHandler: [app.auth, app.role("tenant_admin", "support_operator")] }, async (req, reply) => {
    try {
      const sys = await orthancJson("/system", { headers: { accept: "application/json" } });
      return { orthanc: "ok", version: sys.Version, dicomAet: sys.DicomAet, dicomWebPlugin: true };
    } catch (err) {
      req.log.warn({ err }, "orthanc status failed");
      return reply.code(502).send({ orthanc: "unreachable" });
    }
  });

  /* ---- import studies already in Orthanc into the platform worklist ---- */
  app.post("/api/imaging/sync", { preHandler: [app.auth, app.role("tenant_admin")] }, async (req, reply) => {
    const body = z
      .object({ siteId: z.string().min(1).max(128), studyDate: z.string().regex(/^[0-9-]{8,17}$/).optional() })
      .safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "VALIDATION_ERROR" });
    const site = await query("SELECT 1 FROM sites WHERE id=$1", [body.data.siteId]);
    if (!site.rowCount) return reply.code(404).send({ error: "SITE_NOT_FOUND" });

    const dateFilter = body.data.studyDate ? `&StudyDate=${encodeURIComponent(body.data.studyDate)}` : "";
    const list = await orthancJson(`${PREFIX}/studies?${QIDO_FIELDS}${dateFilter}`);
    let inserted = 0;
    for (const s of list) {
      const r = studyRowFromQido(s);
      if (!r.uid) continue;
      const res = await query(
        `INSERT INTO studies(study_uid,site_id,patient_name,patient_id,patient_sex,patient_age,accession_number,study_date,
           modality,study_description,referring_physician_name,series_count,instance_count)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) ON CONFLICT(study_uid) DO NOTHING`,
        [r.uid, body.data.siteId, r.patientName, r.patientId, r.patientSex, r.patientAge, r.accession, r.studyDate,
          r.modality, r.description, r.referring, r.seriesCount, r.instanceCount]
      );
      inserted += res.rowCount;
    }
    await audit(req, "ORTHANC_SYNC", "imaging", "success", body.data.siteId, { found: list.length, inserted });
    return { found: list.length, inserted };
  });
}
