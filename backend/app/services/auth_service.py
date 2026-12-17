import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import ConflictError, ForbiddenError, NotFoundError, UnauthorizedError
from app.core.security import (
    CLI_TOKEN_PREFIX,
    create_access_token,
    decode_access_token,
    generate_cli_token,
    hash_cli_token,
    hash_password,
    verify_password,
)
from app.models.user import CliToken, RevokedToken, User

ALLOWED_CLI_SCOPES = {
    "projects:read",
    "projects:write",
    "scans:read",
    "scans:write",
    "findings:read",
    "reports:read",
}


@dataclass
class AuthContext:
    user: User
    auth_type: str  # "jwt" or "cli"
    scopes: set[str]
    jti: str | None = None
    token_expires_at: datetime | None = None
    cli_token_id: uuid.UUID | None = None


def _ensure_aware(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def register_user(db: Session, email: str, password: str, full_name: str | None = None) -> User:
    normalized_email = email.strip().lower()
    existing = db.scalar(select(User).where(User.email == normalized_email))
    if existing:
        raise ConflictError("An account with this email already exists", code="EMAIL_EXISTS")

    user = User(
        email=normalized_email,
        password_hash=hash_password(password),
        full_name=full_name.strip() if full_name else None,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def authenticate_user(db: Session, email: str, password: str) -> User:
    normalized_email = email.strip().lower()
    user = db.scalar(select(User).where(User.email == normalized_email))
    if not user or not verify_password(password, user.password_hash):
        raise UnauthorizedError("Invalid email or password", code="INVALID_CREDENTIALS")
    return user


def change_user_password(db: Session, user: User, current_password: str, new_password: str) -> None:
    if not verify_password(current_password, user.password_hash):
        raise UnauthorizedError("Current password is incorrect", code="INVALID_CREDENTIALS")
    user.password_hash = hash_password(new_password)
    db.commit()


def create_web_session(user: User) -> tuple[str, datetime]:
    token, _jti, expires_at = create_access_token(user.id, user.email)
    return token, expires_at


def create_cli_token_record(
    db: Session,
    user: User,
    name: str,
    scopes: list[str] | None = None,
    expires_in_days: int | None = None,
) -> tuple[CliToken, str]:
    settings = get_settings()
    days = expires_in_days or settings.CLI_TOKEN_EXPIRE_DAYS
    requested_scopes = scopes or ["projects:read", "projects:write", "scans:read", "scans:write", "reports:read"]
    valid_scopes = [s for s in requested_scopes if s in ALLOWED_CLI_SCOPES]
    if not valid_scopes:
        valid_scopes = ["projects:read", "scans:read", "scans:write", "reports:read"]

    raw_token, prefix, token_hash = generate_cli_token()
    expires_at = datetime.now(timezone.utc) + timedelta(days=days)

    record = CliToken(
        user_id=user.id,
        name=name.strip(),
        token_prefix=prefix,
        token_hash=token_hash,
        scopes=",".join(sorted(set(valid_scopes))),
        expires_at=expires_at,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record, raw_token


def list_cli_tokens(db: Session, user: User) -> list[CliToken]:
    stmt = (
        select(CliToken)
        .where(CliToken.user_id == user.id)
        .order_by(CliToken.created_at.desc())
    )
    return list(db.scalars(stmt).all())


def revoke_cli_token(db: Session, user: User, token_id: uuid.UUID) -> None:
    record = db.scalar(
        select(CliToken).where(CliToken.id == token_id, CliToken.user_id == user.id)
    )
    if not record:
        raise NotFoundError("CLI token not found")
    record.revoked_at = datetime.now(timezone.utc)
    db.commit()


def logout_session(db: Session, auth: AuthContext) -> None:
    now = datetime.now(timezone.utc)
    if auth.auth_type == "jwt" and auth.jti:
        existing = db.get(RevokedToken, auth.jti)
        if not existing:
            db.add(
                RevokedToken(
                    jti=auth.jti,
                    expires_at=auth.token_expires_at or (now + timedelta(hours=2)),
                )
            )
            db.commit()
    elif auth.auth_type == "cli" and auth.cli_token_id:
        record = db.get(CliToken, auth.cli_token_id)
        if record:
            record.revoked_at = now
            db.commit()


def resolve_auth_context(db: Session, raw_token: str) -> AuthContext:
    now = datetime.now(timezone.utc)
    if raw_token.startswith(CLI_TOKEN_PREFIX):
        token_hash = hash_cli_token(raw_token)
        cli_record = db.scalar(select(CliToken).where(CliToken.token_hash == token_hash))
        if not cli_record or cli_record.revoked_at is not None:
            raise UnauthorizedError("CLI token is invalid or revoked", code="INVALID_CLI_TOKEN")
        if _ensure_aware(cli_record.expires_at) < now:
            raise UnauthorizedError("CLI token has expired", code="CLI_TOKEN_EXPIRED")

        user = db.get(User, cli_record.user_id)
        if not user:
            raise UnauthorizedError("User not found")

        cli_record.last_used_at = now
        db.commit()
        scopes = {s.strip() for s in cli_record.scopes.split(",") if s.strip()}
        return AuthContext(
            user=user,
            auth_type="cli",
            scopes=scopes,
            cli_token_id=cli_record.id,
            token_expires_at=_ensure_aware(cli_record.expires_at),
        )

    payload = decode_access_token(raw_token)
    jti = payload["jti"]
    revoked = db.get(RevokedToken, jti)
    if revoked is not None:
        raise UnauthorizedError("Session has been logged out", code="TOKEN_REVOKED")

    try:
        user_id = uuid.UUID(payload["sub"])
    except ValueError as exc:
        raise UnauthorizedError("Invalid token subject") from exc

    user = db.get(User, user_id)
    if not user:
        raise UnauthorizedError("User account no longer exists")

    exp_ts = payload.get("exp")
    expires_at = datetime.fromtimestamp(exp_ts, tz=timezone.utc) if exp_ts else None
    return AuthContext(
        user=user,
        auth_type="jwt",
        scopes={"*"},
        jti=jti,
        token_expires_at=expires_at,
    )


def require_scope(auth: AuthContext, scope: str) -> None:
    if "*" in auth.scopes:
        return
    if scope not in auth.scopes:
        raise ForbiddenError(
            f"CLI token lacks required scope '{scope}'",
            code="INSUFFICIENT_SCOPE",
        )
