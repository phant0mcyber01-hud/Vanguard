def register_and_login(client, email: str, password: str) -> str:
    reg = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": password, "full_name": "Test Engineer"},
    )
    assert reg.status_code == 201
    return reg.json()["data"]["access_token"]


def auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def sample_findings_payload():
    return {
        "commit_hash": "a1b2c3d4",
        "branch": "main",
        "tools": [
            {"tool_name": "semgrep", "tool_version": "1.95.0", "status": "COMPLETED", "duration_ms": 420},
            {"tool_name": "trivy", "tool_version": "0.57.0", "status": "COMPLETED", "duration_ms": 510},
            {"tool_name": "gitleaks", "tool_version": "8.21.0", "status": "COMPLETED", "duration_ms": 180},
        ],
        "findings": [
            {
                "tool": "semgrep",
                "rule_id": "python.sqli",
                "title": "SQL Injection via string formatting",
                "description": "User input concatenated directly into SQL query.",
                "severity": "HIGH",
                "raw_severity": "ERROR",
                "file_path": "app/db.py",
                "line_start": 42,
                "line_end": 44,
                "recommendation": "Use parameterized queries.",
            },
            {
                "tool": "trivy",
                "rule_id": "DS002",
                "title": "Dockerfile runs as root user",
                "description": "Container runs with root privileges.",
                "severity": "MEDIUM",
                "raw_severity": "MEDIUM",
                "file_path": "Dockerfile",
                "line_start": 1,
                "line_end": 10,
                "recommendation": "Add USER appuser.",
            },
            {
                "tool": "gitleaks",
                "rule_id": "aws-access-token",
                "title": "Hardcoded AWS Access Key",
                "description": "Secret material redacted locally before transmission.",
                "severity": "CRITICAL",
                "raw_severity": "CRITICAL",
                "file_path": "config/settings.py",
                "line_start": 9,
                "line_end": 9,
                "recommendation": "Rotate credential immediately.",
            },
        ],
    }
