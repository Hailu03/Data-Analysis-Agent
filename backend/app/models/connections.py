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


# ── Metrics & Calculation Groups ──────────────────────────────────────────────
class MetricRead(BaseModel):
    id: str
    datasource_id: str
    table_id: str | None
    name: str
    description: str
    expression: str
    format_type: str
    created_at: datetime
    model_config = {"from_attributes": True}


class MetricCreate(BaseModel):
    datasource_id: str
    table_id: str | None = None
    name: str
    description: str = ""
    expression: str
    format_type: str = "Number"


class MetricUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    expression: str | None = None
    format_type: str | None = None


class CalculationItemRead(BaseModel):
    id: str
    group_id: str
    name: str
    description: str
    expression: str
    created_at: datetime
    model_config = {"from_attributes": True}


class CalculationItemCreate(BaseModel):
    name: str
    description: str = ""
    expression: str


class CalculationGroupRead(BaseModel):
    id: str
    datasource_id: str
    name: str
    description: str
    items: list[CalculationItemRead] = []
    created_at: datetime
    model_config = {"from_attributes": True}


class CalculationGroupCreate(BaseModel):
    datasource_id: str
    name: str
    description: str = ""


class CalculationGroupUpdate(BaseModel):
    name: str | None = None
    description: str | None = None


class CalculationItemUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    expression: str | None = None


class ViewRead(BaseModel):
    id: str
    datasource_id: str
    name: str
    query: str
    description: str
    created_at: datetime
    model_config = {"from_attributes": True}

class ViewCreate(BaseModel):
    datasource_id: str
    name: str
    query: str
    description: str = ""

class ViewUpdate(BaseModel):
    name: str | None = None
    query: str | None = None
    description: str | None = None


class SchemaResponse(BaseModel):
    datasource_id: str
    tables: list[TableRead]
    relationships: list[RelationshipRead]
    metrics: list[MetricRead] = []
    calculation_groups: list[CalculationGroupRead] = []
    views: list[ViewRead] = []


class TableUpdate(BaseModel):
    description: str | None = None
    pos_x: float | None = None
    pos_y: float | None = None


class ColumnUpdate(BaseModel):
    description: str | None = None
    is_primary_key: bool | None = None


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

