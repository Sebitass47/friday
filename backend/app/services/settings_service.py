from uuid import UUID
from sqlalchemy.orm import Session
from app.models.user_settings import UserSettings
from app.schemas.user_settings import UserSettingsUpdate


def get_settings(db: Session, user_id: UUID) -> UserSettings | None:
    return db.query(UserSettings).filter(UserSettings.user_id == user_id).first()


def carry_debt_forward(db: Session, user_id: UUID) -> bool:
    """No row yet means the default (on)."""
    row = get_settings(db, user_id)
    return True if row is None else bool(row.carry_debt_forward)


def update_settings(db: Session, user_id: UUID, data: UserSettingsUpdate) -> UserSettings:
    row = get_settings(db, user_id)
    if row is None:
        row = UserSettings(user_id=user_id)
        db.add(row)
    if data.carry_debt_forward is not None:
        row.carry_debt_forward = data.carry_debt_forward
    if data.tour_version is not None:
        row.tour_version = data.tour_version
    if data.theme is not None:
        row.theme = data.theme
    if data.hidden_options is not None:
        row.hidden_options = data.hidden_options
    db.commit()
    db.refresh(row)
    return row
