import os
from functools import lru_cache
from typing import List
from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    # Application
    APP_NAME: str = "Marlin Cay Event Ticketing"
    APP_ENV: str = "development"
    DEBUG: bool = True
    API_V1_PREFIX: str = "/api/v1"
    PUBLIC_WEBSITE_URL: str = "http://localhost:3000"
    ADMIN_DASHBOARD_URL: str = "http://localhost:3001"
    SCANNER_APP_URL: str = "http://localhost:3002"
    BACKEND_PUBLIC_URL: str = "http://localhost:8000"

    # Database
    DATABASE_URL: str = "postgresql+psycopg://postgres:postgres@localhost:5433/marlin_cay_ticketing"
    TEST_DATABASE_URL: str = "postgresql+psycopg://postgres:postgres@localhost:5433/marlin_cay_ticketing_test"

    # Security & JWT
    JWT_SECRET_KEY: str = "dev-only-jwt-secret-key-change-before-production-deployment-2026"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # Fernet key for reversible encrypted storage of QR tokens (hash is used for lookup)
    QR_ENCRYPTION_KEY: str = "ZmDfcTF7_60GrrY167zsiPd67pEvs0aGOv2oasOM1Pg="

    # CORS
    CORS_ORIGINS: str = "http://localhost:3000,http://localhost:3001,http://localhost:3002"

    # Storage
    UPLOAD_DIR: str = "uploads"
    MAX_UPLOAD_SIZE_MB: int = 10

    # Rate limits
    RATE_LIMIT_LOGIN: str = "10/minute"
    RATE_LIMIT_PUBLIC_VERIFY: str = "30/minute"
    RATE_LIMIT_SCANNER: str = "120/minute"

    # WhatsApp Business Cloud API
    WHATSAPP_API_VERSION: str = "v21.0"
    WHATSAPP_PHONE_NUMBER_ID: str = ""
    WHATSAPP_ACCESS_TOKEN: str = ""
    WHATSAPP_BUSINESS_ACCOUNT_ID: str = ""
    WHATSAPP_WEBHOOK_VERIFY_TOKEN: str = ""
    WHATSAPP_APP_SECRET: str = ""

    # Email (Resend primary + optional SMTP fallback)
    EMAIL_PROVIDER: str = "resend"  # "resend" or "smtp"
    RESEND_API_KEY: str = ""
    RESEND_WEBHOOK_SECRET: str = ""
    EMAIL_FROM_ADDRESS: str = "tickets@mail.marlincay.online"
    EMAIL_FROM_NAME: str = "Marlin Cay Events"
    SMTP_FALLBACK_ENABLED: bool = True
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_USE_TLS: bool = True

    # Seed Admin
    SEED_ADMIN_EMAIL: str = "admin@marlincay.example.com"
    SEED_ADMIN_PASSWORD: str = "ChangeMe!2026"
    SEED_ADMIN_NAME: str = "Super Admin"

    @property
    def cors_origins_list(self) -> List[str]:
        origins = [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]
        for env_key in ("VERCEL_URL", "VERCEL_PROJECT_PRODUCTION_URL"):
            host = os.getenv(env_key, "").strip()
            if host:
                origin = host if host.startswith("http") else f"https://{host}"
                if origin not in origins:
                    origins.append(origin)
        return origins

    @field_validator("APP_ENV")
    @classmethod
    def validate_env(cls, v: str) -> str:
        allowed = {"development", "staging", "production", "test"}
        if v not in allowed:
            raise ValueError(f"APP_ENV must be one of {allowed}")
        return v

    @model_validator(mode="after")
    def validate_production_secrets(self) -> "Settings":
        if os.getenv("VERCEL") and self.UPLOAD_DIR == "uploads":
            self.UPLOAD_DIR = "/tmp/uploads"
        if self.APP_ENV == "production":
            if "dev-only" in self.JWT_SECRET_KEY or "change-me" in self.JWT_SECRET_KEY or len(self.JWT_SECRET_KEY) < 32:
                raise ValueError("Production requires a strong JWT_SECRET_KEY (>= 32 chars)")
            if self.QR_ENCRYPTION_KEY == "ZmDfcTF7_60GrrY167zsiPd67pEvs0aGOv2oasOM1Pg=" or "change-me" in self.QR_ENCRYPTION_KEY:
                raise ValueError("Production requires a unique Fernet QR_ENCRYPTION_KEY")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
