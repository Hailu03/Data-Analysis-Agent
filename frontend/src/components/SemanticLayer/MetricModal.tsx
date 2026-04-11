import React, { useState, useRef } from 'react';
import { X, Save, Trash2 } from 'lucide-react';
import styles from './MetricModal.module.css';
import type { MetricRead, TableRead } from '../../types/semantic';

interface MetricModalProps {
    metric?: MetricRead | null;
    tables: TableRead[];
    onClose: () => void;
    onSave: (data: any) => Promise<void>;
    onDelete?: (id: string) => Promise<void>;
}

const CONSTANTS = {
    FUNCTIONS: {
        AGG: ['SUM', 'AVG', 'COUNT', 'MAX', 'MIN', 'COUNT_DISTINCT'],
        MATH: ['ABS', 'CBRT', 'CEIL', 'EXP', 'FLOOR', 'LN', 'LOG10', 'ROUND', 'SIGN'],
        STRING: ['LENGTH', 'REVERSE', 'UPPER', 'LOWER', 'TRIM'],
        DATE: ['YEAR', 'MONTH', 'DAY', 'HOUR']
    }
};

export default function MetricModal({ metric, tables, onClose, onSave, onDelete }: MetricModalProps) {
    const [name, setName] = useState(metric?.name || '');
    const [tableId, setTableId] = useState(metric?.table_id || '');
    const [expression, setExpression] = useState(metric?.expression || '');
    const [description, setDescription] = useState(metric?.description || '');
    const [formatType, setFormatType] = useState(metric?.format_type || 'Number');
    const [loading, setLoading] = useState(false);

    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const [activeTab, setActiveTab] = useState<'AGG' | 'MATH' | 'STRING' | 'COLS'>('AGG');

    const selectedTable = tables.find(t => t.id === tableId);
    
    const insertAtCursor = (text: string, cursorOffset: number = 0) => {
        const textarea = textareaRef.current;
        if (!textarea) return;

        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const currentVal = expression;
        
        const newVal = currentVal.substring(0, start) + text + currentVal.substring(end);
        setExpression(newVal);

        setTimeout(() => {
            textarea.focus();
            const newPos = start + text.length + cursorOffset;
            textarea.setSelectionRange(newPos, newPos);
        }, 10);
    };

    const handleFuncClick = (funcName: string) => {
        insertAtCursor(`${funcName}()`, -1);
    };

    const handleColClick = (colName: string) => {
        const prefix = selectedTable ? `${selectedTable.name}.` : '';
        insertAtCursor(`${prefix}${colName}`);
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            await onSave({
                name,
                table_id: tableId || null,
                expression,
                description,
                format_type: formatType
            });
            onClose();
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className={styles.overlay} onClick={onClose}>
            <div className={styles.modal} onClick={e => e.stopPropagation()} style={{ width: '95vw', maxWidth: 900 }}>
                <div className={styles.header}>
                    <h2 className={styles.title}>
                        {metric ? 'Chỉnh sửa Metric' : 'Tạo Metric mới'}
                    </h2>
                    <button className={styles.closeBtn} onClick={onClose}><X size={20} /></button>
                </div>

                <form onSubmit={handleSave} className={styles.form}>
                    <div className={styles.scrollArea}>
                        <div className={styles.topSection} style={{ marginBottom: '8px' }}>
                            <div className={styles.field} style={{ flex: 1 }}>
                                <label>Tên Metric</label>
                                <input 
                                    value={name} 
                                    onChange={e => setName(e.target.value)} 
                                    placeholder="Ví dụ: Lợi nhuận gộp"
                                    required 
                                />
                            </div>
                            <div className={styles.field} style={{ width: 220 }}>
                                <label>Định dạng dữ liệu</label>
                                <select value={formatType} onChange={e => setFormatType(e.target.value)} style={{ width: '100%' }}>
                                    <option value="Number">Số (1,234)</option>
                                    <option value="Currency">Tiền tệ ($)</option>
                                    <option value="Percent">Phần trăm (%)</option>
                                </select>
                            </div>
                        </div>

                        <div className={styles.field}>
                            <label>Bảng chính</label>
                            <select value={tableId} onChange={e => {
                                setTableId(e.target.value);
                            }}>
                                <option value="">Chọn bảng để lấy danh sách cột...</option>
                                {tables.map(t => (
                                    <option key={t.id} value={t.id}>{t.name}</option>
                                ))}
                            </select>
                        </div>

                        <div className={styles.builderLayout}>
                            <div className={styles.formulaSection}>
                                <div className={styles.fieldLabelRow}>
                                    <label>Công thức (Formula Builder)</label>
                                </div>

                                <div className={styles.advancedSpace}>
                                    <textarea 
                                        ref={textareaRef}
                                        value={expression} 
                                        onChange={e => setExpression(e.target.value)} 
                                        placeholder="Gõ công thức hoặc chọn từ thư viện bên cạnh..."
                                        rows={8}
                                        className={styles.mainEditor}
                                    />
                                    <div className={styles.editorToolbar}>
                                        <div style={{ display: 'flex', gap: '8px' }}>
                                            {['+', '-', '*', '/', '(', ')'].map(op => (
                                                <button key={op} type="button" onClick={() => insertAtCursor(` ${op} `)} title={`Chèn ${op}`}>
                                                    {op}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className={styles.librarySection}>
                                <div className={styles.libTabs}>
                                    <button 
                                        type="button" 
                                        className={activeTab === 'AGG' ? styles.tabActive : ''} 
                                        onClick={() => setActiveTab('AGG')}
                                    >Sigma</button>
                                    <button 
                                        type="button"
                                        className={activeTab === 'MATH' ? styles.tabActive : ''} 
                                        onClick={() => setActiveTab('MATH')}
                                    >f(x)</button>
                                    <button 
                                        type="button"
                                        className={activeTab === 'STRING' ? styles.tabActive : ''} 
                                        onClick={() => setActiveTab('STRING')}
                                    >Abc</button>
                                    <button 
                                        type="button"
                                        className={activeTab === 'COLS' ? styles.tabActive : ''} 
                                        onClick={() => setActiveTab('COLS')}
                                    >Cols</button>
                                </div>
                                <div className={styles.libContent}>
                                    <div className={styles.libGrid} style={{ gap: '10px' }}>
                                        {activeTab === 'AGG' && CONSTANTS.FUNCTIONS.AGG.map(f => (
                                            <button key={f} type="button" className={styles.libBtn} onClick={() => handleFuncClick(f)} style={{ padding: '12px 10px' }}>{f}</button>
                                        ))}
                                        {activeTab === 'MATH' && CONSTANTS.FUNCTIONS.MATH.map(f => (
                                            <button key={f} type="button" className={styles.libBtn} onClick={() => handleFuncClick(f)} style={{ padding: '12px 10px' }}>{f}</button>
                                        ))}
                                        {activeTab === 'STRING' && CONSTANTS.FUNCTIONS.STRING.map(f => (
                                            <button key={f} type="button" className={styles.libBtn} onClick={() => handleFuncClick(f)} style={{ padding: '12px 10px' }}>{f}</button>
                                        ))}
                                        {activeTab === 'COLS' && (
                                            selectedTable ? selectedTable.columns.map(c => (
                                                <button key={c.id} type="button" className={styles.colBtn} onClick={() => handleColClick(c.name)} style={{ padding: '12px' }}>{c.name}</button>
                                            )) : <span className={styles.libHint}>Chọn bảng trước</span>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className={styles.field} style={{ marginTop: 20 }}>
                            <label>Xem trước công thức (Preview)</label>
                            <div style={{ 
                                background: '#020617', 
                                padding: '16px', 
                                borderRadius: '12px', 
                                border: '1px solid rgba(124, 58, 237, 0.2)',
                                color: '#A78BFA',
                                fontSize: '14px',
                                fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
                                minHeight: '54px',
                                wordBreak: 'break-all',
                                boxShadow: 'inset 0 4px 12px rgba(0, 0, 0, 0.4)'
                            }}>
                                {expression ? expression : <span style={{ color: '#475569', fontStyle: 'italic' }}>Chưa có công thức...</span>}
                            </div>
                        </div>

                        <div className={styles.field} style={{ marginTop: 24 }}>
                            <label>Mô tả (Dùng để AI hiểu rõ hơn về metric này)</label>
                            <textarea 
                                value={description} 
                                onChange={e => setDescription(e.target.value)} 
                                placeholder="Ví dụ: Tính tổng lợi nhuận sau khi đã trừ đi các loại thuế phí..."
                                rows={2}
                            />
                        </div>
                    </div>

                    <div className={styles.footer}>
                        {metric && onDelete ? (
                            <button 
                                type="button" 
                                className={styles.deleteBtn}
                                onClick={() => onDelete(metric.id)}
                            >
                                <Trash2 size={16} /> Xóa Metric
                            </button>
                        ) : <div />}
                        
                        <div className={styles.footerActions}>
                            <button type="button" className={styles.cancelBtn} onClick={onClose}>Hủy</button>
                            <button type="submit" className={styles.saveBtn} disabled={loading || !expression}>
                                <Save size={18} />
                                {loading ? 'Đang lưu...' : 'Lưu Metric'}
                            </button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
}
