import { useState, useEffect } from 'react';
import { X, Save, Trash2, Plus, Info, Layers } from 'lucide-react';
import { toast } from 'react-hot-toast';
import styles from './MetricModal.module.css'; 
import type { CalculationGroupRead, TableRead } from '../../types/semantic';

interface CalculationGroupModalProps {
    group?: CalculationGroupRead | null;
    tables: TableRead[];
    onClose: () => void;
    onSaveGroup: (data: any) => Promise<void>;
    onAddItem: (groupId: string, data: any) => Promise<void>;
    onDeleteItem: (itemId: string) => Promise<void>;
    onDeleteGroup?: (id: string) => Promise<void>;
}

const TEMPLATES = [
    // Time Intelligence
    { name: 'YTD (Year to Date)', expr: "TOTALYTD({{METRIC}}, {{DATE_COL}})", type: 'Thời gian', requiresDate: true },
    { name: 'MTD (Month to Date)', expr: "TOTALMTD({{METRIC}}, {{DATE_COL}})", type: 'Thời gian', requiresDate: true },
    { name: 'YoY (Year over Year Change %)', expr: "DIVIDE({{METRIC}} - CALCULATE({{METRIC}}, SAMEPERIODLASTYEAR({{DATE_COL}})), CALCULATE({{METRIC}}, SAMEPERIODLASTYEAR({{DATE_COL}})))", type: 'Thời gian', requiresDate: true },
    
    // Scaling & Units
    { name: 'In Thousands (K)', expr: "{{METRIC}} / 1000", type: 'Đơn vị', requiresDate: false },
    { name: 'In Millions (M)', expr: "{{METRIC}} / 1000000", type: 'Đơn vị', requiresDate: false },
    { name: 'Percentage (0.00%)', expr: "{{METRIC}} * 100", type: 'Đơn vị', requiresDate: false },

    // Financial / Currency (Demo)
    { name: 'USD to VND (Estimate)', expr: "{{METRIC}} * 25400", type: 'Tài chính', requiresDate: false },
    { name: 'Profit Margin %', expr: "DIVIDE({{METRIC}}, [Total Revenue])", type: 'Tài chính', requiresDate: false },
];

