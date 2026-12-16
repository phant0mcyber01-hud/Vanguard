import logging
import uuid
from datetime import datetime, timezone

from sqlalchemy import delete

from app.core.database import SessionLocal
from app.models.user import RevokedToken
from app.worker.celery_app import celery_app

logger = logging.getLogger("vanguard.worker")


@celery_app.task(name="vanguard.post_process_scan")
def post_process_scan_task(scan_id: str) -> dict:
    """Asynchronous post-processing hook triggered after scan results ingestion."""
    logger.info("Running async post-processing for scan %s", scan_id)
    try:
        uuid.UUID(scan_id)
    except ValueError:
        return {"status": "invalid_scan_id"}
    return {"status": "processed", "scan_id": scan_id, "processed_at": datetime.now(timezone.utc).isoformat()}


@celery_app.task(name="vanguard.cleanup_expired_tokens")
def cleanup_expired_tokens_task() -> dict:
    """Remove expired JWT revocation entries to keep revoked_tokens compact."""
    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        result = db.execute(delete(RevokedToken).where(RevokedToken.expires_at < now))
        db.commit()
        removed = result.rowcount or 0
    logger.info("Cleaned up %d expired revoked tokens", removed)
    return {"removed": removed}
