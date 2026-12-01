"""user_settings.tour_version: last onboarding tour the user saw

Revision ID: 0034
Revises: 0033
Create Date: 2026-12-02
"""
from alembic import op
import sqlalchemy as sa

revision = '0034'
down_revision = '0033'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('user_settings', sa.Column('tour_version', sa.Integer, nullable=True))


def downgrade():
    op.drop_column('user_settings', 'tour_version')
