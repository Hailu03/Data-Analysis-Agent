"""
Pydantic schemas for DataSource and Semantic Layer API.
"""
from pydantic import BaseModel
from datetime import datetime


# ── DataSource ────────────────────────────────────────────────────────────────
class ConnectionTestRequest(BaseModel):
    name: str = ""
    engine: str
    host: str
    port: int
    database: str
    schema_name: str = "public"
    username: str
    plain_password: str
    extra_params: dict | None = None
    ssl: bool = False


class ConnectionTestResult(BaseModel):
    success: bool
    latency_ms: float | None = None
    error: str | None = None


class DataSourceCreate(BaseModel):
    name: str
    engine: str
    host: str
    port: int
    database: str
    schema_name: str = "public"
    username: str
    plain_password: str
    extra_params: dict | None = None
    ssl: bool = False
    instructions: str | None = None
    sql_samples: list[dict] | None = None



class DataSourceRead(BaseModel):
    id: str
    name: str
    engine: str
    host: str
    port: int
    database: str
    schema_name: str
    username: str
    extra_params: dict | None = None
    ssl: bool = False
    status: str
    instructions: str | None = None
    sql_samples: list[dict] | None = None
    created_at: datetime

    model_config = {"from_attributes": True}
# ── Semantic Layer ────────────────────────────────────────────────────────────
class ColumnRead(BaseModel):
    id: str
    name: str
    data_type: str
    description: str
    is_primary_key: bool
    is_nullable: bool
    model_config = {"from_attributes": True}


class RelationshipRead(BaseModel):
    id: str
    from_table_id: str
    from_column: str
    to_table_id: str
    to_column: str
    relation_type: str | None = "Many-to-one"
    description: str | None = ""
    model_config = {"from_attributes": True}


class TableRead(BaseModel):
    id: str
    name: str
    description: str
    pos_x: float
    pos_y: float
    columns: list[ColumnRead] = []
    model_config = {"from_attributes": True}


class SchemaResponse(BaseModel):
    datasource_id: str
    tables: list[TableRead]
    relationships: list[RelationshipRead]


class TableUpdate(BaseModel):
    description: str | None = None
    pos_x: float | None = None
    pos_y: float | None = None


class ColumnUpdate(BaseModel):
    description: str


class RelationshipUpdate(BaseModel):
    relation_type: str | None = None
    description: str | None = None


class RelationshipCreate(BaseModel):
    datasource_id: str
    from_table_id: str
    from_column: str
    to_table_id: str
    to_column: str
    relation_type: str = "Many-to-one"
    description: str = ""


class DataPreviewResponse(BaseModel):
    columns: list[str]
    rows: list[dict]

