# Vanguard REST API Reference (`/api/v1`)

All responses use a unified envelope:

- **Success:** `{ "success": true, "data": ..., "meta": { "page": 1, "page_size": 20, "total": 42 } }`
- **Error:** `{ "success": false, "error": { "code": "ERROR_CODE", "message": "...", "details": null } }`

## Endpoints

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Public | Register a new user account |
| `POST` | `/api/v1/auth/login` | Public | Login (`client_type: "web"` -> JWT, `"cli"` -> scoped CLI token) |
| `POST` | `/api/v1/auth/logout` | Bearer | Revoke current JWT (`jti` blocklist) or CLI token |
| `GET` | `/api/v1/auth/me` | Bearer | Return current user, auth type, and scopes |
| `POST` | `/api/v1/auth/cli-tokens` | JWT | Issue a new scoped CLI token (`vg_cli_...`) |
| `GET` | `/api/v1/auth/cli-tokens` | JWT | List user's CLI tokens |
| `DELETE` | `/api/v1/auth/cli-tokens/{id}` | JWT | Revoke a CLI token |
| `POST` | `/api/v1/projects` | Bearer (`projects:write`) | Create project |
| `GET` | `/api/v1/projects` | Bearer (`projects:read`) | Paginated list of user projects |
| `GET` | `/api/v1/projects/{id}` | Bearer (`projects:read`) | Project metadata & posture summary |
| `PATCH` | `/api/v1/projects/{id}` | Bearer (`projects:write`) | Update project name/description/branch |
| `DELETE` | `/api/v1/projects/{id}` | Bearer (`projects:write`) | Delete project and cascade scans/findings |
| `POST` | `/api/v1/projects/{id}/scans` | Bearer (`scans:write`) | Create a new scan run |
| `GET` | `/api/v1/projects/{id}/scans` | Bearer (`scans:read`) | Paginated scan history for project |
| `POST` | `/api/v1/scans/{id}/results` | Bearer (`scans:write`) | Upload normalized results (supports `Idempotency-Key`, returns `409` on conflicting resubmit) |
| `GET` | `/api/v1/scans/{id}` | Bearer (`scans:read`) | Scan details, tool states, severity counts |
| `GET` | `/api/v1/scans/{id}/compare?with={id2}` | Bearer (`scans:read`) | Fingerprint diff: new, persisting, resolved, severity deltas |
| `GET` | `/api/v1/projects/{id}/findings` | Bearer (`projects:read`) | Filterable & paginated findings (`severity`, `tool`, `status`, `scan_id`, `search`) |
| `GET` | `/api/v1/findings/{id}` | Bearer (`projects:read`) | Finding details + `status_history` |
| `PATCH` | `/api/v1/findings/{id}` | Bearer (`scans:write`) | Update triage status (`OPEN`, `CONFIRMED`, `RESOLVED`, `IGNORED`) |
| `GET` | `/api/v1/scans/{id}/report?format=json\|sarif` | Bearer (`reports:read`) | Generate & record JSON or SARIF 2.1.0 report |
| `GET` | `/api/v1/dashboard/summary` | Bearer (`projects:read`) | Aggregated KPI summary & recent scans |
| `GET` | `/api/v1/health` | Public | API health probe |
