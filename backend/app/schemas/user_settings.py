from typing import Optional
from pydantic import BaseModel


class UserSettingsResponse(BaseModel):
    carry_debt_forward: bool = True


class UserSettingsUpdate(BaseModel):
    carry_debt_forward: Optional[bool] = None
