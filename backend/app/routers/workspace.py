import os
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.ext.asyncio import AsyncSession
from app.db.database import get_db
from app.dependencies.auth import get_current_user
from app.models.auth import UserRead
from app.services.workspace import WorkspaceService
from app.db.crud.workspace_file import workspace_file_crud

router = APIRouter(tags=["workspace"])

@router.post("/{ds_id}/upload")
async def upload_file(
    ds_id: str,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    user: UserRead = Depends(get_current_user)
):
    """Upload một file CSV hoặc Excel vào workspace."""
    try:
        table_name = await WorkspaceService.save_upload(db, ds_id, file)
        return {"status": "success", "table_name": table_name}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/{ds_id}/gsheet")
async def add_gsheet(
    ds_id: str,
    url: str = Form(...),
    name: str = Form(...),
    db: AsyncSession = Depends(get_db),
    user: UserRead = Depends(get_current_user)
):
    """Thêm một link Google Sheet vào workspace (sẽ được cache thành CSV)."""
    try:
        table_name = await WorkspaceService.add_gsheet(db, ds_id, url, name)
        return {"status": "success", "table_name": table_name}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/{ds_id}/files")
async def list_files(
    ds_id: str,
    db: AsyncSession = Depends(get_db),
    user: UserRead = Depends(get_current_user)
):
    """Danh sách các file trong một workspace."""
    files = await workspace_file_crud.get_by_datasource(db, ds_id)
    return files

@router.delete("/files/{file_id}")
async def delete_file(
    file_id: str,
    db: AsyncSession = Depends(get_db),
    user: UserRead = Depends(get_current_user)
):
    """Xóa một file khỏi workspace và xóa cache vật lý."""
    wf = await workspace_file_crud.get(db, file_id)
    if not wf:
        raise HTTPException(status_code=404, detail="File not found")
        
    try:
        if os.path.exists(wf.file_path):
            os.remove(wf.file_path)
    except Exception:
        pass
        
    await workspace_file_crud.remove(db, id=file_id)
    return {"status": "success"}
