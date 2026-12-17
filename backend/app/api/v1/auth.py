import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.api.deps import get_auth_context
from app.core.config import get_settings
from app.core.database import get_db
from app.core.exceptions import ForbiddenError
from app.core.responses import ok
from app.schemas.auth import (
    AuthTokenResponse,
    ChangePasswordRequest,
    CliTokenCreatedResponse,
    CliTokenCreateRequest,
    CliTokenResponse,
    LoginRequest,
    RegisterRequest,
    UserResponse,
)
from app.services.auth_service import (
    AuthContext,
    authenticate_user,
    change_user_password,
    create_cli_token_record,
    create_web_session,
    list_cli_tokens,
    logout_session,
    register_user,
    revoke_cli_token,
)
from app.services.demo_service import ensure_demo_workspace

router = APIRouter(prefix="/auth", tags=["auth"])


def _serialize_cli_token(record) -> CliTokenResponse:
    return CliTokenResponse(
        id=record.id,
        name=record.name,
        token_prefix=record.token_prefix,
        scopes=[s for s in record.scopes.split(",") if s],
        expires_at=record.expires_at,
        revoked_at=record.revoked_at,
        last_used_at=record.last_used_at,
        created_at=record.created_at,
    )


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    user = register_user(db, email=payload.email, password=payload.password, full_name=payload.full_name)
    token, expires_at = create_web_session(user)
    resp = AuthTokenResponse(
        access_token=token,
        expires_at=expires_at,
        user=UserResponse.model_validate(user),
    )
    return ok(resp.model_dump(mode="json"))


@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = authenticate_user(db, email=payload.email, password=payload.password)
    if payload.client_type == "cli":
        record, raw_token = create_cli_token_record(
            db,
            user,
            name=payload.token_name or "Vanguard CLI Session",
        )
        resp = AuthTokenResponse(
            access_token=raw_token,
            expires_at=record.expires_at,
            user=UserResponse.model_validate(user),
            scopes=[s for s in record.scopes.split(",") if s],
        )
        return ok(resp.model_dump(mode="json"))

    token, expires_at = create_web_session(user)
    resp = AuthTokenResponse(
        access_token=token,
        expires_at=expires_at,
        user=UserResponse.model_validate(user),
    )
    return ok(resp.model_dump(mode="json"))


@router.post("/demo")
def demo_login(db: Session = Depends(get_db)):
    if not get_settings().ALLOW_DEMO_LOGIN:
        raise ForbiddenError("Demo workspace login is disabled", code="DEMO_DISABLED")
    user = ensure_demo_workspace(db)
    token, expires_at = create_web_session(user)
    resp = AuthTokenResponse(
        access_token=token,
        expires_at=expires_at,
        user=UserResponse.model_validate(user),
    )
    return ok(resp.model_dump(mode="json"))


@router.post("/logout")
def logout(auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    logout_session(db, auth)
    return ok({"logged_out": True})


@router.post("/change-password")
def update_password(
    payload: ChangePasswordRequest,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    if auth.auth_type != "jwt":
        raise ForbiddenError("Password can only be changed from an authenticated session", code="JWT_REQUIRED")
    change_user_password(db, auth.user, payload.current_password, payload.new_password)
    return ok({"password_updated": True})


@router.get("/me")
def me(auth: AuthContext = Depends(get_auth_context)):
    return ok(
        {
            "user": UserResponse.model_validate(auth.user).model_dump(mode="json"),
            "auth_type": auth.auth_type,
            "scopes": sorted(auth.scopes),
        }
    )


@router.post("/cli-tokens", status_code=status.HTTP_201_CREATED)
def create_cli_token(
    payload: CliTokenCreateRequest,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    if auth.auth_type != "jwt":
        raise ForbiddenError("CLI tokens can only be created from a web session", code="JWT_REQUIRED")
    record, raw_token = create_cli_token_record(
        db,
        auth.user,
        name=payload.name,
        scopes=payload.scopes,
        expires_in_days=payload.expires_in_days,
    )
    data = CliTokenCreatedResponse(
        **_serialize_cli_token(record).model_dump(),
        token=raw_token,
    )
    return ok(data.model_dump(mode="json"))


@router.get("/cli-tokens")
def get_cli_tokens(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    if auth.auth_type != "jwt":
        raise ForbiddenError("CLI tokens can only be listed from a web session", code="JWT_REQUIRED")
    records = list_cli_tokens(db, auth.user)
    return ok([_serialize_cli_token(r).model_dump(mode="json") for r in records])


@router.delete("/cli-tokens/{token_id}")
def delete_cli_token(
    token_id: uuid.UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    if auth.auth_type != "jwt":
        raise ForbiddenError("CLI tokens can only be revoked from a web session", code="JWT_REQUIRED")
    revoke_cli_token(db, auth.user, token_id)
    return ok({"revoked": True, "id": str(token_id)})
