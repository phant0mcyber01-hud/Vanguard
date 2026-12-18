"""Cross-platform PyInstaller builder for the embedded Vanguard Studio backend."""
from __future__ import annotations

import shutil
import subprocess
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent
REPO_ROOT = BACKEND_DIR.parent
DESKTOP_DIR = REPO_ROOT / "desktop"
OUTPUT_DIR = DESKTOP_DIR / "backend-bin"
BUILD_WORK_DIR = BACKEND_DIR / ".pyinstaller-work"
BUILD_DIST_DIR = BACKEND_DIR / ".pyinstaller-dist"


def build() -> None:
    if BUILD_WORK_DIR.exists():
        shutil.rmtree(BUILD_WORK_DIR, ignore_errors=True)
    if BUILD_DIST_DIR.exists():
        shutil.rmtree(BUILD_DIST_DIR, ignore_errors=True)

    hidden_imports = [
        "uvicorn.logging",
        "uvicorn.loops",
        "uvicorn.loops.auto",
        "uvicorn.protocols",
        "uvicorn.protocols.http",
        "uvicorn.protocols.http.auto",
        "uvicorn.protocols.http.h11_impl",
        "uvicorn.protocols.websockets",
        "uvicorn.protocols.websockets.auto",
        "uvicorn.lifespan",
        "uvicorn.lifespan.on",
        "uvicorn.lifespan.off",
        "sqlalchemy.dialects.sqlite",
        "sqlalchemy.sql.default_comparator",
        "bcrypt",
        "jwt",
        "email_validator",
        "pydantic_settings",
        "multipart",
        "python_multipart",
        "packaging.version",
        "packaging.specifiers",
        "app.main",
    ]

    cmd = [
        sys.executable,
        "-m",
        "PyInstaller",
        "--noconfirm",
        "--clean",
        "--onedir",
        "--name",
        "vanguard-backend",
        "--distpath",
        str(BUILD_DIST_DIR),
        "--workpath",
        str(BUILD_WORK_DIR),
        "--specpath",
        str(BUILD_WORK_DIR),
        "--paths",
        str(BACKEND_DIR),
        "--exclude-module",
        "pytest",
        "--exclude-module",
        "celery",
        "--exclude-module",
        "redis",
        "--exclude-module",
        "psycopg2",
        "--exclude-module",
        "tkinter",
        "--exclude-module",
        "matplotlib",
    ]

    for mod in hidden_imports:
        cmd.extend(["--hidden-import", mod])

    cmd.append(str(BACKEND_DIR / "vanguard_server.py"))

    print("Running PyInstaller:", " ".join(cmd))
    subprocess.run(cmd, cwd=str(BACKEND_DIR), check=True)

    built_bundle = BUILD_DIST_DIR / "vanguard-backend"
    if not built_bundle.exists():
        raise RuntimeError(f"Expected PyInstaller output at {built_bundle}")

    if OUTPUT_DIR.exists():
        shutil.rmtree(OUTPUT_DIR)
    shutil.copytree(built_bundle, OUTPUT_DIR)

    # Clean intermediate PyInstaller build artifacts
    shutil.rmtree(BUILD_WORK_DIR, ignore_errors=True)
    shutil.rmtree(BUILD_DIST_DIR, ignore_errors=True)

    exe_name = "vanguard-backend.exe" if sys.platform == "win32" else "vanguard-backend"
    exe_path = OUTPUT_DIR / exe_name
    if not exe_path.exists():
        raise RuntimeError(f"Missing built executable: {exe_path}")
    print(f"Built standalone Vanguard backend bundle -> {exe_path}")


if __name__ == "__main__":
    build()
