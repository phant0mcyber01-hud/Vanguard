# Security Policy

## Core Security Guarantees of Vanguard

Vanguard is an Application Security & DevSecOps platform built under a strict **Zero-Source-Upload** security model:

1. **Zero Source Code Transmission:** Repositories are scanned locally by `vanguard` CLI. Only normalized metadata and line coordinates are uploaded.
2. **Double-Layer Secret Redaction:** Raw secret values (`Secret`, `Match`, AWS keys, GitHub/GitLab/Slack tokens, JWTs, PEM private keys, and DB connection strings) are scrubbed locally in `vanguard_cli.normalization.masker` before serialization and scrubbed a second time on the backend (`app.services.normalization_service.mask_secrets`) prior to database persistence.
3. **Secret-Free Fingerprinting:** Deterministic SHA-256 finding fingerprints never incorporate raw secret material.
4. **No Shell Interpretation (`shell=False`):** All external analyzers (`semgrep`, `trivy`, `gitleaks`, `git`) execute via `subprocess.run(argv, shell=False)` with sanitized environments and strict per-tool timeouts.
5. **Scoped CLI Tokens & Revocable Sessions:** Web sessions use short-lived JWTs with `jti` revocation (`POST /api/v1/auth/logout`). CLI clients use separate SHA-256-hashed `vg_cli_...` tokens restricted by explicit permission scopes.

## Supported Versions

| Version | Supported |
|---|---|
| `1.0.x` | Yes |

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for suspected security vulnerabilities in Vanguard itself.

Instead, report security findings privately via GitHub's **Report a vulnerability** advisory tab on this repository (or contact the maintainer directly via the profile listed on [`@phant0mcyber01-hud`](https://github.com/phant0mcyber01-hud)), including:

- Affected component (`backend/`, `cli/`, `frontend/`, or `docker-compose.yml`)
- Reproduction steps or proof-of-concept payload
- Impact assessment

We aim to acknowledge reports within **48 hours** and ship validated fixes promptly.
