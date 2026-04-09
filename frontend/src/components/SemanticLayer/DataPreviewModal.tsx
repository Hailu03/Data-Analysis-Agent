import { useState, useEffect, useCallback } from 'react';
import { X, Table, Loader2, AlertCircle, Database } from 'lucide-react';
import styles from './DataPreviewModal.module.css';
import { semanticApi } from '../../services/connectionApi';
import { useAuth } from '../../hooks/useAuth';

interface DataPreviewModalProps {
    tableId: string;
    tableName: string;
    onClose: () => void;
}

export default function DataPreviewModal({
    tableId,
    tableName,
    onClose
}: DataPreviewModalProps) {
    const { getValidToken } = useAuth();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [data, setData] = useState<{ columns: string[], rows: any[] }>({ columns: [], rows: [] });
    const [limit, setLimit] = useState(10);

    const fetchData = useCallback(async (currentLimit: number) => {
        setLoading(true);
        setError(null);
        try {
            const token = await getValidToken();
            const res = await semanticApi.getTablePreview(tableId, token, currentLimit);
            setData(res);
        } catch (e: any) {
            console.error(e);
            setError(e.message || 'Failed to load preview data');
        } finally {
            setLoading(false);
        }
    }, [tableId, getValidToken]);

    useEffect(() => {
        fetchData(limit);
    }, [fetchData, limit]);

    const handleLimitChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        setLimit(parseInt(e.target.value));
    };

    return (
        <div className={styles.overlay} onClick={onClose}>
            <div className={styles.modal} onClick={e => e.stopPropagation()}>
                <div className={styles.header}>
                    <h3><Table size={18} /> Preview: {tableName}</h3>
                    <div className={styles.headerRight}>
                        <div className={styles.limitSelector}>
                            <span className={styles.limitLabel}>Rows:</span>
                            <select className={styles.select} value={limit} onChange={handleLimitChange}>
                                <option value={10}>10</option>
                                <option value={50}>50</option>
                                <option value={100}>100</option>
                            </select>
                        </div>
                        <button className={styles.btnClose} onClick={onClose}>
                            <X size={20} />
                        </button>
                    </div>
                </div>

                <div className={styles.body}>
                    {loading ? (
                        <div className={styles.loadingState}>
                            <Loader2 size={32} className={styles.spin} />
                            <p>Đang tải dữ liệu từ nguồn...</p>
                        </div>
                    ) : error ? (
                        <div className={styles.errorState}>
                            <AlertCircle size={32} className={styles.errorIcon} />
                            <p>{error}</p>
                            <button className={styles.select} onClick={() => fetchData(limit)} style={{ marginTop: 10 }}>Thử lại</button>
                        </div>
                    ) : data.rows.length === 0 ? (
                        <div className={styles.emptyState}>
                            <Database size={32} />
                            <p>Không có dữ liệu trong bảng này.</p>
                        </div>
                    ) : (
                        <div className={styles.tableContainer}>
                            <table className={styles.table}>
                                <thead>
                                    <tr>
                                        {data.columns.map(col => (
                                            <th key={col}>{col}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {data.rows.map((row, idx) => (
                                        <tr key={idx}>
                                            {data.columns.map(col => (
                                                <td key={col} title={String(row[col] ?? '')}>
                                                    {row[col] === null ? <em style={{ color: '#64748B' }}>null</em> : String(row[col])}
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                <div className={styles.footer}>
                    <span className={styles.rowCount}>
                        Showing {data.rows.length} rows
                    </span>
                    <div style={{ flex: 1 }} />
                    <button className={styles.select} onClick={onClose}>Đóng</button>
                </div>
            </div>
        </div>
    );
}
