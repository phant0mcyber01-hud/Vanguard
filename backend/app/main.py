import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.core.database import Base, engine
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging
import app.models  # noqa: F401

settings = get_settings()
configure_logging(debug=settings.DEBUG)
logger = logging.getLogger("vanguard.main")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    logger.info("Vanguard API started (env=%s)", settings.APP_ENV)
    yield
    logger.info("Vanguard API shutting down")


def create_app() -> FastAPI:
    app = FastAPI(
        title="Vanguard Application Security API",
        version=settings.APP_VERSION,
        description="Automated DevSecOps security scanning, normalization, and findings management platform.",
        lifespan=lifespan,
    )

    local_desktop_regex = (
        r"^(null|file://.*|https?://(localhost|127\.0\.0\.1)(:\d+)?)$"
        if settings.APP_ENV == "development" or settings.ALLOW_LOCAL_WORKSPACE
        else None
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_origin_regex=local_desktop_regex,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def enforce_request_size_limit(request: Request, call_next):
        content_length = request.headers.get("content-length")
        if content_length:
            try:
                if int(content_length) > settings.MAX_REQUEST_BODY_BYTES:
                    return JSONResponse(
                        status_code=413,
                        content={
                            "success": False,
                            "error": {
                                "code": "PAYLOAD_TOO_LARGE",
                                "message": f"Request body exceeds maximum size of {settings.MAX_REQUEST_BODY_BYTES} bytes",
                                "details": None,
                            },
                        },
                    )
            except ValueError:
                pass
        return await call_next(request)

    @app.middleware("http")
    async def security_headers_middleware(request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        return response

    register_exception_handlers(app)
    app.include_router(api_router)
    return app


app = create_app()
