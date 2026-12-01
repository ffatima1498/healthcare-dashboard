"""Initial schema: patients, notes, seed_history

Revision ID: 0001
Revises:
"""
import sqlalchemy as sa
from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    existing = set(sa.inspect(op.get_bind()).get_table_names())
    if "patients" not in existing:  # database created before migrations existed
        op.create_table(
            "patients",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("first_name", sa.String(80), nullable=False),
            sa.Column("last_name", sa.String(80), nullable=False),
            sa.Column("date_of_birth", sa.Date(), nullable=False),
            sa.Column("email", sa.String(255), nullable=False),
            sa.Column("phone", sa.String(20), nullable=False),
            sa.Column("address", sa.String(255), nullable=False),
            sa.Column("blood_type", sa.String(3), nullable=False),
            sa.Column("allergies", sa.ARRAY(sa.String()), nullable=False),
            sa.Column("conditions", sa.ARRAY(sa.String()), nullable=False),
            sa.Column("status", sa.String(20), nullable=False),
            sa.Column("last_visit", sa.Date(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        for col in ("first_name", "last_name", "status", "last_visit"):
            op.create_index(f"ix_patients_{col}", "patients", [col])

    if "notes" not in existing:
        op.create_table(
            "notes",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("patient_id", sa.Integer(), sa.ForeignKey("patients.id", ondelete="CASCADE"), nullable=False),
            sa.Column("content", sa.Text(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_notes_patient_id", "notes", ["patient_id"])

    if "seed_history" not in existing:
        op.create_table(
            "seed_history",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=False),
            sa.Column("seeded_at", sa.DateTime(timezone=True), nullable=False),
        )


def downgrade() -> None:
    op.drop_table("seed_history")
    op.drop_table("notes")
    op.drop_table("patients")
