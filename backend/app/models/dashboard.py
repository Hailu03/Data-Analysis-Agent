from pydantic import BaseModel
from typing import List, Dict, Any
from datetime import datetime

class DashboardItemBase(BaseModel):
    title: str
    config: Dict[str, Any]
    data: List[Dict[str, Any]]

class DashboardItemCreate(DashboardItemBase):
    pass

class DashboardItemRead(DashboardItemBase):
    id: str
    user_id: str
    added_at: datetime

    class Config:
        from_attributes = True
