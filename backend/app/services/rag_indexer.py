import os
import logging
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.db.models.semantic import SemanticTable, SemanticEmbedding, SemanticColumn
from app.core.config import settings
from langchain_google_genai import GoogleGenerativeAIEmbeddings

logger = logging.getLogger(__name__)

# Initialize the embedder
# Needs GEMINI_API_KEY env var
def get_embedder():
    api_key = settings.google_api_key
    if not api_key:
        logger.warning("GEMINI_API_KEY is not set. Vector generation will fail.")
        return None
    return GoogleGenerativeAIEmbeddings(
        model="models/gemini-embedding-001", google_api_key=api_key
    )

async def build_column_document(db: AsyncSession, table: SemanticTable, col: SemanticColumn) -> str:
    """Builds a cohesive document string for a single column."""
    doc_parts = []
    
    doc_parts.append(f"Table Name: {table.name}")
    if table.description:
        doc_parts.append(f"Table Description: {table.description}")
        
    pk_flag = "PRIMARY KEY" if col.is_primary_key else ""
    null_flag = "NULL" if col.is_nullable else "NOT NULL"
    
    doc_parts.append(f"Column Name: {col.name}")
    doc_parts.append(f"Data Type: {col.data_type}")
    doc_parts.append(f"Constraints: {pk_flag} {null_flag}".strip())
    
    if col.description:
        doc_parts.append(f"Column Description: {col.description}")
        
    return "\n".join(doc_parts)

async def build_table_document(table: SemanticTable) -> str:
    """Builds a cohesive document string for a table (no columns)."""
    doc_parts = [f"Table Name: {table.name}"]
    if table.description:
        doc_parts.append(f"Table Description: {table.description}")
    return "\n".join(doc_parts)

async def index_datasource(db: AsyncSession, datasource_id: str):
    """
    Re-generates vector embeddings for all columns in all tables in a given datasource.
    Call this as a background task after schema introspection.
    """
    embedder = get_embedder()
    if not embedder:
        return

    # Find all tables belonging to this datasource
    result = await db.execute(select(SemanticTable).where(SemanticTable.datasource_id == datasource_id))
    tables = result.scalars().all()

    for table in tables:
        # Index table metadata itself
        await index_table_metadata(db, datasource_id, table, embedder, commit=False)
        # Index columns
        await index_columns_for_table(db, datasource_id, table.id, embedder, commit=False)
    
    await db.commit()

async def index_table_metadata(db: AsyncSession, datasource_id: str, table: SemanticTable, embedder=None, commit=True):
    """Indexes the table metadata (name + description) as a standalone entry."""
    if embedder is None:
        embedder = get_embedder()
    if not embedder:
        return

    doc_content = await build_table_document(table)
    
    try:
        vector = await embedder.aembed_query(doc_content)
    except Exception as e:
        logger.error(f"Failed to generate embedding for table {table.id}: {e}")
        return

    # Upsert logic for table entry (where column_id is null)
    stmt = select(SemanticEmbedding).where(
        SemanticEmbedding.table_id == table.id,
        SemanticEmbedding.column_id.is_(None)
    )
    result = await db.execute(stmt)
    existing = result.scalar_one_or_none()

    if existing:
        existing.document_content = doc_content
        existing.embedding = vector
    else:
        new_emb = SemanticEmbedding(
            column_id=None,
            table_id=table.id,
            datasource_id=datasource_id,
            document_content=doc_content,
            embedding=vector
        )
        db.add(new_emb)
    
    if commit:
        await db.commit()

async def index_columns_for_table(db: AsyncSession, datasource_id: str, table_id: str, embedder=None, commit=True):
    """Indexes all columns of a single table. Useful for targeted updates."""
    if embedder is None:
        embedder = get_embedder()
    if not embedder:
        return

    # Fetch table and its columns
    from sqlalchemy.orm import selectinload
    stmt = select(SemanticTable).options(
        selectinload(SemanticTable.columns)
    ).where(SemanticTable.id == table_id)
    
    res = await db.execute(stmt)
    table = res.scalar_one_or_none()
    
    if not table or not table.columns:
        return

    for col in table.columns:
        doc_content = await build_column_document(db, table, col)
        
        try:
            vector = await embedder.aembed_query(doc_content)
        except Exception as e:
            logger.error(f"Failed to generate embedding for column {col.id}: {e}")
            continue
            
        # Upsert logic for column
        result = await db.execute(select(SemanticEmbedding).where(SemanticEmbedding.column_id == col.id))
        existing = result.scalar_one_or_none()

        if existing:
            existing.document_content = doc_content
            existing.embedding = vector
        else:
            new_emb = SemanticEmbedding(
                column_id=col.id,
                table_id=table_id,
                datasource_id=datasource_id,
                document_content=doc_content,
                embedding=vector
            )
            db.add(new_emb)
            
    if commit:
        await db.commit()
