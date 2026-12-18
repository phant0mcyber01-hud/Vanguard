"""Standalone entrypoint for the embedded Vanguard Studio Desktop API server."""
import multiprocessing
import os
import sys
from pathlib import Path


def _prepare_runtime() -> None:
    if not getattr(sys, "frozen", False):
        backend_dir = Path(__file__).resolve().parent
        if str(backend_dir) not in sys.path:
            sys.path.insert(0, str(backend_dir))


def main() -> None:
    multiprocessing.freeze_support()
    _prepare_runtime()

    import uvicorn
    from app.main import app

    host = os.environ.get("VANGUARD_HOST", "127.0.0.1")
    port = int(os.environ.get("VANGUARD_PORT", "8000"))

    uvicorn.run(
        app,
        host=host,
        port=port,
        log_level="warning",
        access_log=False,
    )


if __name__ == "__main__":
    main()
