from fastapi import Depends, Header
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.exceptions import UnauthorizedError
from app.services.auth_service import AuthContext, resolve_auth_context


def get_auth_context(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> AuthContext:
    if not authorization or not authorization.startswith("Bearer "):
        raise UnauthorizedError("Missing or malformed Bearer token")
    raw_token = authorization.removeprefix("Bearer ").strip()
    if not raw_token:
        raise UnauthorizedError("Empty authentication token")
    return resolve_auth_context(db, raw_token)
