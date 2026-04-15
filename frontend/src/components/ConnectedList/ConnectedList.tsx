import styles from './ConnectedList.module.css';
import type { SavedConnection } from '../../types/datasource';
import { DB_ENGINE_MAP } from '../../constants/dbEngines';
import { Pencil, RefreshCw, Trash2, FolderOpen } from 'lucide-react';

interface ConnectedListProps {
    connections: SavedConnection[];
    onDelete: (id: string) => void;
    onSync: (id: string) => void;
    onEdit: (id: string) => void;
    onManageFiles: (id: string, name: string) => void;
    onSelect: (conn: SavedConnection) => void;
}

export default function ConnectedList({ connections, onDelete, onSync, onEdit, onManageFiles, onSelect }: ConnectedListProps) {
    if (connections.length === 0) return null;

    return (
        <section>
            <div className={styles.sectionLabel}>
                Kết nối đang hoạt động ({connections.length})
            </div>
            <div className={styles.list}>
                {connections.map((conn) => {
                    const engine = DB_ENGINE_MAP[conn.engine] || DB_ENGINE_MAP['workspace'];
                    return (
                        <div key={conn.id} className={styles.item}>
                            <div className={styles.left}>
                                <div className={styles.icon} style={{ background: engine.color }}>
                                    {engine.emoji}
                                </div>
                                <div className={styles.info}>
                                    <h3 className={styles.name}>{conn.name}</h3>
                                    <p className={styles.meta}>
                                        {engine.name} {!(conn.engine === 'workspace' || conn.engine === 'duckdb') && `· ${conn.host}:${conn.port} · ${conn.database}`}
                                    </p>
                                </div>
                            </div>
                            <div className={styles.right}>
                                <div className={`${styles.statusBadge} ${styles[conn.status]}`}>
                                    <span className={styles.dot} />
                                    {conn.status === 'connected' ? 'Đang kết nối' : 'Mất kết nối'}
                                </div>
                                <div className={styles.actions}>
                                    <button 
                                        className={`${styles.iconBtn} ${styles.primary}`} 
                                        onClick={() => onSelect(conn)} 
                                        title="Mở Workspace"
                                    >
                                        <FolderOpen size={16} />
                                        Mở
                                    </button>
                                    <div className={styles.divider} />
                                    <button className={styles.iconBtn} onClick={() => onEdit(conn.id)} title="Chỉnh sửa">
                                        <Pencil size={14} />
                                    </button>
                                    {(conn.engine === 'workspace' || conn.engine === 'duckdb') && (
                                        <button className={`${styles.iconBtn} ${styles.accent}`} onClick={() => onManageFiles(conn.id, conn.name)} title="Quản lý tệp">
                                            <FolderOpen size={14} />
                                        </button>
                                    )}
                                    <button className={styles.iconBtn} onClick={() => onSync(conn.id)} title="Đồng bộ schema">
                                        <RefreshCw size={14} />
                                    </button>
                                    <button
                                        className={`${styles.iconBtn} ${styles.danger}`}
                                        onClick={() => onDelete(conn.id)}
                                        title="Xóa"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </section>
    );
}
