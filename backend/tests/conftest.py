import os
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

# Ensure test database is used
os.environ["APP_ENV"] = "test"

from app.core.config import get_settings
from app.core.database import Base, get_db
from app.core.limiter import limiter
from app.main import app
from app.services.seed_service import seed_roles_and_permissions, seed_super_admin

settings = get_settings()
limiter.enabled = False

test_engine = create_engine(
    settings.TEST_DATABASE_URL,
    pool_pre_ping=True,
    pool_size=20,
    max_overflow=20,
    future=True,
)
TestingSessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=test_engine,
    expire_on_commit=False,
)


@pytest.fixture(scope="session", autouse=True)
def setup_test_database() -> Generator[None, None, None]:
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    with test_engine.begin() as conn:
        conn.execute(text("DROP SEQUENCE IF EXISTS booking_ref_seq"))
        conn.execute(text("CREATE SEQUENCE booking_ref_seq START WITH 1"))
    db = TestingSessionLocal()
    try:
        roles = seed_roles_and_permissions(db)
        seed_super_admin(db, roles)
        db.commit()
    finally:
        db.close()
    yield
    Base.metadata.drop_all(bind=test_engine)


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture()
def client() -> Generator[TestClient, None, None]:
    def override_get_db() -> Generator[Session, None, None]:
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
