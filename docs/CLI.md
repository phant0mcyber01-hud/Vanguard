# Vanguard CLI & Scanner Engine Guide

Both `vanguard` and `repoguard` entrypoints invoke the same CLI.

## Commands

### Authenticate

```bash
vanguard login --url http://localhost:8000 --email engineer@company.io
# Or authenticate with a pre-issued scoped CLI token:
vanguard login --url http://localhost:8000 --token vg_cli_...
```

Credentials are stored in `~/.vanguard/config.json` with `0600` permissions (or supplied via `VANGUARD_API_URL` and `VANGUARD_TOKEN` environment variables in CI).

### Check Local Analyzers

```bash
vanguard check-tools
```

### Run Local Scan

```bash
vanguard scan ./my-repo
vanguard scan ./my-repo --project-id <uuid> --tools semgrep,trivy,gitleaks
vanguard scan ./my-repo --no-upload --output-json report.json --output-sarif report.sarif.json
```

### List Projects, Inspect Status & Export Reports

```bash
vanguard projects
vanguard projects --create payments-api --repo org/payments-api
vanguard status
vanguard status <scan_id>
vanguard report <scan_id> --format sarif --output vanguard.sarif.json
```

## Extending With a New Analyzer

Implement `ScannerAdapter` in `cli/vanguard_cli/engine/base.py` and register it with `ScannerRegistry.register(YourAdapter())`.
