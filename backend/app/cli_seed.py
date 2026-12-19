from app.core.database import SessionLocal
from app.services.seed_service import (
    seed_roles_and_permissions,
    seed_sample_event_if_empty,
    seed_super_admin,
)


def main() -> None:
    db = SessionLocal()
    try:
        role_map = seed_roles_and_permissions(db)
        admin = seed_super_admin(db, role_map)
        event = seed_sample_event_if_empty(db)
        db.commit()
        print(f"Seeded roles={list(role_map.keys())}, admin={admin.email}, event={event.slug if event else None}")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
