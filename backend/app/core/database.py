import os
from typing import Generator, Optional

from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import NullPool

from app.core.config import get_settings

settings = get_settings()


def _normalize_database_url(url: str) -> str:
    """Sanitize DATABASE_URL and ensure SQLAlchemy uses psycopg v3."""
    cleaned = url.strip()
    if cleaned.startswith("DATABASE_URL="):
        cleaned = cleaned[len("DATABASE_URL=") :].strip()
    if (cleaned.startswith('"') and cleaned.endswith('"')) or (
        cleaned.startswith("'") and cleaned.endswith("'")
    ):
        cleaned = cleaned[1:-1].strip()
    if cleaned.startswith("postgres://"):
        return "postgresql+psycopg://" + cleaned[len("postgres://") :]
    if cleaned.startswith("postgresql://"):
        return "postgresql+psycopg://" + cleaned[len("postgresql://") :]
    return cleaned


db_url = _normalize_database_url(settings.DATABASE_URL)
is_serverless = bool(os.getenv("VERCEL"))

engine_kwargs: dict = {
    "pool_pre_ping": True,
    "future": True,
}

if db_url.startswith("postgresql+psycopg"):
    # Disable psycopg3 prepared statements when running through PgBouncer / Supabase pooler (:6543)
    # and enforce a fast connect timeout so serverless health checks never hang past Vercel's limit.
    engine_kwargs["connect_args"] = {"prepare_threshold": None, "connect_timeout": 5}

if is_serverless:
    engine_kwargs["poolclass"] = NullPool
else:
    engine_kwargs["pool_size"] = 10
    engine_kwargs["max_overflow"] = 20

engine: Optional[Engine] = None
db_init_error: Optional[str] = None
try:
    engine = create_engine(db_url, **engine_kwargs)
except Exception as exc:
    db_init_error = f"{type(exc).__name__}"

SessionLocal = (
    sessionmaker(
        autocommit=False,
        autoflush=False,
        bind=engine,
        expire_on_commit=False,
    )
    if engine is not None
    else None
)


class Base(DeclarativeBase):
    pass


def get_db() -> Generator[Session, None, None]:
    if SessionLocal is None:
        raise RuntimeError(f"Database engine failed to initialize: {db_init_error or 'unknown error'}")
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
