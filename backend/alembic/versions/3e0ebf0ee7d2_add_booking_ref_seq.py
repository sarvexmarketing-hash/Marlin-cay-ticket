"""add_booking_ref_seq

Revision ID: 3e0ebf0ee7d2
Revises: 73e46fc55b7d
Create Date: 2026-12-18 23:07:01.720683

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '3e0ebf0ee7d2'
down_revision: Union[str, None] = '73e46fc55b7d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("CREATE SEQUENCE IF NOT EXISTS booking_ref_seq START WITH 1")


def downgrade() -> None:
    op.execute("DROP SEQUENCE IF EXISTS booking_ref_seq")