export default function CalculationGroupModal({ 
    group, tables, onClose, onSaveGroup, onAddItem, onDeleteItem, onDeleteGroup 
}: CalculationGroupModalProps) {
    const [name, setName] = useState(group?.name || '');
    const [description, setDescription] = useState(group?.description || '');
    const [loading, setLoading] = useState(false);

    const [newItemName, setNewItemName] = useState('');
    const [newItemExpr, setNewItemExpr] = useState('');
    const [isManual, setIsManual] = useState(false);

    // Sync state when group prop changes (e.g. after update)
    useEffect(() => {
        if (group) {
            setName(group.name);
            setDescription(group.description);
        }
    }, [group]);
    
    const [selectedTemplate, setSelectedTemplate] = useState('');
    // Track the last template applied to auto-update name safely
    const [lastAppliedTemplate, setLastAppliedTemplate] = useState('');

    const [selectedTableId, setSelectedTableId] = useState('');
    const [selectedDateCol, setSelectedDateCol] = useState('');

    const template = TEMPLATES.find(t => t.name === selectedTemplate);
    const selectedTable = tables.find(t => t.id === selectedTableId);

    useEffect(() => {
        if (!isManual && template) {
            let finalExpr = template.expr;
            if (template.requiresDate && selectedDateCol) {
                const tbl = tables.find(t => t.id === selectedTableId);
                const fullCol = tbl ? `${tbl.name}.${selectedDateCol}` : selectedDateCol;
                finalExpr = finalExpr.replace(/{{DATE_COL}}/g, fullCol);
            }
            setNewItemExpr(finalExpr);
            
            // Auto-update name if it's either empty or it matches the previous template's auto-generated name
            const shortTmplName = template.name.split(' (')[0];
            if (!newItemName || newItemName === lastAppliedTemplate) {
                setNewItemName(shortTmplName);
                setLastAppliedTemplate(shortTmplName);
            }
        }
    }, [selectedTemplate, selectedDateCol, selectedTableId, isManual, tables, template]);

    const handleSaveGroup = async () => {
        if (!name) return;
        setLoading(true);
        try {
            // If there's pending item content, try to add it first
            if (newItemName && newItemExpr && group) {
                await onAddItem(group.id, {
                    name: newItemName,
                    expression: newItemExpr,
                    description: ''
                });
            }
            await onSaveGroup({ name, description });
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const handleAddItem = async () => {
        if (!group?.id || !newItemName || !newItemExpr) return;
        setLoading(true);
        try {
            await onAddItem(group.id, { name: newItemName, expression: newItemExpr });
            setNewItemName('');
            setNewItemExpr('');
            setSelectedTemplate('');
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className={styles.overlay} onClick={onClose}>
            <div className={styles.modal} onClick={e => e.stopPropagation()} style={{ width: '90vw', maxWidth: 850 }}>
                <div className={styles.header}>
                    <h2 className={styles.title}>
                        <Layers size={20} className={styles.titleIcon} />
                        {group ? `Nhóm tính toán: ${group.name}` : 'Tạo Calculation Group mới'}
                    </h2>
                    <button className={styles.closeBtn} onClick={onClose}><X size={20} /></button>
                </div>

                <div className={styles.form}>
                    <div className={styles.scrollArea}>
                        <div className={styles.topSection}>
                            <div className={styles.field}>
                                <label>Tên Nhóm (Group Name)</label>
                                <input 
                                    value={name} 
                                    onChange={e => setName(e.target.value)} 
                                    placeholder="Ví dụ: Chỉ số thời gian" 
                                    className={styles.mainInput}
                                />
                            </div>
                            <div className={styles.field}>
                                <label>Mô tả ngắn</label>
                                <input 
                                    value={description} 
                                    onChange={e => setDescription(e.target.value)} 
                                    placeholder="Mô tả mục đích..." 
                                    className={styles.mainInput}
                                />
                            </div>
                        </div>
                        
                        {!group ? (
                            <div className={styles.addItemBox} style={{ alignItems: 'center', textAlign: 'center' }}>
                                <Info size={32} color="#7C3AED" style={{ marginBottom: 8 }} />
                                <p style={{ color: '#F8FAFC', fontWeight: 600, margin: 0 }}>Vui lòng bấm 'Tạo Nhóm' trước khi thêm các biến thể.</p>
                                <button className={styles.saveBtn} onClick={handleSaveGroup} disabled={loading || !name} style={{ width: 'fit-content', margin: '16px auto 0' }}>
                                    <Save size={16} /> Tạo Nhóm
                                </button>
                            </div>
                        ) : (
                            <div className={styles.itemsSection}>
                                {group.items.length > 0 && (
                                    <div className={styles.field} style={{ marginBottom: '32px' }}>
                                        <label>Danh sách biến thể hiện có</label>
                                        <div className={styles.itemsList} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '16px', marginTop: '12px' }}>
                                            {group.items.map(item => (
                                                <div key={item.id} className={styles.itemRow} style={{ padding: '16px 20px' }}>
                                                    <div className={styles.itemInfo} style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxWidth: 'calc(100% - 30px)' }}>
                                                        <span className={styles.itemName} style={{ fontWeight: 600, fontSize: '15px' }}>{item.name}</span>
                                                        <code className={styles.itemExpr} style={{ fontSize: '11px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', width: 'fit-content' }} title={item.expression}>
                                                            {item.expression}
                                                        </code>
                                                    </div>
                                                    <button className={styles.deleteIconBtn} onClick={() => onDeleteItem(item.id)} title="Xóa biến thể" style={{ background: 'transparent', border: 'none', color: '#EF4444', cursor: 'pointer', padding: '6px', transition: 'transform 0.2s' }}>
                                                        <Trash2 size={18} />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                <div className={styles.addItemBox}>
                                    <div className={styles.fieldLabelRow} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                                        <h4 className={styles.subTitle} style={{ margin: 0, fontSize: '18px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '10px', color: '#F8FAFC' }}>
                                            <Plus size={20} color="#7C3AED" /> Thêm biến thể mới
                                        </h4>
                                        <div className={styles.modeTabs}>
                                            <button 
                                                className={`${styles.modeTab} ${!isManual ? styles.modeTabActive : ''}`}
                                                onClick={() => setIsManual(false)}
                                            >Dùng mẫu</button>
                                            <button 
                                                className={`${styles.modeTab} ${isManual ? styles.modeTabActive : ''}`}
                                                onClick={() => setIsManual(true)}
                                            >Tự soạn</button>
                                        </div>
                                    </div>

                                    {!isManual ? (
                                        <div className={styles.templateBuilder} style={{ border: '1px solid rgba(255,255,255,0.05)', background: 'rgba(0,0,0,0.2)', padding: '24px', borderRadius: '20px' }}>
                                            <div className={styles.rowFull}>
                                                <div className={styles.field}>
                                                    <label>Chọn Mẫu (Template)</label>
                                                    <select value={selectedTemplate} onChange={e => setSelectedTemplate(e.target.value)} style={{ width: '100%' }}>
                                                        <option value="">-- Chọn loại tính toán --</option>
                                                        {['Thời gian', 'Đơn vị', 'Tài chính'].map(cat => (
                                                            <optgroup key={cat} label={cat}>
                                                                {TEMPLATES.filter(t => t.type === cat).map(t => (
                                                                    <option key={t.name} value={t.name}>{t.name}</option>
                                                                ))}
                                                            </optgroup>
                                                        ))}
                                                    </select>
                                                </div>
                                            </div>

                                            {template?.requiresDate && (
                                                <div className={styles.row} style={{ marginTop: '24px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
                                                    <div className={styles.field}>
                                                        <label>Bảng chứa ngày</label>
                                                        <select value={selectedTableId} onChange={e => setSelectedTableId(e.target.value)}>
                                                            <option value="">-- Chọn bảng --</option>
                                                            {tables.map(t => (
                                                                <option key={t.id} value={t.id}>{t.name}</option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                    <div className={styles.field}>
                                                        <label>Cột ngày (Date Column)</label>
                                                        <select value={selectedDateCol} onChange={e => setSelectedDateCol(e.target.value)} disabled={!selectedTableId}>
                                                            <option value="">-- Chọn cột --</option>
                                                            {selectedTable?.columns.map(c => (
                                                                <option key={c.id} value={c.name}>{c.name}</option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    ) : (
                                        <div className={styles.field} style={{ marginTop: '8px' }}>
                                            <label>Công thức mẫu (Expression Template)</label>
                                            <textarea 
                                                value={newItemExpr} 
                                                onChange={e => setNewItemExpr(e.target.value)} 
                                                placeholder="Sử dụng {{METRIC}} làm biến giữ chỗ cho Metric gốc"
                                                rows={4}
                                                style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '13px', padding: '16px' }}
                                            />
                                        </div>
                                    )}

                                    <div className={styles.row} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', marginTop: '8px' }}>
                                        <div className={styles.field}>
                                            <label>Tên biến thể</label>
                                            <input value={newItemName} onChange={e => setNewItemName(e.target.value)} placeholder="Ví dụ: YTD" />
                                        </div>
                                        <div className={styles.field}>
                                            <label>Preview Công thức</label>
                                            <div className={styles.itemExpr} style={{ 
                                                padding: '12px 18px', 
                                                height: '52px', 
                                                display: 'flex', 
                                                alignItems: 'center', 
                                                background: 'rgba(124, 58, 237, 0.05)',
                                                border: '1px dashed rgba(124, 58, 237, 0.4)',
                                                borderRadius: '14px',
                                                color: '#A78BFA',
                                                fontFamily: 'JetBrains Mono, monospace',
                                                fontSize: '12px',
                                                overflow: 'hidden',
                                                textOverflow: 'ellipsis',
                                                whiteSpace: 'nowrap'
                                            }}>
                                                {newItemExpr || '...'}
                                            </div>
                                        </div>
                                    </div>
                                    
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px' }}>
                                        <span className={styles.hint} style={{ fontSize: '12px', color: '#64748B' }}>
                                            <Info size={16} color="#64748B" /> <code>{"{{METRIC}}"}</code> là biến giữ chỗ.
                                        </span>
                                        <button 
                                            className={styles.saveBtn} 
                                            onClick={handleAddItem} 
                                            disabled={loading || !newItemName || !newItemExpr}
                                            style={{ padding: '12px 32px', fontSize: '15px' }}
                                        >
                                            <Plus size={18} /> Xác nhận thêm
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                <div className={styles.footer}>
                    {group && onDeleteGroup ? (
                        <button className={styles.deleteBtn} onClick={() => onDeleteGroup(group.id)}>
                            <Trash2 size={16} /> Xóa toàn bộ nhóm
                        </button>
                    ) : <div />}
                    
                    <div className={styles.footerActions}>
                        <button className={styles.cancelBtn} onClick={onClose}>Hủy</button>
                        {group && (
                            <button className={styles.saveBtn} onClick={handleSaveGroup} disabled={loading}>
                                <Save size={18} /> Lưu thay đổi
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
