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
| GET | `/api/rbac/matrix` | Role/action catalogue |
| GET/PUT | `/api/settings` | Settings |
| GET/DELETE | `/api/sessions` | Session listing/revoke |
| GET/POST | `/api/support/grants` | JIT support access |
| POST | `/api/support/grants/:id/approve` | Approve JIT request |
| GET/POST | `/api/edge-jobs` | Allow-listed diagnostic jobs |
