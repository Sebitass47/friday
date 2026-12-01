"""user_settings.theme: the user's chosen theme, shared across devices

Revision ID: 0033
Revises: 0032
Create Date: 2026-12-01
"""
from alembic import op
import sqlalchemy as sa

revision = '0033'
down_revision = '0032'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('user_settings', sa.Column('theme', sa.String(32), nullable=True))


def downgrade():
    op.drop_column('user_settings', 'theme')
