CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS sites (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Tehran',
  vlan TEXT,
  dicom_tls_enforced BOOLEAN NOT NULL DEFAULT true,
  replication_max_mbps INTEGER NOT NULL DEFAULT 50,
  replication_window TEXT NOT NULL DEFAULT '00:00-23:59',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS edges (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  agent_version TEXT,
  orthanc_version TEXT,
  last_seen_at TIMESTAMPTZ,
  queue_pending INTEGER NOT NULL DEFAULT 0,
  queue_rejected INTEGER NOT NULL DEFAULT 0,
  storage_pct INTEGER NOT NULL DEFAULT 0,
  cert_days_left INTEGER NOT NULL DEFAULT 365,
  cert_serial TEXT
);

CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  edge_id TEXT REFERENCES edges(id) ON DELETE SET NULL,
  label TEXT NOT NULL,
  ae_title TEXT NOT NULL,
  host TEXT NOT NULL,
  port INTEGER NOT NULL DEFAULT 104,
  use_tls BOOLEAN NOT NULL DEFAULT true,
  allowed_sop_classes JSONB NOT NULL DEFAULT '[]'::jsonb,
  allowed_transfer_syntaxes JSONB NOT NULL DEFAULT '[]'::jsonb,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL,
  site_id TEXT NOT NULL DEFAULT 'all',
  password_hash TEXT NOT NULL,
  license_id TEXT,
  referring_id TEXT,
  mfa_enabled BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS studies (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  study_uid TEXT UNIQUE NOT NULL,
  site_id TEXT NOT NULL,
  patient_name TEXT,
  patient_id TEXT,
  patient_sex TEXT,
  patient_age TEXT,
  accession_number TEXT,
  study_date TEXT,
  modality TEXT NOT NULL,
  study_description TEXT,
  referring_physician_name TEXT,
  referring_id TEXT,
  assigned_to TEXT,
  assigned_to_name TEXT,
  status TEXT NOT NULL DEFAULT 'METADATA_SYNCED',
  priority TEXT NOT NULL DEFAULT 'normal',
  series_count INTEGER NOT NULL DEFAULT 0,
  instance_count INTEGER NOT NULL DEFAULT 0,
  series JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  study_id TEXT NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
  version_no INTEGER NOT NULL,
  source TEXT NOT NULL,
  author_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  content JSONB NOT NULL,
  content_hash TEXT NOT NULL,
  prev_chain_hash TEXT NOT NULL,
  chain_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  signature JSONB
);

CREATE TABLE IF NOT EXISTS report_templates (
  site_id TEXT PRIMARY KEY,
  template JSONB NOT NULL,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_events (
  id BIGSERIAL PRIMARY KEY,
  event_uuid TEXT UNIQUE NOT NULL,
  actor_id TEXT,
  actor_role TEXT NOT NULL,
  category TEXT NOT NULL,
  action TEXT NOT NULL,
  outcome TEXT NOT NULL,
  object_id TEXT,
  correlation_id TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  previous_hash TEXT NOT NULL,
  event_hash TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS support_grants (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  grantee_id TEXT NOT NULL,
  scope TEXT NOT NULL,
  reason TEXT NOT NULL,
  duration_hours INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  approved_by TEXT,
  approved_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS edge_jobs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  edge_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  requested_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  result JSONB
);
