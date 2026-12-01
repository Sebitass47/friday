from uuid import uuid4
from sqlalchemy import Column, Boolean, DateTime, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.sql import func
from app.core.database import Base


class UserSettings(Base):
    """Per-user preferences. A missing row means "all defaults"."""
    __tablename__ = "user_settings"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True)
    # When a cycle ends with a negative balance, the shortfall is subtracted from the next cycle
    # Chosen theme id (null = never picked; the device keeps its own). Saved server-side so it follows the user.
    theme = Column(String(32), nullable=True)
    # Last onboarding-tour version this user finished or skipped (null = never). The tour shows what is newer.
    tour_version = Column(Integer, nullable=True)
    carry_debt_forward = Column(Boolean, nullable=False, server_default="true")
    # Options the user hid from pickers/filters, by list: {"expense_categories": ["Mascotas"], ...}.
    # Hidden, never deleted: items already saved with that label keep it.
    hidden_options = Column(JSONB, nullable=False, server_default="{}")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
