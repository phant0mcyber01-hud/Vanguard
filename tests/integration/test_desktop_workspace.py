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


def test_apply_workspace_patch_to_disk_and_guards(client, tmp_path):
    token = register_and_login(client, "patcher@vanguard.dev", "PatchStrong123!")
    headers = auth_headers(token)

    sample = tmp_path / "service.py"
    sample.write_text(
        "import subprocess\n\ndef run(cmd):\n    return subprocess.run(cmd, shell=True)\n",
        encoding="utf-8",
    )

    # Path traversal blocked
    traversal = client.post(
        "/api/v1/workspace/apply-patch",
        headers=headers,
        json={
            "root_path": str(tmp_path),
            "file_path": "../outside.py",
            "line_number": 1,
            "replacement": "x = 1",
        },
    )
    assert traversal.status_code == 403

    # Redacted placeholder blocked
    redacted = client.post(
        "/api/v1/workspace/apply-patch",
        headers=headers,
        json={
            "root_path": str(tmp_path),
            "file_path": "service.py",
            "line_number": 4,
            "replacement": "KEY = '[REDACTED_AWS_KEY]'",
        },
    )
    assert redacted.status_code == 400

    # Valid patch fixes finding and preserves indentation
    patched = client.post(
        "/api/v1/workspace/apply-patch",
        headers=headers,
        json={
            "root_path": str(tmp_path),
            "file_path": "service.py",
            "line_number": 4,
            "replacement": "return subprocess.run(cmd.split(), shell=False)",
        },
    )
    assert patched.status_code == 200
    data = patched.json()["data"]
    assert data["lines"][3] == "    return subprocess.run(cmd.split(), shell=False)"
    assert not any(f["rule_id"] == "python-ast-subprocess-shell" for f in data["findings"])


def test_git_repository_url_validation_and_ssrf_protection(client):
    from app.api.v1.workspace import _normalize_git_target

    clone_url, display, short, slug, branch = _normalize_git_target(
        "phant0mcyber01-hud/Vanguard", None
    )
    assert clone_url == "https://github.com/phant0mcyber01-hud/Vanguard.git"
    assert display == "github.com/phant0mcyber01-hud/Vanguard"
    assert short == "Vanguard"
    assert branch is None

    _, display_gl, _, _, extracted_branch = _normalize_git_target(
        "https://gitlab.com/acme/sec-api/tree/develop", None
    )
    assert display_gl == "gitlab.com/acme/sec-api"
    assert extracted_branch == "develop"

    token = register_and_login(client, "gitsec@vanguard.dev", "GitSecStrong123!")
    headers = auth_headers(token)

    for unsafe_url in [
        "file:///etc/passwd",
        "ssh://git@github.com/org/repo.git",
        "https://127.0.0.1/org/repo.git",
        "https://localhost/org/repo.git",
        "https://192.168.1.10/org/repo.git",
        "--upload-pack=evil",
        "https://user:secret@github.com/org/repo.git",
    ]:
        res = client.post(
            "/api/v1/workspace/scan-git",
            headers=headers,
            json={"repo_url": unsafe_url},
        )
        assert res.status_code == 400
