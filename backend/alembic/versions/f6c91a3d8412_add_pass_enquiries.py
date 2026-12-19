"""add_pass_enquiries

Revision ID: f6c91a3d8412
Revises: e5bc805cb407
Create Date: 2026-12-19 11:34:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "f6c91a3d8412"
down_revision: Union[str, None] = "e5bc805cb407"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "pass_enquiries",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("event_id", sa.UUID(), nullable=True),
        sa.Column("ticket_category_id", sa.UUID(), nullable=True),
        sa.Column("customer_name", sa.String(length=150), nullable=False),
        sa.Column("customer_phone", sa.String(length=32), nullable=False),
        sa.Column("customer_email", sa.String(length=255), nullable=True),
        sa.Column("preferred_category", sa.String(length=120), nullable=True),
        sa.Column("requested_quantity", sa.Integer(), nullable=False, server_default=sa.text("1")),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=32), nullable=False, server_default=sa.text("'new'")),
        sa.Column("handled_by_id", sa.UUID(), nullable=True),
        sa.Column("staff_notes", sa.Text(), nullable=True),
        sa.Column("contacted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["event_id"], ["events.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["handled_by_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["ticket_category_id"], ["ticket_categories.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_pass_enquiries_customer_phone", "pass_enquiries", ["customer_phone"], unique=False)
    op.create_index("ix_pass_enquiries_event_id", "pass_enquiries", ["event_id"], unique=False)
    op.create_index("ix_pass_enquiries_status", "pass_enquiries", ["status"], unique=False)
    op.create_index("ix_pass_enquiries_ticket_category_id", "pass_enquiries", ["ticket_category_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_pass_enquiries_ticket_category_id", table_name="pass_enquiries")
    op.drop_index("ix_pass_enquiries_status", table_name="pass_enquiries")
    op.drop_index("ix_pass_enquiries_event_id", table_name="pass_enquiries")
    op.drop_index("ix_pass_enquiries_customer_phone", table_name="pass_enquiries")
    op.drop_table("pass_enquiries")
