from uuid import uuid4
from sqlalchemy import Column, String, DateTime, ForeignKey
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.sql import func
from app.core.database import Base


class OAuthClient(Base):
    """An app that registered itself (RFC 7591) to ask for access to the MCP connector."""
    __tablename__ = "oauth_clients"

    id = Column(String(64), primary_key=True)
    name = Column(String(120), nullable=False)
    redirect_uris = Column(JSONB, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class OAuthGrant(Base):
    """One authorization by a user. Secrets are stored only as SHA-256 hashes; deleting the row revokes it."""
    __tablename__ = "oauth_grants"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    client_id = Column(String(64), ForeignKey("oauth_clients.id", ondelete="CASCADE"), nullable=False)
    code_hash = Column(String(64), nullable=True, unique=True)
    code_challenge = Column(String(128), nullable=True)
    redirect_uri = Column(String(500), nullable=True)
    code_expires_at = Column(DateTime(timezone=True), nullable=True)
    access_hash = Column(String(64), nullable=True, unique=True)
    access_expires_at = Column(DateTime(timezone=True), nullable=True)
    refresh_hash = Column(String(64), nullable=True, unique=True)
    refresh_expires_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    last_used_at = Column(DateTime(timezone=True), nullable=True)
