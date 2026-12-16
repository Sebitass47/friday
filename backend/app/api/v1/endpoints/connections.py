from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.services import oauth_service

router = APIRouter(prefix="/connections", tags=["connections"])


@router.get("/")
def list_connections(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return oauth_service.list_grants(db, user.id)


@router.delete("/{grant_id}", status_code=204)
def revoke_connection(grant_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if not oauth_service.revoke(db, user.id, grant_id):
        raise HTTPException(status_code=404, detail="Conexión no encontrada")
