"""Local CLI configuration and secure credential storage."""
import json
import os
from dataclasses import asdict, dataclass
from pathlib import Path

CONFIG_DIR = Path.home() / ".vanguard"
CONFIG_FILE = CONFIG_DIR / "config.json"


@dataclass
class CliConfig:
    api_url: str = "http://localhost:8000"
    token: str | None = None
    email: str | None = None
    default_project_id: str | None = None


def load_config(config_path: Path = CONFIG_FILE) -> CliConfig:
    env_url = os.environ.get("VANGUARD_API_URL")
    env_token = os.environ.get("VANGUARD_TOKEN")

    cfg = CliConfig()
    if config_path.exists():
        try:
            data = json.loads(config_path.read_text(encoding="utf-8"))
            cfg = CliConfig(
                api_url=data.get("api_url") or cfg.api_url,
                token=data.get("token"),
                email=data.get("email"),
                default_project_id=data.get("default_project_id"),
            )
        except Exception:
            pass

    if env_url:
        cfg.api_url = env_url.rstrip("/")
    if env_token:
        cfg.token = env_token.strip()
    return cfg


def save_config(cfg: CliConfig, config_path: Path = CONFIG_FILE) -> None:
    config_path.parent.mkdir(parents=True, exist_ok=True)
    config_path.write_text(json.dumps(asdict(cfg), indent=2), encoding="utf-8")
    try:
        os.chmod(config_path, 0o600)
    except OSError:
        pass
