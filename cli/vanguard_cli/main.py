"""Vanguard CLI entrypoint (commands: login, projects, scan, status, report, check-tools)."""
import json
from pathlib import Path

import typer
from rich.console import Console
from rich.panel import Panel
from rich.table import Table

from vanguard_cli.client import ApiClientError, VanguardApiClient
from vanguard_cli.config import CliConfig, load_config, save_config
from vanguard_cli.engine.coordinator import ScannerEngine
from vanguard_cli.git_utils import detect_git_metadata
from vanguard_cli.reports.formatter import format_local_json_report, format_local_sarif_report

app = typer.Typer(
    name="vanguard",
    help="Vanguard DevSecOps CLI — Automated local security scanning and findings submission.",
    no_args_is_help=True,
)
console = Console()


def _require_client() -> tuple[CliConfig, VanguardApiClient]:
    cfg = load_config()
    if not cfg.token:
        console.print("[bold red]Not authenticated.[/bold red] Run [cyan]vanguard login[/cyan] first.")
        raise typer.Exit(code=1)
    return cfg, VanguardApiClient(cfg.api_url, token=cfg.token)


@app.command()
def login(
    api_url: str = typer.Option("http://localhost:8000", "--url", help="Vanguard API base URL"),
    email: str | None = typer.Option(None, "--email", "-e", help="Account email"),
    password: str | None = typer.Option(None, "--password", "-p", help="Account password"),
    token: str | None = typer.Option(None, "--token", "-t", help="Existing scoped CLI token (vg_cli_...)"),
    token_name: str = typer.Option("Vanguard Local CLI", "--token-name", help="Label for issued CLI token"),
) -> None:
    """Authenticate the local CLI with a scoped Vanguard CLI token."""
    base_url = api_url.rstrip("/")

    if token:
        client = VanguardApiClient(base_url, token=token.strip())
        try:
            me_data = client.me()
        except ApiClientError as exc:
            console.print(f"[bold red]Authentication failed:[/bold red] {exc}")
            raise typer.Exit(code=1)
        user_email = me_data["user"]["email"]
        save_config(CliConfig(api_url=base_url, token=token.strip(), email=user_email))
        console.print(f"[bold green]Authenticated[/bold green] as [cyan]{user_email}[/cyan] via CLI token.")
        return

    user_email = email or typer.prompt("Email")
    user_password = password or typer.prompt("Password", hide_input=True)

    client = VanguardApiClient(base_url)
    try:
        auth_data = client.login_cli(email=user_email, password=user_password, token_name=token_name)
    except ApiClientError as exc:
        console.print(f"[bold red]Login failed:[/bold red] {exc}")
        raise typer.Exit(code=1)

    save_config(
        CliConfig(
            api_url=base_url,
            token=auth_data["access_token"],
            email=auth_data["user"]["email"],
        )
    )
    scopes = ", ".join(auth_data.get("scopes") or [])
    console.print(
        Panel.fit(
            f"[bold green]Logged in as {auth_data['user']['email']}[/bold green]\n"
            f"API: [cyan]{base_url}[/cyan]\n"
            f"Scoped CLI token stored securely in [dim]~/.vanguard/config.json[/dim]\n"
            f"Scopes: [yellow]{scopes}[/yellow]",
            title="Vanguard CLI",
            border_style="#F05032",
        )
    )


@app.command("check-tools")
def check_tools() -> None:
    """Verify availability and versions of local security analyzers."""
    engine = ScannerEngine()
    statuses = engine.check_tools()
    table = Table(title="Vanguard Local Analyzers", header_style="bold")
    table.add_column("Analyzer", style="cyan")
    table.add_column("Binary")
    table.add_column("Status")
    table.add_column("Version", style="dim")

    for st in statuses:
        badge = "[bold green]AVAILABLE[/bold green]" if st["available"] else "[bold red]MISSING[/bold red]"
        table.add_row(st["name"], st["binary"], badge, st["version"] or "—")
    console.print(table)


@app.command()
def projects(
    create_name: str | None = typer.Option(None, "--create", help="Create a new project with this name"),
    repo: str | None = typer.Option(None, "--repo", help="Repository name when creating a project"),
    description: str = typer.Option("", "--description", help="Project description"),
) -> None:
    """List your Vanguard projects (or create one with --create)."""
    _cfg, client = _require_client()
    try:
        if create_name:
            proj = client.create_project(
                name=create_name,
                repository_name=repo or create_name,
                description=description,
            )
            console.print(f"[bold green]Created project:[/bold green] {proj['name']} ([cyan]{proj['id']}[/cyan])")
            return

        items = client.list_projects()
    except ApiClientError as exc:
        console.print(f"[bold red]API Error:[/bold red] {exc}")
        raise typer.Exit(code=1)

    if not items:
        console.print("[yellow]No projects found.[/yellow] Create one with `vanguard projects --create my-app`.")
        return

    table = Table(title="Vanguard Projects", header_style="bold")
    table.add_column("ID", style="dim")
    table.add_column("Name", style="bold white")
    table.add_column("Repository", style="cyan")
    table.add_column("Scans", justify="right")
    table.add_column("Open Findings", justify="right")
    table.add_column("Last Status")

    for p in items:
        table.add_row(
            p["id"],
            p["name"],
            p["repository_name"],
            str(p.get("scans_count", 0)),
            str(p.get("open_findings_count", 0)),
            p.get("last_scan_status") or "—",
        )
    console.print(table)


