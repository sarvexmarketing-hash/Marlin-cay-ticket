import os
from typing import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import NullPool

from app.core.config import get_settings

settings = get_settings()


def _normalize_database_url(url: str) -> str:
    """Ensure SQLAlchemy uses psycopg v3 even when given postgres:// or postgresql://."""
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg://" + url[len("postgresql://") :]
    return url


db_url = _normalize_database_url(settings.DATABASE_URL)
is_serverless = bool(os.getenv("VERCEL"))

engine_kwargs: dict = {
    "pool_pre_ping": True,
    "future": True,
}

if db_url.startswith("postgresql+psycopg"):
    # Disable psycopg3 prepared statements when running through PgBouncer / Supabase pooler (:6543)
    engine_kwargs["connect_args"] = {"prepare_threshold": None}

if is_serverless:
    engine_kwargs["poolclass"] = NullPool
else:
    engine_kwargs["pool_size"] = 10
    engine_kwargs["max_overflow"] = 20

engine = create_engine(db_url, **engine_kwargs)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
    expire_on_commit=False,
)


class Base(DeclarativeBase):
    pass


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
