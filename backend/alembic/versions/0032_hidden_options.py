"""user_settings.hidden_options: categories/labels the user hid from pickers

Revision ID: 0032
Revises: 0031
Create Date: 2026-12-01
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = '0032'
down_revision = '0031'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('user_settings', sa.Column('hidden_options', postgresql.JSONB, nullable=False, server_default='{}'))


def downgrade():
    op.drop_column('user_settings', 'hidden_options')
