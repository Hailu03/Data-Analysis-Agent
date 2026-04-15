import React, { useState, useEffect } from 'react';
import { X, Save, Database, Code, FileText } from 'lucide-react';
import styles from './ViewModal.module.css';
import type { ViewCreate, ViewUpdate, ViewRead } from '../../types/semantic';

interface ViewModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (view: ViewCreate | ViewUpdate) => void;
    initialData?: ViewRead | null;
    datasourceId: string;
}

const ViewModal: React.FC<ViewModalProps> = ({ isOpen, onClose, onSave, initialData, datasourceId }) => {
    const [name, setName] = useState('');
    const [query, setQuery] = useState('');
    const [description, setDescription] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        if (initialData) {
            setName(initialData.name);
            setQuery(initialData.query);
            setDescription(initialData.description || '');
        } else {
            setName('');
            setQuery('');
            setDescription('');
        }
    }, [initialData, isOpen]);

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);
        
        try {
            if (initialData) {
                await onSave({
                    name,
                    query,
                    description
                });
            } else {
                await onSave({
                    datasource_id: datasourceId,
                    name,
                    query,
                    description
                });
            }
            onClose();
        } catch (error) {
            console.error('Failed to save view:', error);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className={styles.overlay} onClick={onClose}>
            <div className={styles.modal} onClick={e => e.stopPropagation()} style={{ maxWidth: '800px' }}>
                <div className={styles.header}>
                    <h2 className={styles.title}>
                        <Database size={24} style={{ color: '#3B82F6' }} />
                        {initialData ? 'Chỉnh sửa View' : 'Tạo View mới'}
                    </h2>
                    <button className={styles.closeBtn} onClick={onClose}>
                        <X size={20} />
                    </button>
                </div>
                
                <form onSubmit={handleSubmit} className={styles.form}>
                    <div className={styles.scrollArea}>
                        <div className={styles.field}>
                            <label>
                                <FileText size={14} /> Tên View <span style={{ color: '#EF4444' }}>*</span>
                            </label>
                            <input
                                type="text"
                                required
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Ví dụ: v_active_customers..."
                                autoComplete="off"
                            />
                        </div>
                        
                        <div className={styles.field}>
                            <label>
                                <Code size={14} /> SQL Query <span style={{ color: '#EF4444' }}>*</span>
                            </label>
                            <textarea
                                required
                                className={styles.sqlEditor}
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="SELECT * FROM main.customers WHERE status = 'active'..."
                                spellCheck={false}
                            />
                            <p className={styles.hint}>
                                Hướng dẫn: Nhập câu lệnh SQL cho View. Wren Engine sẽ biến View này thành một Table logic có thể truy vấn và mô hình hóa.
                            </p>
                        </div>

                        <div className={styles.field}>
                            <label>
                                <FileText size={14} /> Mô tả (Không bắt buộc)
                            </label>
                            <textarea
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder="Mô tả mục đích của view này để AI có thể hiểu và sử dụng tốt hơn..."
                                style={{ minHeight: '80px', resize: 'vertical' }}
                            />
                        </div>
                    </div>
                </form>

                <div className={styles.footer}>
                    <button
                        type="button"
                        onClick={onClose}
                        className={styles.cancelBtn}
                    >
                        Hủy bỏ
                    </button>
                    <button
                        type="submit"
                        disabled={isSubmitting || !name || !query}
                        onClick={handleSubmit}
                        className={styles.saveBtn}
                    >
                        <Save size={18} />
                        {isSubmitting ? 'Đang lưu...' : (initialData ? 'Cập nhật View' : 'Tạo View')}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ViewModal;