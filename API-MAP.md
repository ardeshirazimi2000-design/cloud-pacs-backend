# API Map

All protected endpoints require `Authorization: Bearer <accessToken>`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Health check |
| POST | `/api/auth/login` | Login |
| GET | `/api/auth/me` | Current user |
| POST | `/api/auth/logout` | Logout audit |
| GET | `/api/dashboard` | KPI summary |
| GET/POST | `/api/studies` | Worklist / create metadata record |
| PATCH | `/api/studies/:id/assignment` | Assign study |
| PATCH | `/api/studies/:id/status` | Workflow status |
| GET/POST | `/api/sites` | Imaging centers |
| GET/PUT | `/api/sites/:siteId/report-template` | Per-center report print template (A4/A5, logo, fields, signature) |
| GET/POST/DELETE | `/api/devices` | Modality devices |
| GET | `/api/edges` | Edge nodes |
| GET/POST | `/api/users` | User administration |
| GET/POST | `/api/reports/:studyId/versions` | Report version history |
| POST | `/api/reports/:studyId/review` | Mark reviewed |
| POST | `/api/reports/:studyId/sign` | Disabled until KMS/HSM + MFA |
| GET | `/api/audit` | Audit events |
| GET | `/api/rbac/matrix` | Role/action catalogue (includes `imaging` permissions per role) |
| GET/PUT | `/api/settings` | Settings |
| GET/DELETE | `/api/sessions` | Session listing/revoke |
| GET/POST | `/api/support/grants` | JIT support access |
| POST | `/api/support/grants/:id/approve` | Approve JIT request |
| GET/POST | `/api/edge-jobs` | Allow-listed diagnostic jobs |
| POST | `/api/viewer/launch` | Check access to one study and return an OHIF URL with a 30-minute read-only viewer token |
| GET | `/api/imaging/permissions` | The current user's image access (view scope, upload) |
| GET | `/api/imaging/status` | Orthanc health (tenant_admin, support_operator) |
| POST | `/api/imaging/sync` | Import studies already in Orthanc into the worklist under a site (tenant_admin) |
| GET | `/dicom-web/studies[/...]` | QIDO-RS / WADO-RS through the access-controlled proxy to Orthanc |
| POST | `/dicom-web/studies` | STOW-RS upload (tenant_admin, technician); the study is registered under the uploader's site |
| POST | `/api/reports/:studyId/ai-draft` | Radiologist: create an AI preliminary draft as a new `ai_draft` version (only de-identified metadata goes to the model) |
