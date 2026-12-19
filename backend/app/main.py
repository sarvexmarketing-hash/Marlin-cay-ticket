from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from sqlalchemy import text

from app.api.v1 import auth, bookings, enquiries, events, notifications, reports, scanner
from app.core.config import get_settings
from app.core.database import db_init_error, engine
from app.core.exceptions import register_exception_handlers
from app.core.limiter import limiter
from app.core.logging import setup_logging
from app.middleware.security import SecurityHeadersMiddleware

settings = get_settings()
setup_logging(settings.DEBUG)

app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description="Event Ticket Booking & QR-Based Entry Management Platform API",
    docs_url="/docs",
    redoc_url="/redoc",
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
register_exception_handlers(app)
app.add_middleware(SecurityHeadersMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Requested-With"],
)

upload_path = Path(settings.UPLOAD_DIR)
upload_path.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(upload_path)), name="uploads")


@app.api_route("/health", methods=["GET", "HEAD"], tags=["Health"])
def health_check():
    db_status = "connected"
    db_error = db_init_error
    if engine is None:
        db_status = "error"
    else:
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
        except Exception as exc:
            db_status = "error"
            db_error = type(exc).__name__

    return {
        "status": "ok" if db_status == "connected" else "degraded",
        "service": settings.APP_NAME,
        "env": settings.APP_ENV,
        "database": db_status,
        **({"database_error": db_error} if db_error else {}),
    }


api_prefix = settings.API_V1_PREFIX
app.include_router(auth.router, prefix=api_prefix)
app.include_router(events.router, prefix=api_prefix)
app.include_router(bookings.router, prefix=api_prefix)
app.include_router(scanner.router, prefix=api_prefix)
app.include_router(notifications.router, prefix=api_prefix)
app.include_router(reports.router, prefix=api_prefix)
app.include_router(enquiries.router, prefix=api_prefix)
