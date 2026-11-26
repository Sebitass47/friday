"""events can span several days and have an end time

Revision ID: 0030
Revises: 0029
Create Date: 2026-11-26
"""
from alembic import op
import sqlalchemy as sa

revision = '0030'
down_revision = '0029'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('tasks', sa.Column('end_date', sa.Date, nullable=True))
    op.add_column('tasks', sa.Column('end_time', sa.Time, nullable=True))


def downgrade():
    op.drop_column('tasks', 'end_time')
    op.drop_column('tasks', 'end_date')
