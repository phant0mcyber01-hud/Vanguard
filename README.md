# Vanguard — Application Security & DevSecOps Platform

**Vanguard** is an automated application security platform that orchestrates independent static analysis (**Semgrep**), dependency & IaC scanning (**Trivy**), and secret detection (**Gitleaks**) locally via CLI, masks sensitive values before transmission, normalizes findings into a unified schema, and provides a centralized Security Operations Dashboard for triage, scan history comparison, and JSON / SARIF 2.1.0 reporting.

> **Zero Source Upload Architecture:** Source code stays on the developer's machine. Only normalized metadata, masked descriptions, and secret-free SHA-256 fingerprints are transmitted to the Vanguard server.

---

## Key Capabilities

- **Scanner Engine (`cli/vanguard_cli/engine/`)**: Modular adapter architecture (`SemgrepAdapter`, `TrivyAdapter`, `GitleaksAdapter`) with fault isolation (`COMPLETED`, `PARTIAL`, `FAILED`), strict `shell=False` subprocess execution, timeout enforcement, and an extensible `ScannerRegistry`.
- **Normalization & Secret Masking (`cli/vanguard_cli/normalization/`)**: Unified finding schema, raw vs. normalized severity mapping (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`, `INFO`, `UNKNOWN`), deterministic secret-free SHA-256 fingerprints, and local + server-side defense-in-depth secret redaction.
- **Backend REST API (`backend/`)**: FastAPI + SQLAlchemy 2.0 + Alembic + PostgreSQL + Redis/Celery, bcrypt password hashing, revocable short-lived JWT web sessions, SHA-256-hashed scoped CLI tokens (`vg_cli_...`), idempotent result ingestion, and strict multi-tenant user isolation.
- **Finding Management & Scan Comparison**: Filter by severity/tool/status/search, triage statuses (`OPEN`, `CONFIRMED`, `RESOLVED`, `IGNORED`) with full audit `finding_status_history`, and fingerprint-based diffing across any two scans (`new`, `persisting`, `resolved`, and `severity_delta`).
- **Report Generator**: Native **JSON** and **SARIF 2.1.0** report exports.
- **Security Operations Web Console (`frontend/`)**: Dark engineering UI built with React, TypeScript, Vite, and Tailwind CSS featuring the official Vanguard vector brand identity.

---

## Quick Start (Docker Compose)

```bash
cp .env.example .env
docker compose up --build -d
```

Services started:
- **Web Console:** http://localhost:3000
- **Backend API & Swagger Docs:** http://localhost:8000/docs
- **PostgreSQL:** `localhost:5432`
- **Redis:** `localhost:6379`

---

## Local Development Setup

### 1. Backend API & CLI

```bash
python -m venv .venv
# Windows:
.venv\Scripts\activate
# Linux/macOS:
source .venv/bin/activate

pip install -r backend/requirements.txt
pip install -e cli

# Optional: seed realistic demo projects, scans, and findings
python scripts/seed_demo.py

# Start Backend API (uses SQLite locally unless DATABASE_URL points to Postgres)
cd backend
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend Console

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 (Vite proxies `/api` requests to `http://127.0.0.1:8000`).

### 3. CLI Usage

Both `vanguard` and `repoguard` commands are registered:

```bash
# Authenticate using a scoped CLI token
vanguard login --url http://localhost:8000 --email demo@vanguard.security

# Verify local analyzers (semgrep, trivy, gitleaks)
vanguard check-tools

# Scan the included demo project
vanguard scan ./demo-project

# Check scan status and export SARIF 2.1.0
vanguard status
vanguard report <scan_id> --format sarif --output vanguard.sarif.json
```

---

## Running Automated Tests

```bash
pytest
```

Test coverage includes:
- `tests/unit/` — Severity normalization, secret masking, deterministic fingerprinting, Semgrep/Trivy/Gitleaks parsers, malformed output handling, and custom adapter registration.
- `tests/integration/` — Full REST lifecycle, idempotent result ingestion & 409 duplicate guard, finding filters, status history, JSON & SARIF 2.1.0 reports, and two-scan diff comparison.
- `tests/security/` — Cross-user data isolation, JWT logout revocation, scoped CLI token permissions/revocation, server-side secret redaction, and log redaction.
- `tests/cli/` — Scanner Engine `COMPLETED` / `PARTIAL` / `FAILED` states, missing/crashing analyzers, and `shell=False` enforcement.

---

## Technical Documentation

- [Architecture Overview](docs/ARCHITECTURE.md)
- [REST API Reference](docs/API.md)
- [CLI & Scanner Engine Guide](docs/CLI.md)
- [Security Model & Controls](docs/SECURITY.md)
