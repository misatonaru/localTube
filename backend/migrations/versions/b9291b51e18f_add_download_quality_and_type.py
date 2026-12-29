"""add download quality and type

Revision ID: b9291b51e18f
Revises: 4aca682d3a1d
"""

from alembic import op
import sqlalchemy as sa


revision = "b9291b51e18f"
down_revision = "4aca682d3a1d"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "downloads",
        sa.Column(
            "download_type",
            sa.String(length=16),
            nullable=False,
            server_default="video",
        ),
    )
    op.add_column(
        "downloads",
        sa.Column(
            "quality",
            sa.String(length=16),
            nullable=True,
        ),
    )


def downgrade() -> None:
    op.drop_column("downloads", "quality")
    op.drop_column("downloads", "download_type")