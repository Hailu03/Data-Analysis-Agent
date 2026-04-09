import os
import shutil
import requests
from typing import List
from fastapi import UploadFile
from sqlalchemy.ext.asyncio import AsyncSession
from app.db.crud.workspace_file import workspace_file_crud, WorkspaceFileCreate

# Đường dẫn lưu trữ tương đối so với app/
ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
UPLOAD_DIR = os.path.join(ROOT_DIR, "storage", "uploads")

os.makedirs(UPLOAD_DIR, exist_ok=True)

class WorkspaceService:
    @staticmethod
    async def save_upload(db: AsyncSession, datasource_id: str, file: UploadFile) -> str:
        """Lưu file upload vào storage và đăng ký vào database."""
        ds_dir = os.path.join(UPLOAD_DIR, datasource_id)
        os.makedirs(ds_dir, exist_ok=True)
        
        # Làm sạch tên file
        safe_filename = file.filename.replace(" ", "_")
        file_path = os.path.join(ds_dir, safe_filename)
        
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
            
        # Xác định loại file và tên bảng mặc định
        ext = os.path.splitext(safe_filename)[1].lower()
        file_type = "csv" if ext == ".csv" else "excel"
        table_name = os.path.splitext(safe_filename)[0].lower()
        
        await workspace_file_crud.create(db, obj_in=WorkspaceFileCreate(
            datasource_id=datasource_id,
            file_type=file_type,
            file_path=file_path,
            original_name=file.filename,
            table_name=table_name
        ))
        
        return table_name

    @staticmethod
    async def add_gsheet(db: AsyncSession, datasource_id: str, url: str, name: str) -> str:
        """Tải dữ liệu từ Google Sheet, lưu thành file CSV nội bộ và đăng ký."""
        # Chuyển đổi link GSheet sang link export CSV
        csv_url = url
        if "/edit" in url:
            csv_url = url.split("/edit")[0] + "/export?format=csv"
            if "gid=" in url:
                # Trích xuất gid nếu có
                import re
                gid_match = re.search(r"gid=(\d+)", url)
                if gid_match:
                    csv_url += f"&gid={gid_match.group(1)}"
        
        ds_dir = os.path.join(UPLOAD_DIR, datasource_id)
        os.makedirs(ds_dir, exist_ok=True)
        
        table_name = name.replace(" ", "_").lower()
        file_path = os.path.join(ds_dir, f"{table_name}.csv")
        
        # Tải và cache dữ liệu
        response = requests.get(csv_url, timeout=30)
        if response.status_code == 200:
            with open(file_path, "wb") as f:
                f.write(response.content)
        else:
            raise Exception(f"Không thể tải Google Sheet (Code: {response.status_code})")

        await workspace_file_crud.create(db, obj_in=WorkspaceFileCreate(
            datasource_id=datasource_id,
            file_type="gsheet",
            file_path=file_path,
            source_url=url,
            original_name=name,
            table_name=table_name
        ))
        return table_name

    @staticmethod
    async def refresh_gsheet(db: AsyncSession, file_id: str):
        """Cập nhật lại cache cho một file Google Sheet."""
        wf = await workspace_file_crud.get(db, file_id)
        if not wf or wf.file_type != "gsheet":
            return
            
        # Giả sử chúng ta lưu URL gốc trong một metadata nào đó, 
        # nhưng hiện tại ta sẽ tải lại nếu file_path là URL hoặc dựa trên logic ban đầu.
        # Để đơn giản, ta cần lưu URL gốc vào bảng WorkspaceFile. (Cần update model)
        pass
