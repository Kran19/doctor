# MedFlow Clinical OS — Enterprise OPD & Multi-Doctor Hospital System

A multi-department clinical operating system supporting **5 distinct clinical portals** (Reception, Nursing & Triage, Doctor Encounter, Pharmacy & Dispensary, Hospital Administration) with live OPD queue management, 7-tab consultation workspace, and digital procedure consents.

---

## 1. Directory Structure

```
d:\projects\doctor\
├── frontend/                     # Standalone Next.js 16 + React 19 Frontend (Port 3000)
│   ├── src/
│   │   ├── app/                  # Portals: /doctor, /reception, /nursing, /medical, /admin
│   │   ├── components/           # Clinical layouts, forms, DatabaseStatusBadge
│   │   ├── services/             # Typed REST API Client (apiClient.ts)
│   │   ├── store/                # Reactive Zustand stores synced with backend
│   │   └── types/                # TypeScript interface declarations
│   ├── public/                   # Static clinical sample images and icons
│   ├── e2e/                      # Playwright end-to-end test suite
│   ├── Dockerfile                # Frontend production container definition
│   ├── package.json              # Frontend dependencies
│   ├── tsconfig.json             # Frontend TypeScript configuration
│   └── .env.local                # Frontend environment settings (NEXT_PUBLIC_API_URL)
│
├── backend/                      # Standalone Node.js + Express + TypeScript Backend (Port 5001)
│   ├── src/
│   │   ├── config/database.ts    # PostgreSQL pg.Pool connection & resilient fallback
│   │   ├── controllers/          # Request handlers for clinical domains
│   │   ├── db/
│   │   │   ├── schema.sql        # 18 Relational PostgreSQL tables, indices, triggers
│   │   │   ├── seed.sql          # Realistic clinical seed data
│   │   │   ├── migrate.ts        # Database schema migration runner
│   │   │   └── seed.ts           # Clinical database seeder
│   │   ├── routes/               # Express router mounting /api endpoints
│   │   ├── services/             # Business logic for all 18 clinical modules
│   │   └── server.ts             # Express server entrypoint
│   ├── Dockerfile                # Backend production container definition
│   ├── package.json              # Backend dependencies (express, pg, cors, dotenv)
│   ├── tsconfig.json             # Backend TypeScript configuration
│   └── .env                      # Database credentials and port configuration
│
├── data/                         # Local database artifacts and initial state
├── docker-compose.yml            # Multi-container orchestration (PostgreSQL + Backend + Frontend)
├── DATABASE.md                   # Complete Database Design & ER Architecture Guide
├── CLINICAL_WORKFLOW_FLOW.md     # Complete Patient Flow & Operational Guide
├── DOCUMENTATION.md              # In-depth clinical system workflow guide
└── package.json                  # Root monorepo workspace orchestrator
```

---

## 2. Quick Start

### Run Development (Frontend + Backend Concurrently)
```bash
npm run dev
```
- **Frontend Portal**: [http://localhost:3000](http://localhost:3000)
- **Backend REST API**: [http://localhost:5001/api](http://localhost:5001/api)
- **API Health Check**: [http://localhost:5001/api/health](http://localhost:5001/api/health)

### Run Backend Only
```bash
npm run dev:backend
```

### Run Frontend Only
```bash
npm run dev:frontend
```

### Database Setup (PostgreSQL)
```bash
# Execute migrations & seed PostgreSQL
npm run db:setup
```

### Run End-to-End Automated Clinical Workflow Test
```bash
# Validates the complete 8-stage patient journey across all panels & database
npm run test:flow
```

### Docker Compose
```bash
# Start PostgreSQL 16, Express Backend, and Next.js Frontend
docker compose up -d

# Stop containers
docker compose down
```
