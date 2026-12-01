# Cloud PACS Backend (GitHub Deployment Package)

Backend repository package aligned with the React frontend (`cloud-pacs-ui`) and `CPACS-ARCH-IMPL-001`.

## Included Fixes & Enhancements
1. **Per-Center Report Template API (`GET/PUT /api/sites/:siteId/report-template`)**: Persists header, logo, paper size (`A4`/`A5`), `RTL`/`LTR` direction, patient fields, signature/QR flags, and footer note per imaging center.
2. **Report Versions Route Alignment (`GET /api/reports/:studyId/versions`)**: Aligned with `API-MAP.md` alongside `GET /api/reports/:studyId`.
3. **Complete PostgreSQL Schema (`db/schema.sql`)**: Ready for `npm run db:migrate` and `npm run db:seed` including initial sites (`THR-01`, `ISF-01`).
4. **Docker Compose & Nginx Reverse Proxy**: Ready for `git pull` deployment on Ubuntu.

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
docker compose up -d --build
docker compose exec api node src/migrate.js
docker compose exec api node src/seed.js
curl -fsS http://127.0.0.1:3100/health
```
