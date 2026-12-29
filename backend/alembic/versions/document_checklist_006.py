"""Create persistent optional medical-document checklist state.

The preceding authentication migration imports all ORM models and may already
create this table through metadata.create_all(). Use checkfirst so both fresh
and previously bootstrapped databases migrate safely.
"""
from alembic import op

from app.db.models.document_checklist import DocumentChecklistStatus

revision = "document_checklist_006"
down_revision = "auth_infrastructure_005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    table = DocumentChecklistStatus.__table__
    table.create(bind=bind, checkfirst=True)
    for index in table.indexes:
        index.create(bind=bind, checkfirst=True)


def downgrade() -> None:
    # Patient reminder state is non-critical and should not be deleted by an
    # automatic downgrade in a live health-record application.
    pass
