from app.core.logging import redact_log_message
from tests.integration.helpers import auth_headers, register_and_login, sample_findings_payload


def test_user_data_isolation_across_all_resources(client):
    token_a = register_and_login(client, "alice@vanguard.dev", "AliceStrong123!")
    token_b = register_and_login(client, "bob@vanguard.dev", "BobStrong123!")
    headers_a = auth_headers(token_a)
    headers_b = auth_headers(token_b)

    proj_a = client.post(
        "/api/v1/projects",
        headers=headers_a,
        json={"name": "Alice Secret Repo", "repository_name": "alice/secret-repo"},
    ).json()["data"]
    scan_a = client.post(f"/api/v1/projects/{proj_a['id']}/scans", headers=headers_a, json={}).json()["data"]
    client.post(f"/api/v1/scans/{scan_a['id']}/results", headers=headers_a, json=sample_findings_payload())
    findings_a = client.get(f"/api/v1/projects/{proj_a['id']}/findings", headers=headers_a).json()["data"]
    finding_id = findings_a[0]["id"]

    # Bob cannot see or mutate ANY of Alice's resources
    assert client.get("/api/v1/projects", headers=headers_b).json()["data"] == []
    assert client.get(f"/api/v1/projects/{proj_a['id']}", headers=headers_b).status_code == 404
    assert client.delete(f"/api/v1/projects/{proj_a['id']}", headers=headers_b).status_code == 404
    assert client.post(f"/api/v1/projects/{proj_a['id']}/scans", headers=headers_b, json={}).status_code == 404
    assert client.get(f"/api/v1/scans/{scan_a['id']}", headers=headers_b).status_code == 404
    assert client.delete(f"/api/v1/scans/{scan_a['id']}", headers=headers_b).status_code == 404
    assert client.get(f"/api/v1/scans/{scan_a['id']}/report?format=json", headers=headers_b).status_code == 404
    assert client.get(f"/api/v1/findings/{finding_id}", headers=headers_b).status_code == 404
    assert (
        client.patch(f"/api/v1/findings/{finding_id}", headers=headers_b, json={"status": "IGNORED"}).status_code
        == 404
    )


def test_jwt_logout_revocation_and_scoped_cli_tokens(client):
    token = register_and_login(client, "ops@vanguard.dev", "OpsStrong123!")
    headers = auth_headers(token)

    # Create a read-only CLI token
    cli_resp = client.post(
        "/api/v1/auth/cli-tokens",
        headers=headers,
        json={"name": "CI Read-Only", "scopes": ["projects:read", "scans:read"]},
    )
    assert cli_resp.status_code == 201
    cli_token_data = cli_resp.json()["data"]
    raw_cli_token = cli_token_data["token"]
    assert raw_cli_token.startswith("vg_cli_")

    cli_headers = auth_headers(raw_cli_token)
    assert client.get("/api/v1/projects", headers=cli_headers).status_code == 200

    # CLI token without projects:write scope is forbidden from creating a project
    forbidden = client.post(
        "/api/v1/projects",
        headers=cli_headers,
        json={"name": "Blocked", "repository_name": "acme/blocked"},
    )
    assert forbidden.status_code == 403

    # CLI token cannot mint another CLI token
    assert (
        client.post("/api/v1/auth/cli-tokens", headers=cli_headers, json={"name": "Nested"}).status_code
        == 403
    )

    # Revoke CLI token via web session
    assert client.delete(f"/api/v1/auth/cli-tokens/{cli_token_data['id']}", headers=headers).status_code == 200
    assert client.get("/api/v1/projects", headers=cli_headers).status_code == 401

    # Logout revokes the web JWT immediately
    assert client.post("/api/v1/auth/logout", headers=headers).status_code == 200
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401


def test_server_side_secret_masking_and_log_redaction(client):
    token = register_and_login(client, "mask@vanguard.dev", "MaskStrong123!")
    headers = auth_headers(token)

    proj = client.post(
        "/api/v1/projects",
        headers=headers,
        json={"name": "Secret Defense", "repository_name": "acme/secret-defense"},
    ).json()["data"]
    scan = client.post(f"/api/v1/projects/{proj['id']}/scans", headers=headers, json={}).json()["data"]

    leaked_aws = "AKIA" + "IOSFODNN7EXAMPLE"
    leaked_gh = "ghp_" + "Z9Y8X7W6V5U4T3S2R1Q0P9O8N7"

    client.post(
        f"/api/v1/scans/{scan['id']}/results",
        headers=headers,
        json={
            "tools": [
                {
                    "tool_name": "gitleaks",
                    "status": "FAILED",
                    "error_message": f"Failed near {leaked_aws}",
                },
                {"tool_name": "semgrep", "status": "COMPLETED"},
            ],
            "findings": [
                {
                    "tool": "gitleaks",
                    "rule_id": "aws-key",
                    "title": f"Found {leaked_aws}",
                    "description": f"Token {leaked_gh} leaked in file",
                    "raw_severity": "CRITICAL",
                    "file_path": ".env",
                    "line_start": 3,
                }
            ],
        },
    )

    findings = client.get(f"/api/v1/projects/{proj['id']}/findings", headers=headers).json()["data"]
    assert len(findings) == 1
    assert leaked_aws not in findings[0]["title"]
    assert leaked_gh not in findings[0]["description"]

    scan_info = client.get(f"/api/v1/scans/{scan['id']}", headers=headers).json()["data"]
    assert scan_info["status"] == "PARTIAL"
    for t in scan_info["tools"]:
        if t["error_message"]:
            assert leaked_aws not in t["error_message"]

    # Log redaction filter test
    redacted_log = redact_log_message(f"Authorization: Bearer eyJabc.def.ghi token={leaked_aws}")
    assert "eyJabc.def.ghi" not in redacted_log
    assert leaked_aws not in redacted_log
