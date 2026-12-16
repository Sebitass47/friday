"""Minimal OAuth 2.1 server (public clients + PKCE) that only grants access to /mcp.

Tokens are random strings, not JWTs, so they are useless against the rest of the API.
"""
import base64
import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.oauth import OAuthClient, OAuthGrant
from app.models.user import User

BASE_URL = os.getenv("PUBLIC_BASE_URL", "https://sebitass47.com").rstrip("/")
# Only Claude may receive authorization codes; this is what stops someone registering their own site
ALLOWED_REDIRECTS = {
    "https://claude.ai/api/mcp/auth_callback",
    "https://claude.com/api/mcp/auth_callback",
}
MAX_CLIENTS = 200
CODE_TTL = timedelta(minutes=5)
ACCESS_TTL = timedelta(hours=1)
REFRESH_TTL = timedelta(days=90)


class OAuthError(Exception):
    def __init__(self, error: str, description: str = "", status: int = 400):
        super().__init__(description or error)
        self.error, self.description, self.status = error, description, status


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _hash(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def rate_limit(bucket: str, limit: int, seconds: int) -> None:
    """Fails closed: without Redis nobody can try passwords here."""
    try:
        import redis
        r = redis.Redis.from_url(os.getenv("REDIS_URL", "redis://redis:6379/0"))
        key = f"oauth:{bucket}"
        n = r.incr(key)
        if n == 1:
            r.expire(key, seconds)
    except Exception:
        raise OAuthError("temporarily_unavailable", "Inténtalo más tarde", 503)
    if n > limit:
        raise OAuthError("slow_down", "Demasiados intentos, espera unos minutos", 429)


def register_client(db: Session, name: str, redirect_uris: list) -> OAuthClient:
    if not redirect_uris or any(u not in ALLOWED_REDIRECTS for u in redirect_uris):
        raise OAuthError("invalid_redirect_uri", "redirect_uri no permitida")
    if db.query(OAuthClient).count() >= MAX_CLIENTS:
        # drop registrations nobody ever authorized
        used = db.query(OAuthGrant.client_id)
        db.query(OAuthClient).filter(~OAuthClient.id.in_(used)).delete(synchronize_session=False)
    client = OAuthClient(id=secrets.token_urlsafe(24), name=name[:120] or "Cliente", redirect_uris=redirect_uris)
    db.add(client)
    db.commit()
    return client


def check_authorization_request(db: Session, client_id: str, redirect_uri: str, response_type: str,
                                challenge: str, method: str) -> OAuthClient:
    client = db.get(OAuthClient, client_id) if client_id else None
    if not client or redirect_uri not in client.redirect_uris or redirect_uri not in ALLOWED_REDIRECTS:
        raise OAuthError("invalid_request", "Cliente o redirect_uri inválidos")
    if response_type != "code" or method != "S256" or not 43 <= len(challenge) <= 128:
        raise OAuthError("invalid_request", "Se requiere response_type=code con PKCE S256")
    return client


def create_code(db: Session, user_id: UUID, client_id: str, redirect_uri: str, challenge: str) -> str:
    # one live authorization per user and client; also clears abandoned codes
    db.query(OAuthGrant).filter(OAuthGrant.user_id == user_id, OAuthGrant.client_id == client_id).delete()
    code = secrets.token_urlsafe(32)
    db.add(OAuthGrant(user_id=user_id, client_id=client_id, code_hash=_hash(code), code_challenge=challenge,
                      redirect_uri=redirect_uri, code_expires_at=_now() + CODE_TTL))
    db.commit()
    return code


def _issue(db: Session, grant: OAuthGrant) -> dict:
    access, refresh = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
    grant.access_hash, grant.access_expires_at = _hash(access), _now() + ACCESS_TTL
    grant.refresh_hash, grant.refresh_expires_at = _hash(refresh), _now() + REFRESH_TTL
    db.commit()
    return {"access_token": access, "token_type": "Bearer", "expires_in": int(ACCESS_TTL.total_seconds()),
            "refresh_token": refresh, "scope": "friday"}


def exchange_code(db: Session, code: str, client_id: str, redirect_uri: str, verifier: str) -> dict:
    grant = db.query(OAuthGrant).filter(OAuthGrant.code_hash == _hash(code)).with_for_update().first()
    if not grant or grant.client_id != client_id or grant.redirect_uri != redirect_uri or grant.code_expires_at < _now():
        raise OAuthError("invalid_grant", "Código inválido o vencido")
    digest = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    if not hmac.compare_digest(digest, grant.code_challenge or ""):
        raise OAuthError("invalid_grant", "code_verifier incorrecto")
    grant.code_hash = grant.code_challenge = grant.code_expires_at = None
    return _issue(db, grant)


def refresh(db: Session, token: str, client_id: str) -> dict:
    grant = db.query(OAuthGrant).filter(OAuthGrant.refresh_hash == _hash(token)).with_for_update().first()
    if not grant or grant.client_id != client_id or grant.refresh_expires_at < _now():
        raise OAuthError("invalid_grant", "Sesión vencida, vuelve a conectar")
    return _issue(db, grant)


def user_for_token(db: Session, token: str) -> Optional[User]:
    grant = db.query(OAuthGrant).filter(OAuthGrant.access_hash == _hash(token)).first()
    if not grant or grant.access_expires_at < _now():
        return None
    user = db.get(User, grant.user_id)
    if not user or not user.is_active:
        return None
    grant.last_used_at = _now()
    db.commit()
    return user


def list_grants(db: Session, user_id: UUID) -> list:
    rows = (db.query(OAuthGrant, OAuthClient).join(OAuthClient, OAuthClient.id == OAuthGrant.client_id)
            .filter(OAuthGrant.user_id == user_id, OAuthGrant.refresh_hash.isnot(None))
            .order_by(OAuthGrant.created_at.desc()).all())
    return [{"id": str(g.id), "name": c.name, "created_at": g.created_at, "last_used_at": g.last_used_at}
            for g, c in rows]


def revoke(db: Session, user_id: UUID, grant_id: UUID) -> bool:
    n = db.query(OAuthGrant).filter(OAuthGrant.id == grant_id, OAuthGrant.user_id == user_id).delete()
    db.commit()
    return bool(n)
