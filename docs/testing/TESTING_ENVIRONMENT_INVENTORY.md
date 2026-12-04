# LeadPilot AI — Testing Environment Inventory

> Generated during Module 23+ testing campaign (December 2026).
> Source of truth for what could be tested locally, and what was not.

## Tooling matrix

| Tool | Version | Available | Purpose | Limitations |
| --- | --- | --- | --- | --- |
| Node.js | v22.20.0 | Yes | Runtime for backend and frontend tooling | Frontend dev/build via Vite 7 requires Node 20+; backend Prisma 7 engine needs Node 22 |
| npm | 11.6.2 | Yes (via `npm.cmd`) | Package manager | `npm.ps1` blocked by PowerShell execution policy; must use `npm.cmd` / `npx.cmd` |
| Git | 2.41.0.windows.1 | Yes | Version control | Not a git repository in this workspace (`D:\LeadPilot AI` has no `.git`) |
| Java | 1.8.0_513 (JRE) | Present | Not used by LeadPilot AI runtime | No JDK/JRE-based services required |
| Docker | 29.8.0 | Yes | Container runtime | Docker Compose v5.5.1 present; no LeadPilot containers were running during tests |
| Docker Compose | v5.5.1 | Yes | Orchestration | No compose file in project root |
| Ollama | 0.40.19 | Yes (server running) | Local LLM runtime | Server reachable on 127.0.0.1:11434; model `qwen2.5:3b-instruct-q4_K_M` (1.9 GB, GGUF Q4_K_M) loaded; context length 32768; capabilities: completion, tools |
| PostgreSQL | 16 (server at `D:\PostgreSQL16\16\bin`) | Yes | Primary datastore | `psql` at `D:\PostgreSQL16\16\bin\psql.exe`; server accepting connections at 127.0.0.1:5432; database `leadpilot`, user `leadpilot` |
| MongoDB | — | Not installed | Not used | No MongoDB dependency in backend |
| Python | — | Not installed | Not used | No Python-based tooling in project |
| Playwright | — | Not installed | Browser E2E automation | Not installed in backend/frontend `node_modules`; browsers not installed; install decision pending |
| Cypress | — | Not installed | Browser E2E automation | Not installed; not used |
| Vitest (backend) | 5.1.2 | Yes | Unit / integration / API tests | Uses real PostgreSQL via Prisma/pg; no in-memory DB |
| Vitest (frontend) | 3.2.4 | Yes | Component / app tests | jsdom + @testing-library/react |
| Supertest | 7.3.2 | Yes | API-level integration tests (backend) | Used against Express app with real DB |
| @vitest/coverage-v8 | — | Not installed | Coverage measurement | Not installed; coverage measurement BLOCKED / NOT TESTED unless installed |
| Vite | 7.3.8 | Yes | Frontend build/dev | Production build succeeds (see Module 23 frontend verification) |
| ESLint | — | Not installed/configured | Static lint | No ESLint setup in project |
| TypeScript | — | Partial (Prisma config) | Prisma config | Prisma 7 config at `backend/prisma.config.ts` |
| axe / accessibility tooling | — | Not installed | a11y automated checks | Not installed; manual checks only |
| WebPageTest / Lighthouse | — | Not installed | Performance | Not installed; manual/derived metrics only |

## Service availability

| Service | Status | Notes |
| --- | --- | --- |
| PostgreSQL | Running | 127.0.0.1:5432 / `leadpilot` |
| Ollama | Running | 127.0.0.1:11434, model `qwen2.5:3b-instruct-q4_K_M` |
| Backend API | Not running during tests | Started transiently via `node src/app` / supertest; port 4000 free |
| Frontend dev server | Not running during tests | Vite build used for verification |
| Email provider | `EMAIL_PROVIDER=console` | No real SMTP backend; mock transport used |
| n8n | Not integrated | No n8n integration found |
| Stripe/Payment provider | Not integrated | Provider-independent billing adapter with `manual` test mode |
| Docker containers | None running | Docker available but unused by LeadPilot |

## Environment variables observed (names only — no values in reports)

`DATABASE_URL`, `JWT_SECRET`, `JWT_ACCESS_EXPIRES`, `JWT_REFRESH_EXPIRES`, `COOKIE_SECURE`, `COOKIE_SAME_SITE`, `FRONTEND_URL`, `PORT`, `NODE_ENV`, `EMAIL_PROVIDER`, `CSRF_ENABLED` (+ backend-injected Prisma env).

## Installed project commands

Backend (`cd backend`):
- `npm run dev`, `npm start`, `npm test`, `npm run test:watch`
- `npm run worker:verification`, `npm run worker:email`
- `npm run prisma:generate`, `npm run prisma:migrate`, `npm run prisma:status`

Frontend (`cd frontend`):
- `npm run dev`, `npm run build`, `npm run preview`, `npm test`, `npm run test:watch`

## Findings from environment inspection

1. Playwright and Cypress are NOT installed; no browser binaries were found in the scanned locations. Browser E2E capability is **BLOCKED** until a browser automation tool is installed.
2. Coverage tooling (`@vitest/coverage-v8`) is NOT installed; coverage measurement is **BLOCKED** / **NOT TESTED**.
3. ESLint is not configured; lint testing is **NOT TESTED**.
4. No project-level CI/CD pipeline was found (only dependency-funder noise inside `node_modules`).
5. `npm.ps1` execution policy blocks `npx`/`npm` via PowerShell; `npm.cmd` works.

## Out of scope for this campaign

- Modules 24–28 (explicitly excluded by testing plan).
- Real email delivery, real payments, real external systems.
- Production deployment testing (local-first product).
