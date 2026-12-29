"""Create persistent optional medical-document checklist state."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "document_checklist_006"
down_revision = "auth_infrastructure_005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "document_checklist_statuses",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("item_key", sa.String(length=40), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="pending"),
        sa.Column("snoozed_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column("document_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("medical_documents.id", ondelete="SET NULL"), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("user_id", "item_key", name="uq_document_checklist_user_item"),
    )
    op.create_index("ix_document_checklist_statuses_user_id", "document_checklist_statuses", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_document_checklist_statuses_user_id", table_name="document_checklist_statuses")
    op.drop_table("document_checklist_statuses")
