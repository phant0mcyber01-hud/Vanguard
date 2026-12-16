"""HTTP API Client for communicating with the Vanguard Backend."""
from typing import Any

import httpx


class ApiClientError(RuntimeError):
    def __init__(self, message: str, status_code: int | None = None) -> None:
        self.status_code = status_code
        super().__init__(message)


class VanguardApiClient:
    def __init__(self, api_url: str, token: str | None = None, timeout: float = 30.0) -> None:
        self.api_url = api_url.rstrip("/")
        self.token = token
        self.timeout = timeout

    def _headers(self, extra: dict[str, str] | None = None) -> dict[str, str]:
        headers = {"Accept": "application/json", "Content-Type": "application/json"}
        if self.token:
            headers["Authorization"] = f"Bearer {self.token}"
        if extra:
            headers.update(extra)
        return headers

    def _request(
        self,
        method: str,
        path: str,
        json_body: dict[str, Any] | None = None,
        params: dict[str, Any] | None = None,
        extra_headers: dict[str, str] | None = None,
    ) -> dict[str, Any]:
        url = f"{self.api_url}{path}"
        try:
            with httpx.Client(timeout=self.timeout) as client:
                resp = client.request(
                    method,
                    url,
                    json=json_body,
                    params=params,
                    headers=self._headers(extra_headers),
                )
        except httpx.HTTPError as exc:
            raise ApiClientError(f"Network error reaching Vanguard API ({url}): {exc}") from exc

        try:
            payload = resp.json()
        except ValueError as exc:
            raise ApiClientError(f"Invalid JSON from server (HTTP {resp.status_code})", resp.status_code) from exc

        if resp.status_code >= 400 or not payload.get("success", False):
            err = payload.get("error") or {}
            msg = err.get("message") or f"Request failed with status {resp.status_code}"
            raise ApiClientError(msg, status_code=resp.status_code)

        return payload

    def login_cli(self, email: str, password: str, token_name: str = "Vanguard CLI") -> dict[str, Any]:
        return self._request(
            "POST",
            "/api/v1/auth/login",
            json_body={
                "email": email,
                "password": password,
                "client_type": "cli",
                "token_name": token_name,
            },
        )["data"]

    def me(self) -> dict[str, Any]:
        return self._request("GET", "/api/v1/auth/me")["data"]

    def list_projects(self) -> list[dict[str, Any]]:
        return self._request("GET", "/api/v1/projects", params={"page": 1, "page_size": 100})["data"]

    def create_project(
        self,
        name: str,
        repository_name: str,
        description: str = "",
        branch: str | None = None,
        commit_hash: str | None = None,
    ) -> dict[str, Any]:
        return self._request(
            "POST",
            "/api/v1/projects",
            json_body={
                "name": name,
                "description": description,
                "repository_name": repository_name,
                "branch": branch,
                "commit_hash": commit_hash,
            },
        )["data"]

    def create_scan(
        self,
        project_id: str,
        commit_hash: str | None = None,
        branch: str | None = None,
        tools: list[str] | None = None,
    ) -> dict[str, Any]:
        return self._request(
            "POST",
            f"/api/v1/projects/{project_id}/scans",
            json_body={
                "commit_hash": commit_hash,
                "branch": branch,
                "tools": tools or ["semgrep", "trivy", "gitleaks"],
            },
        )["data"]

    def submit_scan_results(
        self,
        scan_id: str,
        results_payload: dict[str, Any],
        idempotency_key: str,
    ) -> dict[str, Any]:
        return self._request(
            "POST",
            f"/api/v1/scans/{scan_id}/results",
            json_body=results_payload,
            extra_headers={"Idempotency-Key": idempotency_key},
        )["data"]

    def get_scan(self, scan_id: str) -> dict[str, Any]:
        return self._request("GET", f"/api/v1/scans/{scan_id}")["data"]

    def list_scans(self, limit: int = 10) -> list[dict[str, Any]]:
        return self._request("GET", "/api/v1/scans", params={"page": 1, "page_size": limit})["data"]

    def export_report(self, scan_id: str, report_format: str = "json") -> dict[str, Any]:
        return self._request(
            "GET",
            f"/api/v1/scans/{scan_id}/report",
            params={"format": report_format},
        )["data"]
