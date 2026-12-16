from tests.integration.helpers import auth_headers, register_and_login, sample_findings_payload


def test_scan_comparison_detects_new_persisting_and_resolved(client):
    token = register_and_login(client, "diff@vanguard.dev", "StrongPass123!")
    headers = auth_headers(token)

    proj = client.post(
        "/api/v1/projects",
        headers=headers,
        json={"name": "Diff Service", "repository_name": "acme/diff-service"},
    ).json()["data"]
    project_id = proj["id"]

    # Scan 1: 3 findings (semgrep sqli, trivy DS002, gitleaks aws)
    s1 = client.post(f"/api/v1/projects/{project_id}/scans", headers=headers, json={"commit_hash": "1111111"}).json()["data"]
    client.post(f"/api/v1/scans/{s1['id']}/results", headers=headers, json=sample_findings_payload())

    # Scan 2: gitleaks aws resolved, semgrep sqli persists, trivy DS002 persists, NEW semgrep eval added
    payload_2 = sample_findings_payload()
    payload_2["commit_hash"] = "2222222"
    payload_2["findings"] = [
        payload_2["findings"][0],
        payload_2["findings"][1],
        {
            "tool": "semgrep",
            "rule_id": "python.eval",
            "title": "Use of eval() detected",
            "description": "Dynamic code execution risk.",
            "severity": "HIGH",
            "raw_severity": "ERROR",
            "file_path": "app/calc.py",
            "line_start": 12,
            "line_end": 12,
            "recommendation": "Use ast.literal_eval.",
        },
    ]
    s2 = client.post(f"/api/v1/projects/{project_id}/scans", headers=headers, json={"commit_hash": "2222222"}).json()["data"]
    client.post(f"/api/v1/scans/{s2['id']}/results", headers=headers, json=payload_2)

    diff_resp = client.get(f"/api/v1/scans/{s1['id']}/compare?with={s2['id']}", headers=headers)
    assert diff_resp.status_code == 200
    diff = diff_resp.json()["data"]

    assert diff["summary"]["new_count"] == 1
    assert diff["summary"]["persisting_count"] == 2
    assert diff["summary"]["resolved_count"] == 1
    assert diff["summary"]["net_change"] == 0
    assert diff["new_findings"][0]["rule_id"] == "python.eval"
    assert diff["resolved_findings"][0]["rule_id"] == "aws-access-token"
    assert diff["severity_delta"]["CRITICAL"] == -1
    assert diff["severity_delta"]["HIGH"] == 1
