from pydantic import BaseModel
from typing import Optional

class UserSettingBase(BaseModel):
    theme: str = "dark"
    language: str = "vi"

class UserSettingUpdate(BaseModel):
    theme: Optional[str] = None
    language: Optional[str] = None

class UserSettingRead(UserSettingBase):
    id: str
    user_id: str

    class Config:
        from_attributes = True
