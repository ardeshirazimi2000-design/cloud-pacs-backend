# Cloud PACS Backend (GitHub Deployment Package)

Backend repository package aligned with the React frontend (`cloud-pacs-ui`) and `CPACS-ARCH-IMPL-001`.

## Included Fixes & Enhancements
1. **Per-Center Report Template API (`GET/PUT /api/sites/:siteId/report-template`)**: Persists header, logo, paper size (`A4`/`A5`), `RTL`/`LTR` direction, patient fields, signature/QR flags, and footer note per imaging center.
2. **Report Versions Route Alignment (`GET /api/reports/:studyId/versions`)**: Aligned with `API-MAP.md` alongside `GET /api/reports/:studyId`.
3. **Complete PostgreSQL Schema (`db/schema.sql`)**: Ready for `npm run db:migrate` and `npm run db:seed` including initial sites (`THR-01`, `ISF-01`).
4. **Docker Compose & Nginx Reverse Proxy**: Ready for `git pull` deployment on Ubuntu.
5. **Orthanc + OHIF behind platform RBAC**: see *Imaging access* below.

## Push to GitHub
```bash
git init
git add .
git commit -m "Cloud PACS backend with report template endpoints"
git branch -M main
git remote add origin https://github.com/OWNER/REPO.git
git push -u origin main
```

## Deploy / Pull on Ubuntu Server
```bash
cd /opt/cloud-pacs-backend
git pull --ff-only
cp -n .env.example .env
docker compose --profile imaging up -d --build   # without --profile imaging: API + DB only
docker compose exec api node src/migrate.js
docker compose exec api node src/seed.js
curl -fsS http://127.0.0.1:3110/health
```

## Imaging access (Orthanc + OHIF)

```
Browser/OHIF ──Bearer token──► Nginx /dicom-web ──► Cloud PACS API (RBAC) ──Basic auth──► Orthanc (internal only)
```

- Orthanc's HTTP port is not published. Only the API reaches it, with `ORTHANC_USERNAME` / `ORTHANC_PASSWORD`.
- Every DICOMweb request is checked against the `studies` table and the user's **current** role, site and status from the database. A user who is disabled loses access immediately.
- Opening the viewer: the frontend calls `POST /api/viewer/launch` with `{ "studyInstanceUid": "..." }` (or `{ "studyId": "..." }`) and opens the returned `url`. That token is valid for **one study only**, is read-only, expires after `VIEWER_TOKEN_TTL_SECONDS`, and is rejected on `/api/*`.
- Every viewer launch, denied access and upload is written to `audit_events` (category `imaging`).

| Role | Images visible | STOW upload |
|---|---|---|
| tenant_admin | All (including studies in Orthanc not yet in the worklist) | Yes |
| radiologist | Studies of their site + studies assigned to them | No |
| technician | Studies of their site | Yes |
| worklist_manager | Studies of their site | No |
| referring_physician | Only studies whose `referring_id` matches the user's `referringId` | No |
| support_operator | Only while an approved JIT grant with `phi` scope is active | No |
| security_auditor | None | No |

A user whose `siteId` is `all` sees every site within their role's rule. `GET /api/studies` (worklist) uses the same rules.

Notes:
- Studies that reach Orthanc directly over DICOM (C-STORE from an Edge or modality) appear in the worklist only after `POST /api/imaging/sync` with `{ "siteId": "..." }`. Until then, only `tenant_admin` sees them.
- If OHIF is served from a different origin than the API, add its origin to `CORS_ORIGIN` and set `window.CLOUD_PACS_API` in `deploy/ohif/app-config.js`. Serving both on one host (`deploy/nginx/ohif-viewer.conf`) avoids CORS.
- OHIF reads the `token` URL parameter and sends it as `Authorization: Bearer`. This needs an OHIF v3 release that supports the parameter; check it on your version.

## AI report drafts

`POST /api/reports/:studyId/ai-draft` (radiologist role only, within the user's study scope) adds a report version with `source: "ai_draft"`.

- **Provider:** any OpenAI-compatible API, set with `AI_BASE_URL`, `AI_API_KEY` and `AI_MODEL`. The default is Zhipu `glm-4-flash`, chosen for low cost. DeepSeek or a local Ollama work without code changes. With a local Ollama, no data leaves the server.
- **Off by default.** The feature starts only when `AI_ENABLED=1`. An admin can also turn it off at runtime with the setting `aiEnabled: false` (`PUT /api/settings`).
- **Data sent to the model:** modality, body part, study and series descriptions, kVp, mAs, slice thickness, contrast, sex and age. Nothing else is sent: no name, patient ID, accession number, UIDs, birth date, dates or referring physician. Long digit runs and e-mail addresses are also removed from the description text.
- **What the draft contains:** the model has no access to the pixels, so it writes the technique and a structured checklist of findings to assess. Each item is marked "[توسط رادیولوژیست تکمیل شود]" ("to be completed by the radiologist"). The draft never states that a study is normal. If the model is unavailable, the same empty skeleton is saved with `content.ai.fallback = true`.
- **Review:** a report whose latest version is an `ai_draft` cannot be marked reviewed. The radiologist must first save their own `clinician` version.
- **Audit:** every generation is written to `audit_events` as `AI_DRAFT_GENERATED`, with the model name, whether the fallback was used, and the time taken.
