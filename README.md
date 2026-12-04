# LeadPilot AI

LeadPilot AI is a full-stack CRM-style workspace. This repository contains:

- `frontend/` — React 19 + Vite 7 single-page application.
- `backend/` — Express + Prisma 7 + PostgreSQL API.

## Modules

Modules 01-23 are implemented. Module 23 is Multi-Tenant SaaS Administration.

## Running locally

### Backend

```powershell
cd backend
npm install
npm run prisma:migrate
npm run dev
```

API listens on `http://localhost:4000` by default.

### Frontend

```powershell
cd frontend
npm install
npm run dev
```

Frontend listens on `http://127.0.0.1:5173` (Vite proxies `/api` to the backend).

### Verification worker (optional)

```powershell
cd backend
npm run worker:verification
```

Set `VERIFICATION_IN_PROCESS_WORKER=false` when using the standalone worker.

## Testing

```powershell
cd backend
npm test

cd ..\frontend
npm test
npm run build
```

## Module 09 documentation

See `docs/module-09-scoring.md`.

## Module 17 documentation

See `docs/module-17-workflow-automation.md`.

## Notes

- No paid AI APIs are used. Ollama is optional and local.
- Email verification never confirms mailbox existence.
- Lead scoring is deterministic; AI narration is optional.


## Module 19 documentation

See docs/module-19-ai-proposals.md.

## Module 20 documentation

See docs/module-20-invoices-payments.md.

## Module 21 documentation

See `docs/module-21-customer-portal.md`.

## Module 22 documentation

See `docs/module-22-saas-billing.md`.

## Module 23 documentation

See `docs/module-23-multi-tenant-admin.md`.

Set `SUPER_ADMIN_EMAILS` (comma-separated) to bootstrap the first platform
super admin. The flag is persisted on first login.
