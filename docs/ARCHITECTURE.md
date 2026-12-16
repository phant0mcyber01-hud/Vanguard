# Vanguard Architecture

## High-Level Components

```
+------------------------------------------+        HTTPS (JSON, Masked)        +-------------------------------------+
| Developer Workstation / CI Runner        |  ------------------------------->  | Vanguard Backend (FastAPI)          |
|                                          |     Bearer vg_cli_... (Scoped)     |  - Auth (JWT + CLI Tokens)          |
|  vanguard CLI                            |                                    |  - Project & Scan Services          |
|   ├── ScannerEngine (Fault-Isolated)     |                                    |  - Defense-in-Depth Masking         |
|   │    ├── SemgrepAdapter (SAST)         |                                    |  - Comparison & Report Services     |
|   │    ├── TrivyAdapter (SCA & IaC)      |                                    +--------+------------------+---------+
|   │    └── GitleaksAdapter (Secrets)     |                                             |                  |
|   ├── Local Secret Masker                |                                             v                  v
|   └── Normalization & Fingerprint Engine |                                    +---------------+   +---------------+
+------------------------------------------+                                    | PostgreSQL 16 |   | Redis + Celery|
                                                                                | (Alembic)     |   | Async Workers |
+------------------------------------------+        HTTPS (Bearer JWT)          +---------------+   +---------------+
| Vanguard Web Console (React + Vite)      |  ------------------------------->  Backend /api/v1
+------------------------------------------+
```

## Layer Separation

1. **API Layer (`backend/app/api/v1/`)**: HTTP routing, request parsing, response envelopes, scope checks. No raw SQL or business rules.
2. **Service Layer (`backend/app/services/`)**: Domain logic for authentication, projects, scans, findings, comparisons, defense-in-depth normalization, dashboard KPIs, and report generation.
3. **Persistence Layer (`backend/app/models/` + `backend/alembic/`)**: SQLAlchemy 2.0 ORM models with UUID keys, cascading foreign keys, composite indexes, and Alembic migrations.
4. **Scanner Engine (`cli/vanguard_cli/engine/`)**: Abstract `ScannerAdapter` contract + `ScannerRegistry`. Adding a new analyzer requires only implementing `ScannerAdapter` and registering it — zero edits to the core coordinator.

## Scan Lifecycle States

| State | Meaning |
|---|---|
| `PENDING` | Scan initialized, awaiting analyzer execution |
| `RUNNING` | Scan currently executing locally |
| `COMPLETED` | All selected analyzers finished without error |
| `PARTIAL` | At least one analyzer succeeded while one or more failed/were unavailable |
| `FAILED` | All selected analyzers failed or could not start |
