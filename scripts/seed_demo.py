"""Seed a realistic demo workspace in Vanguard."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

from app.core.database import Base, SessionLocal, engine
from app.services.demo_service import ensure_demo_workspace


def seed() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        user = ensure_demo_workspace(db)
        print(f"Demo workspace ready for: {user.email} (password: VanguardDemo123!)")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
