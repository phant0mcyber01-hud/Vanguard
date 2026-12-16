# Vanguard Security Architecture

## Authentication & Authorization

- **Password Storage:** `bcrypt` (cost factor 12) salted hashes. Plaintext passwords are never logged or returned.
- **Web Sessions:** Short-lived HS256 JWT tokens (`JWT_EXPIRE_MINUTES=60`) with unique `jti` claims; `POST /api/v1/auth/logout` persists the `jti` in `revoked_tokens` for immediate invalidation.
- **Scoped CLI Tokens:** Separate opaque `vg_cli_...` tokens stored exclusively as SHA-256 hashes in `cli_tokens`, constrained by explicit permission scopes (`projects:read`, `scans:write`, `reports:read`, etc.) and expiration timestamps. CLI tokens cannot mint new CLI tokens.
- **Strict Tenant Isolation:** Every database query joins back to `projects.user_id == auth.user.id`, preventing IDOR across projects, scans, findings, status history, comparisons, and reports.

## Data & Secret Protection

- **Zero Source Code Upload:** Local CLI executes scanners on the developer's machine and uploads only normalized JSON findings.
- **Double-Layer Secret Masking:** Gitleaks `Secret` and `Match` fields are scrubbed locally by `vanguard_cli.normalization.masker` before serialization; the backend applies `app.services.normalization_service.mask_secrets` again as defense-in-depth before persistence.
- **Secret-Free Fingerprinting:** SHA-256 fingerprints hash only normalized `(tool, rule_id, relative_file_path, line_start, masked_title)`.
- **Redacted Structured Logging:** `RedactingJsonFormatter` strips Bearer tokens, `vg_cli_` tokens, passwords, AWS keys, and GitHub tokens from all backend logs.
- **Temporary File Cleanup:** Gitleaks temporary report files are deleted inside `finally:` blocks regardless of execution outcome.

## Execution & Infrastructure Protection

- **No Shell Execution:** All external tools run via `subprocess.run(argv, shell=False, timeout=...)` with sanitized environment variables.
- **No Arbitrary Repository Code Execution:** Vanguard never runs hooks, Makefiles, or scripts from scanned repositories.
- **Request Size & Replay Protections:** Request bodies are capped (`MAX_REQUEST_BODY_BYTES=10MB`), and `POST /api/v1/scans/{id}/results` enforces `Idempotency-Key` protection against conflicting resubmissions (`409 Conflict`).
- **Container Hardening:** Backend Docker images run as a non-root `vanguard` user with CPU and memory limits configured in `docker-compose.yml`.
