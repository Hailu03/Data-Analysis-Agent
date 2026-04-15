"""
Semantic Layer ORM models.
SemanticTable  → columns of a datasource table
SemanticColumn → individual columns with user-editable descriptions
SemanticRelationship → relationships (FK / 1-N / N-M) between tables
"""
import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from pgvector.sqlalchemy import Vector

from app.db.database import Base


class SemanticTable(Base):
    __tablename__ = "semantic_tables"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    datasource_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("datasources.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    description: Mapped[str] = mapped_column(String(1024), nullable=False, default="")
    pos_x: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    pos_y: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    # Relationships
    datasource: Mapped["DataSource"] = relationship("DataSource", back_populates="tables")  # noqa: F821
    columns: Mapped[list["SemanticColumn"]] = relationship(
        "SemanticColumn", back_populates="table", cascade="all, delete-orphan"
    )
    outgoing_relationships: Mapped[list["SemanticRelationship"]] = relationship(
        "SemanticRelationship",
        foreign_keys="SemanticRelationship.from_table_id",
        cascade="all, delete-orphan",
    )


class SemanticColumn(Base):
    __tablename__ = "semantic_columns"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    table_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("semantic_tables.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    data_type: Mapped[str] = mapped_column(String(64), nullable=False, default="text")
    description: Mapped[str] = mapped_column(String(1024), nullable=False, default="")
    is_primary_key: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_nullable: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    table: Mapped["SemanticTable"] = relationship("SemanticTable", back_populates="columns")


class SemanticRelationship(Base):
    __tablename__ = "semantic_relationships"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    from_table_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("semantic_tables.id", ondelete="CASCADE"), nullable=False
    )
    from_column: Mapped[str] = mapped_column(String(128), nullable=False)
    to_table_id: Mapped[str] = mapped_column(String(36), nullable=False)
    to_column: Mapped[str] = mapped_column(String(128), nullable=False)
    relation_type: Mapped[str] = mapped_column(String(64), nullable=False, default="Many-to-one")  # One-to-one, Many-to-one, etc.
    description: Mapped[str] = mapped_column(String(1024), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class SemanticEmbedding(Base):
    __tablename__ = "semantic_embeddings"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    # The column this embedding belongs to
    column_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("semantic_columns.id", ondelete="CASCADE"), nullable=True
    )
    # Keep table_id as an index for easy grouping
    table_id: Mapped[str] = mapped_column(String(36), index=True, nullable=False)
    
    datasource_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("datasources.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # The cohesive string representation of this specific column
    document_content: Mapped[str] = mapped_column(Text, nullable=False)
    
    # Using models/gemini-embedding-001 vector size (3072)
    embedding = mapped_column(Vector(3072), nullable=False)

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class SemanticMetric(Base):
    __tablename__ = "semantic_metrics"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    datasource_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("datasources.id", ondelete="CASCADE"), nullable=False, index=True
    )
    table_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("semantic_tables.id", ondelete="CASCADE"), nullable=True, index=True
    )
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    description: Mapped[str] = mapped_column(String(1024), nullable=False, default="")
    expression: Mapped[str] = mapped_column(Text, nullable=False)
    format_type: Mapped[str] = mapped_column(String(64), nullable=False, default="Number")  # Number, Currency, Percent
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    table: Mapped["SemanticTable"] = relationship("SemanticTable")


class SemanticCalculationGroup(Base):
    __tablename__ = "semantic_calculation_groups"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    datasource_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("datasources.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    description: Mapped[str] = mapped_column(String(1024), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    items: Mapped[list["SemanticCalculationItem"]] = relationship(
        "SemanticCalculationItem", 
        back_populates="group", 
        cascade="all, delete-orphan",
        lazy="selectin"
    )


class SemanticCalculationItem(Base):
    __tablename__ = "semantic_calculation_items"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    group_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("semantic_calculation_groups.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    description: Mapped[str] = mapped_column(String(1024), nullable=False, default="")
    expression: Mapped[str] = mapped_column(Text, nullable=False)  # e.g. "TOTALYTD({{METRIC}}, 'Date'[Date])"
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    group: Mapped["SemanticCalculationGroup"] = relationship("SemanticCalculationGroup", back_populates="items")


class SemanticView(Base):
    __tablename__ = "semantic_views"
    
    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    datasource_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("datasources.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    query: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str] = mapped_column(String(1024), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
