import re
from typing import Dict, List, Optional
from pydantic import BaseModel, field_validator

# Lists whose options can be hidden (the pickers/filters that read them live in the frontend)
HIDEABLE_LISTS = {"expense_categories", "event_labels", "reminder_labels", "note_labels"}


class UserSettingsResponse(BaseModel):
    carry_debt_forward: bool = True
    theme: Optional[str] = None
    hidden_options: Dict[str, List[str]] = {}


class UserSettingsUpdate(BaseModel):
    carry_debt_forward: Optional[bool] = None
    # Any slug: the list of themes lives in the frontend (lib/themes.ts), so adding one needs no backend change
    theme: Optional[str] = None
    hidden_options: Optional[Dict[str, List[str]]] = None

    @field_validator("theme")
    @classmethod
    def _valid_theme(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and not re.fullmatch(r"[a-z0-9-]{1,32}", v):
            raise ValueError("Tema inválido")
        return v

    @field_validator("hidden_options")
    @classmethod
    def _valid_lists(cls, v: Optional[Dict[str, List[str]]]) -> Optional[Dict[str, List[str]]]:
        if v is None:
            return v
        unknown = set(v) - HIDEABLE_LISTS
        if unknown:
            raise ValueError(f"Lista desconocida: {', '.join(sorted(unknown))}")
        return {k: sorted({x.strip() for x in items if x.strip()})[:100] for k, items in v.items()}
