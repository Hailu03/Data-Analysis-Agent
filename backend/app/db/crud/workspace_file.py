from typing import List, Optional
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.db.models.workspace_file import WorkspaceFile
from app.db.crud.base import CRUDBase
from pydantic import BaseModel

class WorkspaceFileCreate(BaseModel):
    datasource_id: str
    file_type: str
    file_path: str
    source_url: Optional[str] = None
    original_name: str
    table_name: str
    status: str = "active"

class WorkspaceFileUpdate(BaseModel):
    table_name: Optional[str] = None
    status: Optional[str] = None

class CRUDWorkspaceFile(CRUDBase[WorkspaceFile, WorkspaceFileCreate, WorkspaceFileUpdate]):
    async def get_by_datasource(self, db: AsyncSession, datasource_id: str) -> List[WorkspaceFile]:
        stmt = select(WorkspaceFile).where(WorkspaceFile.datasource_id == datasource_id)
        res = await db.execute(stmt)
        return res.scalars().all()

workspace_file_crud = CRUDWorkspaceFile(WorkspaceFile)
