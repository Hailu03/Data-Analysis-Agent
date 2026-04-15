import { useState } from 'react';
import { X, Save, Trash2, Link, Loader2 } from 'lucide-react';
import styles from './RelationshipModal.module.css';
import type { RelationshipRead } from '../../types/semantic';

interface RelationshipModalProps {
    relationship: RelationshipRead;
    fromTableName: string;
    toTableName: string;
    onClose: () => void;
    onSave: (id: string, updates: { relation_type: string; description: string }) => Promise<void>;
    onDelete: (id: string) => Promise<void>;
}

const RELATION_TYPES = [
    'MANY_TO_ONE',
    'ONE_TO_MANY',
    'ONE_TO_ONE',
    'MANY_TO_MANY'
];


export default function RelationshipModal({
    relationship,
    fromTableName,
    toTableName,
    onClose,
    onSave,
    onDelete,
}: RelationshipModalProps) {
    const [type, setType] = useState(relationship.relation_type);
    const [description, setDescription] = useState(relationship.description);
    const [loading, setLoading] = useState(false);

    const handleSave = async () => {
        setLoading(true);
        try {
            await onSave(relationship.id, { relation_type: type, description });
            onClose();
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async () => {
        if (!confirm('Bạn có chắc chắn muốn xóa quan hệ này?')) return;
        setLoading(true);
        try {
            await onDelete(relationship.id);
            onClose();
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className={styles.overlay} onClick={onClose}>
            <div className={styles.modal} onClick={e => e.stopPropagation()}>
                <div className={styles.header}>
                    <h3><Link size={18} /> Relationship</h3>
                    <button className={styles.btnClose} onClick={onClose}>
                        <X size={20} />
                    </button>
                </div>

                <div className={styles.body}>
                    <div className={styles.row}>
                        <div className={styles.field}>
                            <span className={styles.label}>From</span>
                            <div className={styles.value}>
                                {fromTableName}.{relationship.from_column}
                            </div>
                        </div>
                        <div className={styles.field}>
                            <span className={styles.label}>To</span>
                            <div className={styles.value}>
                                {toTableName}.{relationship.to_column}
                            </div>
                        </div>
                    </div>

                    <div className={styles.field}>
                        <span className={styles.label}>Type</span>
                        <select 
                            className={styles.select}
                            value={type}
                            onChange={e => setType(e.target.value)}
                        >
                            {RELATION_TYPES.map(t => (
                                <option key={t} value={t}>{t}</option>
                            ))}
                        </select>
                    </div>

                    <div className={styles.field} style={{ marginTop: 20 }}>
                        <span className={styles.label}>Description</span>
                        <textarea
                            className={styles.textarea}
                            placeholder="Mô tả context để giúp Agent hiểu quan hệ này (ví dụ: links order items to product details...)"
                            value={description}
                            onChange={e => setDescription(e.target.value)}
                        />
                    </div>
                </div>

                <div className={styles.footer}>
                    <button 
                        className={styles.btnDelete} 
                        onClick={handleDelete}
                        disabled={loading}
                    >
                        <Trash2 size={16} />
                    </button>
                    <div style={{ flex: 1 }} />
                    <button className={styles.btnCancel} onClick={onClose}>Hủy</button>
                    <button 
                        className={styles.btnSave} 
                        onClick={handleSave}
                        disabled={loading}
                    >
                        {loading ? <Loader2 size={16} className={styles.spin} /> : <Save size={16} />}
                        Lưu thay đổi
                    </button>
                </div>
            </div>
        </div>
    );
}