@app.command()
def scan(
    path: Path = typer.Argument(..., help="Local directory path to scan"),
    project_id: str | None = typer.Option(None, "--project-id", "-p", help="Target Vanguard Project UUID"),
    project_name: str | None = typer.Option(None, "--project-name", help="Auto-match or create project by name"),
    tools: str | None = typer.Option(None, "--tools", help="Comma-separated analyzers (semgrep,trivy,gitleaks)"),
    timeout: int = typer.Option(180, "--timeout", help="Per-tool timeout in seconds"),
    no_upload: bool = typer.Option(False, "--no-upload", help="Run locally without uploading to server"),
    output_json: Path | None = typer.Option(None, "--output-json", help="Write local JSON report to file"),
    output_sarif: Path | None = typer.Option(None, "--output-sarif", help="Write local SARIF 2.1.0 report to file"),
) -> None:
    """Scan a local project directory using Semgrep, Trivy, and Gitleaks, mask secrets, and upload results."""
    target = path.resolve()
    if not target.exists() or not target.is_dir():
        console.print(f"[bold red]Invalid target directory:[/bold red] {target}")
        raise typer.Exit(code=1)

    selected_tools = [t.strip() for t in tools.split(",") if t.strip()] if tools else ["semgrep", "trivy", "gitleaks"]
    git_meta = detect_git_metadata(target)
    engine = ScannerEngine()

    console.print(
        Panel.fit(
            f"[bold]Target:[/bold] {target}\n"
            f"[bold]Repository:[/bold] {git_meta.repository_name}  "
            f"[bold]Branch:[/bold] {git_meta.branch or 'n/a'}  "
            f"[bold]Commit:[/bold] {(git_meta.commit_hash or 'n/a')[:12]}\n"
            f"[bold]Analyzers:[/bold] {', '.join(selected_tools)}",
            title="Vanguard Scanner Engine",
            border_style="#F05032",
        )
    )

    with console.status("[bold #F05032]Running security analyzers locally...[/bold #F05032]"):
        run_result = engine.run_scan(
            target_path=target,
            selected_tools=selected_tools,
            timeout_sec=timeout,
            commit_hash=git_meta.commit_hash,
            branch=git_meta.branch,
            repository_name=git_meta.repository_name,
        )

    tool_table = Table(title="Analyzer Execution", header_style="bold")
    tool_table.add_column("Tool", style="cyan")
    tool_table.add_column("Status")
    tool_table.add_column("Findings", justify="right")
    tool_table.add_column("Duration", justify="right")
    tool_table.add_column("Message", style="dim")

    counts_by_tool: dict[str, int] = {}
    for f in run_result.findings:
        counts_by_tool[f.tool] = counts_by_tool.get(f.tool, 0) + 1

    for t in run_result.tools:
        color = "green" if t.status == "COMPLETED" else "red"
        tool_table.add_row(
            t.tool_name,
            f"[bold {color}]{t.status}[/bold {color}]",
            str(counts_by_tool.get(t.tool_name, 0)),
            f"{t.duration_ms} ms",
            (t.error_message or "OK")[:80],
        )
    console.print(tool_table)

    sev = run_result.severity_summary()
    console.print(
        f"\n[bold]Scan Status:[/bold] {run_result.status} | "
        f"[red]CRITICAL: {sev['CRITICAL']}[/red]  "
        f"[dark_orange]HIGH: {sev['HIGH']}[/dark_orange]  "
        f"[yellow]MEDIUM: {sev['MEDIUM']}[/yellow]  "
        f"[blue]LOW: {sev['LOW']}[/blue]  "
        f"[dim]INFO: {sev['INFO']}[/dim]\n"
    )

    if output_json:
        output_json.write_text(
            json.dumps(format_local_json_report(run_result), indent=2),
            encoding="utf-8",
        )
        console.print(f"[green]Saved local JSON report:[/green] {output_json}")

    if output_sarif:
        output_sarif.write_text(
            json.dumps(format_local_sarif_report(run_result), indent=2),
            encoding="utf-8",
        )
        console.print(f"[green]Saved local SARIF 2.1.0 report:[/green] {output_sarif}")

    if no_upload:
        return

    cfg = load_config()
    if not cfg.token:
        console.print("[yellow]No CLI token configured — skipping upload (use `vanguard login` to sync with server).[/yellow]")
        return

    client = VanguardApiClient(cfg.api_url, token=cfg.token)
    try:
        resolved_project_id = project_id
        if not resolved_project_id:
            desired_name = project_name or git_meta.repository_name
            existing = client.list_projects()
            matched = next(
                (p for p in existing if p["name"].lower() == desired_name.lower() or p["repository_name"].lower() == desired_name.lower()),
                None,
            )
            if matched:
                resolved_project_id = matched["id"]
            else:
                created = client.create_project(
                    name=desired_name,
                    repository_name=git_meta.repository_name,
                    branch=git_meta.branch,
                    commit_hash=git_meta.commit_hash,
                )
                resolved_project_id = created["id"]
                console.print(f"[cyan]Auto-registered project '{desired_name}' ({resolved_project_id})[/cyan]")

        remote_scan = client.create_scan(
            project_id=resolved_project_id,
            commit_hash=git_meta.commit_hash,
            branch=git_meta.branch,
            tools=selected_tools,
        )
        submitted = client.submit_scan_results(
            scan_id=remote_scan["id"],
            results_payload=run_result.to_api_payload(idempotency_key=run_result.scan_id),
            idempotency_key=run_result.scan_id,
        )
        console.print(
            f"[bold green]Results uploaded successfully![/bold green] "
            f"Scan ID: [cyan]{submitted['id']}[/cyan] (Status: {submitted['status']}, Findings: {submitted['total_findings']})"
        )
    except ApiClientError as exc:
        console.print(f"[bold red]Upload failed:[/bold red] {exc}")
        raise typer.Exit(code=1)


