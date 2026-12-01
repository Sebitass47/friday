from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.schemas.user_settings import UserSettingsResponse, UserSettingsUpdate
from app.services import settings_service

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get("/", response_model=UserSettingsResponse)
def read_settings(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return UserSettingsResponse(carry_debt_forward=settings_service.carry_debt_forward(db, current_user.id))


@router.put("/", response_model=UserSettingsResponse)
def write_settings(
    data: UserSettingsUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = settings_service.update_settings(db, current_user.id, data)
    return UserSettingsResponse(carry_debt_forward=bool(row.carry_debt_forward))
