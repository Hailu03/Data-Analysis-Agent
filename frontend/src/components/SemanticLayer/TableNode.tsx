import { memo, useState, useRef } from 'react';
import { Handle, Position } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';
import { Key, Hash, AlignLeft, Type, Eye } from 'lucide-react';
import styles from './TableNode.module.css';
import type { TableRead, ColumnRead } from '../../types/semantic';

export interface TableNodeData {
    table: TableRead;
    onUpdateDescription: (tableId: string, description: string) => void;
    onUpdateColumnDescription: (columnId: string, description: string, isPk?: boolean) => void;
    onPreview?: (tableId: string, tableName: string) => void;
}

function typeIcon(type: string) {
    const t = type.toLowerCase();
    if (t.includes('int') || t.includes('numeric') || t.includes('float') || t.includes('double') || t.includes('decimal')) return <Hash size={11} />;
    if (t.includes('char') || t.includes('text') || t.includes('varchar')) return <Type size={11} />;
    return <AlignLeft size={11} />;
}

function ColumnRow({
    col,
    tableId,
    onUpdateColumnDescription,
}: {
    col: ColumnRead;
    tableId: string;
    onUpdateColumnDescription: (colId: string, desc: string, isPk?: boolean) => void;
}) {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(col.description);
    const inputRef = useRef<HTMLInputElement>(null);

    const commit = () => {
        setEditing(false);
        if (draft !== col.description) {
            onUpdateColumnDescription(col.id, draft);
        }
    };

    const togglePk = (e: React.MouseEvent) => {
        e.stopPropagation();
        onUpdateColumnDescription(col.id, col.description, !col.is_primary_key);
    };

    return (
        <div className={`${styles.colRow} ${col.is_primary_key ? styles.pkRow : ''}`}>
            {/* Source handle (left) for dragging relationships */}
            <Handle
                type="source"
                position={Position.Left}
                id={`${tableId}-${col.name}-src`}
                className={styles.handle}
            />

            <span 
                className={styles.colIcon} 
                onClick={togglePk}
                title={col.is_primary_key ? "Bỏ đánh dấu Khóa chính" : "Đánh dấu làm Khóa chính"}
            >
                {col.is_primary_key ? <Key size={11} className={styles.pkIcon} /> : typeIcon(col.data_type)}
            </span>

            <span className={styles.colName} title={col.data_type}>{col.name}</span>

            <span className={styles.colType}>{col.data_type.split('(')[0].substring(0, 10)}</span>

            {editing ? (
                <input
                    ref={inputRef}
                    className={styles.descInput}
                    value={draft}
                    onChange={e => setDraft(e.target.value)}
                    onBlur={commit}
                    onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { setDraft(col.description); setEditing(false); } }}
                    autoFocus
                    placeholder="Thêm mô tả…"
                />
            ) : (
                <span
                    className={`${styles.colDesc} ${!draft ? styles.noDesc : ''}`}
                    onClick={() => setEditing(true)}
                    title="Click để sửa mô tả"
                >
                    {draft || 'Thêm mô tả…'}
                </span>
            )}

            {/* Target handle (right) */}
            <Handle
                type="target"
                position={Position.Right}
                id={`${tableId}-${col.name}-tgt`}
                className={styles.handle}
            />
        </div>
    );
}

// NodeProps defaults to NodeProps<Record<string,unknown>> — compatible with NodeTypes
function TableNodeComponent({ data }: NodeProps) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { table, onUpdateDescription, onUpdateColumnDescription, onPreview } = (data as any) as TableNodeData;
    const [editingDesc, setEditingDesc] = useState(false);
    const [draftDesc, setDraftDesc] = useState(table.description);

    const commitDesc = () => {
        setEditingDesc(false);
        if (draftDesc !== table.description) onUpdateDescription(table.id, draftDesc);
    };

    return (
        <div className={styles.node}>
            {/* Table header */}
            <div className={styles.header}>
                <span className={styles.tableName}>📊 {table.name}</span>
                <span className={styles.colCount}>{table.columns.length} </span>
                <button 
                    className={styles.btnPreview} 
                    title="Xem thử dữ liệu"
                    onClick={(e) => {
                        e.stopPropagation();
                        onPreview?.(table.id, table.name);
                    }}
                >
                    <Eye size={14} />
                </button>
            </div>

            {/* Table description */}
            <div className={styles.tableDesc}>
                {editingDesc ? (
                    <input
                        className={styles.descInput}
                        value={draftDesc}
                        onChange={e => setDraftDesc(e.target.value)}
                        onBlur={commitDesc}
                        onKeyDown={e => { if (e.key === 'Enter') commitDesc(); if (e.key === 'Escape') { setDraftDesc(table.description); setEditingDesc(false); } }}
                        autoFocus
                        placeholder="Mô tả bảng…"
                    />
                ) : (
                    <span
                        className={`${styles.descText} ${!draftDesc ? styles.noDesc : ''}`}
                        onClick={() => setEditingDesc(true)}
                    >
                        {draftDesc || 'Thêm mô tả bảng…'}
                    </span>
                )}
            </div>

            {/* Columns */}
            <div className={styles.columns}>
                {table.columns.map(col => (
                    <ColumnRow
                        key={col.id}
                        col={col}
                        tableId={table.id}
                        onUpdateColumnDescription={onUpdateColumnDescription}
                    />
                ))}
            </div>
        </div>
    );
}

export default memo(TableNodeComponent);