@app.command()
def status(
    scan_id: str | None = typer.Argument(None, help="Optional Scan UUID to inspect"),
) -> None:
    """Display authentication state and latest scan status."""
    cfg, client = _require_client()
    try:
        me_data = client.me()
        if scan_id:
            scan_data = client.get_scan(scan_id)
            console.print(
                Panel.fit(
                    f"[bold]Scan ID:[/bold] {scan_data['id']}\n"
                    f"[bold]Project:[/bold] {scan_data.get('project_name') or scan_data['project_id']}\n"
                    f"[bold]Status:[/bold] {scan_data['status']}\n"
                    f"[bold]Commit:[/bold] {scan_data.get('commit_hash') or '—'}\n"
                    f"[bold]Total Findings:[/bold] {scan_data['total_findings']}\n"
                    f"[bold]Severity:[/bold] {scan_data['severity_counts']}",
                    title="Vanguard Scan Status",
                    border_style="#F05032",
                )
            )
            return

        scans = client.list_scans(limit=5)
    except ApiClientError as exc:
        console.print(f"[bold red]API Error:[/bold red] {exc}")
        raise typer.Exit(code=1)

    console.print(f"[bold green]Connected[/bold green] to [cyan]{cfg.api_url}[/cyan] as [bold]{me_data['user']['email']}[/bold]")
    if not scans:
        console.print("[dim]No scans recorded yet.[/dim]")
        return

    table = Table(title="Recent Scans", header_style="bold")
    table.add_column("Scan ID", style="dim")
    table.add_column("Project", style="white")
    table.add_column("Status")
    table.add_column("Findings", justify="right")
    table.add_column("Started At", style="dim")

    for s in scans:
        table.add_row(
            s["id"],
            s.get("project_name") or s["project_id"],
            s["status"],
            str(s.get("total_findings", 0)),
            s["started_at"],
        )
    console.print(table)


@app.command()
def report(
    scan_id: str = typer.Argument(..., help="Scan UUID to export"),
    report_format: str = typer.Option("json", "--format", "-f", help="Export format: json or sarif"),
    output: Path | None = typer.Option(None, "--output", "-o", help="Output file path"),
) -> None:
    """Export a scan report in JSON or SARIF 2.1.0 format."""
    _cfg, client = _require_client()
    try:
        data = client.export_report(scan_id=scan_id, report_format=report_format)
    except ApiClientError as exc:
        console.print(f"[bold red]Report export failed:[/bold red] {exc}")
        raise typer.Exit(code=1)

    serialized = json.dumps(data["content"], indent=2, ensure_ascii=False)
    if output:
        output.write_text(serialized, encoding="utf-8")
        console.print(f"[bold green]Exported {report_format.upper()} report to:[/bold green] {output}")
    else:
        console.print_json(serialized)


if __name__ == "__main__":
    app()
