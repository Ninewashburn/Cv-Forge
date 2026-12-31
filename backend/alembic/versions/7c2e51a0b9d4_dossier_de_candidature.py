"""dossier de candidature : relance, message, préparation d'entretien

Revision ID: 7c2e51a0b9d4
Revises: 4449d05f663e
Create Date: 2026-12-31 20:10:00

"""

import sqlalchemy as sa

from alembic import op

revision = "7c2e51a0b9d4"
down_revision = "4449d05f663e"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("application") as batch_op:
        batch_op.add_column(sa.Column("remind_on", sa.Date(), nullable=True))
        batch_op.add_column(
            sa.Column("message", sa.Text(), nullable=False, server_default="")
        )
        batch_op.add_column(
            sa.Column("interview", sa.JSON(), nullable=False, server_default="{}")
        )


def downgrade() -> None:
    with op.batch_alter_table("application") as batch_op:
        batch_op.drop_column("interview")
        batch_op.drop_column("message")
        batch_op.drop_column("remind_on")
