from tests.integration.helpers import auth_headers, register_and_login, sample_findings_payload


def test_full_api_lifecycle_and_reports(client):
    token = register_and_login(client, "sec@vanguard.dev", "StrongPass123!")
    headers = auth_headers(token)

    # 1. Create & update project
    create_proj = client.post(
        "/api/v1/projects",
        headers=headers,
        json={
            "name": "Payments API",
            "description": "Core checkout microservice",
            "repository_name": "acme/payments-api",
            "branch": "main",
        },
    )
    assert create_proj.status_code == 201
    project = create_proj.json()["data"]
    project_id = project["id"]

    patch_proj = client.patch(
        f"/api/v1/projects/{project_id}",
        headers=headers,
        json={"description": "Updated description"},
    )
    assert patch_proj.status_code == 200
    assert patch_proj.json()["data"]["description"] == "Updated description"

    # 2. Create scan & upload normalized CLI results with Idempotency-Key
    scan_res = client.post(
        f"/api/v1/projects/{project_id}/scans",
        headers=headers,
        json={"commit_hash": "a1b2c3d4", "branch": "main"},
    )
    assert scan_res.status_code == 201
    scan_id = scan_res.json()["data"]["id"]

    submit_headers = {**headers, "Idempotency-Key": "idem-scan-001"}
    submit = client.post(
        f"/api/v1/scans/{scan_id}/results",
        headers=submit_headers,
        json=sample_findings_payload(),
    )
    assert submit.status_code == 200
    scan_data = submit.json()["data"]
    assert scan_data["status"] == "COMPLETED"
    assert scan_data["total_findings"] == 3
    assert scan_data["severity_counts"]["CRITICAL"] == 1
    assert scan_data["severity_counts"]["HIGH"] == 1
    assert scan_data["severity_counts"]["MEDIUM"] == 1

    # Idempotent replay succeeds without duplicating findings
    replay = client.post(
        f"/api/v1/scans/{scan_id}/results",
        headers=submit_headers,
        json=sample_findings_payload(),
    )
    assert replay.status_code == 200
    assert replay.json()["data"]["total_findings"] == 3

    # Different key against already finalized scan is rejected with 409 Conflict
    conflict = client.post(
        f"/api/v1/scans/{scan_id}/results",
        headers={**headers, "Idempotency-Key": "different-key"},
        json=sample_findings_payload(),
    )
    assert conflict.status_code == 409

    # 3. Filter & search findings
    crit_only = client.get(
        f"/api/v1/projects/{project_id}/findings?severity=CRITICAL",
        headers=headers,
    )
    assert crit_only.status_code == 200
    assert len(crit_only.json()["data"]) == 1
    finding_id = crit_only.json()["data"][0]["id"]

    by_tool = client.get(
        f"/api/v1/projects/{project_id}/findings?tool=trivy",
        headers=headers,
    )
    assert by_tool.status_code == 200
    assert len(by_tool.json()["data"]) == 1

    by_search = client.get(
        f"/api/v1/projects/{project_id}/findings?search=app/db.py",
        headers=headers,
    )
    assert by_search.status_code == 200
    assert len(by_search.json()["data"]) == 1

    # 4. Change finding status & verify status history
    patch_finding = client.patch(
        f"/api/v1/findings/{finding_id}",
        headers=headers,
        json={"status": "CONFIRMED", "comment": "Verified exploitable in staging"},
    )
    assert patch_finding.status_code == 200
    f_data = patch_finding.json()["data"]
    assert f_data["status"] == "CONFIRMED"
    assert len(f_data["status_history"]) == 1
    assert f_data["status_history"][0]["old_status"] == "OPEN"
    assert f_data["status_history"][0]["new_status"] == "CONFIRMED"

    # 5. Export JSON and SARIF 2.1.0 reports
    json_rep = client.get(f"/api/v1/scans/{scan_id}/report?format=json", headers=headers)
    assert json_rep.status_code == 200
    rep_content = json_rep.json()["data"]["content"]
    assert rep_content["platform"] == "Vanguard"
    assert rep_content["summary"]["total_findings"] == 3

    sarif_rep = client.get(f"/api/v1/scans/{scan_id}/report?format=sarif", headers=headers)
    assert sarif_rep.status_code == 200
    sarif = sarif_rep.json()["data"]["content"]
    assert sarif["version"] == "2.1.0"
    assert sarif["runs"][0]["tool"]["driver"]["name"] == "Vanguard"
    assert len(sarif["runs"][0]["results"]) == 3

    # 6. Dashboard summary
    dash = client.get("/api/v1/dashboard/summary", headers=headers)
    assert dash.status_code == 200
    assert dash.json()["data"]["total_projects"] == 1
    assert dash.json()["data"]["total_findings"] == 3

    # 6b. Delete individual scan cleans up findings & reports while preserving project
    del_scan = client.delete(f"/api/v1/scans/{scan_id}", headers=headers)
    assert del_scan.status_code == 200
    assert client.get(f"/api/v1/scans/{scan_id}", headers=headers).status_code == 404
    assert client.get(f"/api/v1/projects/{project_id}/findings", headers=headers).json()["data"] == []
    assert client.get(f"/api/v1/projects/{project_id}", headers=headers).status_code == 200

    # 7. Delete project cleans up cleanly
    deleted = client.delete(f"/api/v1/projects/{project_id}", headers=headers)
    assert deleted.status_code == 200
    assert client.get(f"/api/v1/projects/{project_id}", headers=headers).status_code == 404


def test_serious_auth_demo_disabled_and_latest_findings_deduplication(client):
    # 1. Demo login endpoint is disabled by default
    demo_res = client.post("/api/v1/auth/demo")
    assert demo_res.status_code == 403

    # 2. Weak password without digits/symbols is rejected on registration
    weak_reg = client.post(
        "/api/v1/auth/register",
        json={"email": "weak@vanguard.dev", "password": "onlyletters", "full_name": "Weak"},
    )
    assert weak_reg.status_code == 422

    # 3. Real account registration + password change
    token = register_and_login(client, "realuser@vanguard.dev", "StrongPass123!")
    headers = auth_headers(token)

    pw_change = client.post(
        "/api/v1/auth/change-password",
        headers=headers,
        json={"current_password": "StrongPass123!", "new_password": "UpdatedStrong456!"},
    )
    assert pw_change.status_code == 200
    assert (
        client.post(
            "/api/v1/auth/login",
            json={"email": "realuser@vanguard.dev", "password": "UpdatedStrong456!"},
        ).status_code
        == 200
    )

    # 4. Multiple scans on the same project deduplicate cleanly in latest_only findings
    proj = client.post(
        "/api/v1/projects",
        headers=headers,
        json={"name": "payments-core", "repository_name": "org/payments-core"},
    ).json()["data"]

    for idx in range(2):
        sc = client.post(
            f"/api/v1/projects/{proj['id']}/scans",
            headers=headers,
            json={"commit_hash": f"commit0{idx}"},
        ).json()["data"]
        payload = sample_findings_payload()
        payload["idempotency_key"] = f"dedup-{idx}"
        client.post(f"/api/v1/scans/{sc['id']}/results", headers=headers, json=payload)

    dash_data = client.get("/api/v1/dashboard/summary", headers=headers).json()["data"]
    assert dash_data["total_projects"] == 1
    assert dash_data["total_findings"] == 3
    latest_findings = client.get("/api/v1/findings", headers=headers)
    assert latest_findings.status_code == 200
    assert latest_findings.json()["meta"]["total"] == dash_data["total_findings"]

