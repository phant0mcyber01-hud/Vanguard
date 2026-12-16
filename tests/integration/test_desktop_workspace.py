from pathlib import Path

from tests.integration.helpers import auth_headers, register_and_login


def test_desktop_workspace_local_scan_masked_file_reader_and_instant_sandbox(client):
    token = register_and_login(client, "studio@vanguard.dev", "StudioStrong123!")
    headers = auth_headers(token)

    repo_root = Path(__file__).resolve().parents[2]
    demo_dir = repo_root / "demo-project"

    # 1. Workspace presets & directory browser
    presets_res = client.get("/api/v1/workspace/presets", headers=headers)
    assert presets_res.status_code == 200
    assert len(presets_res.json()["data"]["presets"]) >= 1

    browse_res = client.get(f"/api/v1/workspace/browse?path={demo_dir}", headers=headers)
    assert browse_res.status_code == 200
    names = [e["name"] for e in browse_res.json()["data"]["entries"]]
    assert "app.py" in names

    # 2. Local folder deep scan (Python AST + SCA CVE + Dockerfile IaC + Secret Redaction)
    scan_res = client.post(
        "/api/v1/workspace/scan-local",
        headers=headers,
        json={"path": str(demo_dir), "project_name": "demo-desktop-audit"},
    )
    assert scan_res.status_code == 200
    scan_payload = scan_res.json()["data"]
    assert scan_payload["telemetry"]["files_scanned"] >= 3
    assert scan_payload["telemetry"]["ast_nodes_analyzed"] > 10
    assert scan_payload["scan"]["total_findings"] >= 5
    scan_id = scan_payload["scan"]["id"]

    # 3. Masked source file reader never leaks raw AWS key & blocks path traversal
    file_res = client.get(
        "/api/v1/workspace/file",
        params={"root_path": str(demo_dir), "file_path": "config.env.example"},
        headers=headers,
    )
    assert file_res.status_code == 200
    joined_lines = "\n".join(file_res.json()["data"]["lines"])
    assert "AKIAIOSFODNN7EXAMPLE" not in joined_lines
    assert "[REDACTED" in joined_lines

    traversal_res = client.get(
        "/api/v1/workspace/file",
        params={"root_path": str(demo_dir), "file_path": "../backend/app/main.py"},
        headers=headers,
    )
    assert traversal_res.status_code == 403

    # 4. Instant Live Code Sandbox audit
    raw_aws = "AKIA" + "IOSFODNN7EXAMPLE"
    sandbox_res = client.post(
        "/api/v1/workspace/instant-audit",
        headers=headers,
        json={
            "filename": "sandbox.py",
            "content": f'KEY = "{raw_aws}"\ndef run(x):\n    return eval(x)\n',
        },
    )
    assert sandbox_res.status_code == 200
    sb_data = sandbox_res.json()["data"]
    assert raw_aws not in sb_data["masked_preview"]
    assert len(sb_data["findings"]) >= 2

    # 5. Executive HTML report export
    html_rep = client.get(f"/api/v1/scans/{scan_id}/report?format=html", headers=headers)
    assert html_rep.status_code == 200
    assert "VANGUARD SECURITY AUDIT" in html_rep.json()["data"]["content"]["html"]
