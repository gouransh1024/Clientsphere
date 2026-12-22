# ClientSphere — Enterprise CRM, Sales Pipeline & Workflow Automation Platform

![Stack](https://img.shields.io/badge/Frontend-Next.js%2015%20%7C%20TypeScript%20%7C%20Tailwind-059669?style=for-the-badge)
![Backend](https://img.shields.io/badge/API-Node.js%20%7C%20Express%20%7C%20JWT%20RBAC-6D28D9?style=for-the-badge)
![Intelligence](https://img.shields.io/badge/AI%20%26%20Analytics-Python%203.13%20%7C%20FastAPI-0284C7?style=for-the-badge)
![Database](https://img.shields.io/badge/DB-PostgreSQL%20%2B%20pgvector-059669?style=for-the-badge)

**ClientSphere** (Project 06) is a full-stack, multi-role **Enterprise CRM, Sales Pipeline, Workflow Automation & AI Copilot Platform** styled in an authentic **Emerald Green, Royal Purple, and Sky Blue** corporate theme.

It delivers **all 15 mandatory hands-on assessments** and their **AI & Agentic Engineering Extensions**, including strict server-enforced Role-Based Access Control (RBAC), many-to-many contact–company relationships, multi-rep opportunity collaboration teams, optimistic concurrency locking, HMAC-signed webhooks, explainable lead scoring, sales velocity forecasting, bounded human-in-the-loop (HITL) agentic workflows, and two vector-illustrated PDF technical handbooks.

---

## Key Features

- **Strict 5-Role Access Control & UI Categorization:** Normal users **cannot see** admin or unauthorized options in the interface, and restricted API endpoints strictly return HTTP **`403 Forbidden`**.
- **Leads & Explainable Scoring:** Deduplicated by normalized email (`409 Conflict`), scored 0–100 with transparent factor breakdowns, and auto-fast-tracked via workflow rules.
- **Contacts, Companies & Many-to-Many Relationships:** Link a single contact (e.g., a fractional CTO or board advisor) to multiple companies with explicit `relationship_role` metadata and communication consent tracking.
- **Sales Pipeline Kanban & Opportunity Teams:** Move deals across stages with optimistic concurrency control (`version` field → `409 Conflict` on stale writes), multi-rep collaboration splits, and automatic stage-triggered tasks.
- **CSV Import & Deduplication Wizard (FastAPI):** Upload/paste CSV batches for normalization, duplicate candidate detection, validation error reporting, and explainable lead scoring before committing valid rows.
- **Workflow Automation Engine:** Configurable triggers, conditions, actions, deterministic idempotency keys, execution history, and `max_depth` safeguards against infinite automation loops.
- **Forecasting & Sales Intelligence (FastAPI):** Probability-weighted forecast, win rate, average deal size, and daily sales velocity with documented assumptions and Express fallback.
- **External Integrations & Consent Registry:** Email/calendar sandbox, telephony webhook mock, HMAC-SHA256-verified lead-capture webhook (`/api/v1/integrations/webhooks/lead-capture`), and opt-in/opt-out consent directory.
- **Grounded AI Copilot & HITL Agent Approvals:** Role- and tenant-scoped document retrieval with source citations, prompt-injection security guardrails, versioned prompts (`v1.0.0`, `v1.1.0`), user feedback, graceful degradation when AI is offline, and human approval checkpoints for discounts > 15%.
- **Admin & Audit Center (Admin Only):** User & RBAC matrix, immutable audit logs with correlation `requestId`, operational feature flags/kill switches, and AI latency/token telemetry.

---

## Architecture Overview

```text
Browser (5 Roles)
      │
      ▼
Next.js 15 Frontend (Port 3000) ──► Role-scoped Sidebar, Kanban, M2M, AI Copilot
      │
      ▼
Node.js + Express REST API (Port 4000) ──► Auth/JWT, RBAC (403), CRM CRUD,
      │                                     Automation Engine, HMAC Webhooks,
      ├───────────────────────┐             Audit Logs, OpenAPI 3.1 Spec
      ▼                       ▼
PostgreSQL + pgvector    Python 3.13 + FastAPI Intelligence Service (Port 8000)
(ACID SQLite local mode)  ├── CSV Normalization, Dedup & Lead Scoring
                          ├── Weighted Forecast & Sales Velocity Analytics
                          ├── Grounded RAG Q&A + Prompt-Injection Guardrails
                          ├── Bounded HITL Agent Workflow (Checkpoints)
                          └── MCP Tool Schemas & Golden Dataset Eval Harness
```

---

## Role-Based Visibility & Demo Accounts

| Role | Email | Password | Visible UI Modules |
|---|---|---|---|
| **CRM Admin** | `admin@clientsphere.io` | `Admin@123!` | **ALL** modules including Admin Console, Users/RBAC, Audit Logs, Feature Flags, AI Telemetry |
| **Sales Manager** | `manager@clientsphere.io` | `Manager@123!` | Overview, Leads, Contacts/Companies, Pipeline, Activities, Imports, Automation (View/Sim), Forecasting, AI Approvals *(No Admin / Integrations)* |
| **Sales Rep** | `rep@clientsphere.io` | `Rep@123!` | Overview, Own Leads, Contacts/Companies, Collaborating Deals, Activities, AI Copilot *(No Forecasting / Automation / Imports / Admin)* |
| **Marketing** | `marketing@clientsphere.io` | `Marketing@123!` | Overview, Leads, Contacts/Companies, Activities, Imports, Consent View, AI Copilot *(No Pipeline / Forecasting / Automation / Admin)* |
| **Support** | `support@clientsphere.io` | `Support@123!` | Overview, Contacts/Companies (Read-only), Activities, AI Q&A *(No Leads / Pipeline / Forecasting / Automation / Imports / Admin)* |

> **Security Note:** These are synthetic educational demo accounts only. Never commit real credentials or production secrets. Use `.env.example` as a template.

---

## Project Structure

```text
Clientsphere/
├── frontend/          # Next.js 15 App Router, React 19, TypeScript, Tailwind CSS (Port 3000)
├── backend/           # Node.js 22, Express, TypeScript REST API + DB migrations (Port 4000)
│   └── db/migrations/ # PostgreSQL + pgvector production SQL migrations (001–003)
├── intelligence/      # Python 3.13, FastAPI, Pydantic v2, pytest, AI/Agent service (Port 8000)
│   ├── prompts/       # Versioned prompt templates (v1.1.0)
│   └── sample_data/   # Versioned sample CSV dataset
├── docs/              # Two generated PDFs, Postman collection, Incident RCAs & generator
│   ├── PDF_1_Architecture_and_System_Design.pdf
│   ├── PDF_2_Workflows_Operations_and_Assessment_Handbook.pdf
│   ├── ClientSphere.postman_collection.json
│   ├── INCIDENT_RCA.md
│   └── generate_pdfs.py
├── .github/workflows/ # CI/CD pipeline with deterministic AI evaluation gate (>= 90%)
├── docker-compose.yml # Full stack: Postgres+pgvector, Redis, Worker, API, Intelligence, UI
├── CODEOWNERS         # Repository governance
└── .env.example       # Safe placeholder environment variables
```

---

## Quick Start (Local Development)

### Prerequisites
- **Node.js 22+** & npm
- **Python 3.11+** (tested on Python 3.13.1)

### 1. Start Python FastAPI Intelligence Service (`:8000`)
```bash
cd intelligence
pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### 2. Start Node.js Express Backend API (`:4000`)
```bash
cd backend
npm install
npm run build
npm start
```
*(Uses zero-setup built-in ACID `node:sqlite` locally. Set `DB_CLIENT=postgres` and `DATABASE_URL` in `.env` for PostgreSQL/Docker.)*

### 3. Start Next.js Frontend (`:3000`)
```bash
cd frontend
npm install
npm run dev
```
Open **`http://localhost:3000`** and click any quick-fill demo role button to explore role-scoped views!

---

## Docker Compose (Production-Like Stack)
```bash
cp .env.example .env
docker compose up --build
```
Includes **PostgreSQL 16 + pgvector**, **Redis 7**, **automation-worker**, **intelligence**, **backend**, and **frontend** with non-root users, health checks, and resource limits.

---

## Automated Tests & Quality Gates

```bash
# Backend API tests (8/8: health/ready, RBAC 403s, dedup 409, optimistic lock 409, M2M, HMAC webhook, AI fallback)
cd backend && npm test

# Python FastAPI tests (6/6: CSV dedup/validation/scoring, forecast math, prompt injection, HITL idempotency, AI eval gate)
cd intelligence && python -m pytest -v

# Frontend production build check
cd frontend && npm run build
```

---

## Documentation & Generated PDFs

- **PDF 1:** [`docs/PDF_1_Architecture_and_System_Design.pdf`](docs/PDF_1_Architecture_and_System_Design.pdf) — Full system architecture, ER schema, RBAC matrix, trade-offs, and REST API specification.
- **PDF 2:** [`docs/PDF_2_Workflows_Operations_and_Assessment_Handbook.pdf`](docs/PDF_2_Workflows_Operations_and_Assessment_Handbook.pdf) — End-to-end workflows, HITL agent state machine, formulas, incident RCAs, test evidence, and 15-assessment mapping.
- **OpenAPI 3.1 Spec:** `http://localhost:4000/api/v1/openapi.json`
- **Postman Collection:** [`docs/ClientSphere.postman_collection.json`](docs/ClientSphere.postman_collection.json)
- **Incident Simulation RCAs:** [`docs/INCIDENT_RCA.md`](docs/INCIDENT_RCA.md)

To regenerate both PDFs:
```bash
python docs/generate_pdfs.py
```

---

## Known Limitations & Design Notes
- Local execution defaults to `node:sqlite` and a deterministic `mock` AI provider so the entire stack and CI tests run reproducibly without paid API keys or Docker. Configure `OPENAI_COMPAT_*` and `DB_CLIENT=postgres` in `.env` for live cloud providers.
- Email, calendar, and telephony integrations are implemented as sandbox/webhook mocks for safe educational use.
