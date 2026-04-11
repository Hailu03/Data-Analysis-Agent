import { useState, useContext, useEffect } from 'react';
import { toast } from 'react-hot-toast';
import { 
    Save, 
    Plus, 
    Trash2, 
    BookOpen, 
    Loader2, 
    Terminal,
    HelpCircle,
    Database
} from 'lucide-react';
import styles from './AdvancedSettingsPage.module.css';
import { WorkspaceContext } from '../../contexts/WorkspaceContext';
import { connectionApi } from '../../services/connectionApi';
import { useAuth } from '../../hooks/useAuth';

type TabType = 'instructions' | 'samples';

export default function AdvancedSettingsPage() {
    const { selectedDs } = useContext(WorkspaceContext);
    const { getValidToken } = useAuth();
    
    const [activeTab, setActiveTab] = useState<TabType>('instructions');
    const [instructions, setInstructions] = useState('');
    const [sqlSamples, setSqlSamples] = useState<{ question: string; sql: string }[]>([]);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (selectedDs) {
            setInstructions(selectedDs.instructions || '');
            setSqlSamples(selectedDs.sql_samples || []);
        }
    }, [selectedDs]);

    const handleAddSample = () => {
        setSqlSamples([...sqlSamples, { question: '', sql: '' }]);
    };

    const handleRemoveSample = (index: number) => {
        setSqlSamples(sqlSamples.filter((_, i) => i !== index));
    };

    const handleSampleChange = (index: number, field: 'question' | 'sql', value: string) => {
        const newSamples = [...sqlSamples];
        newSamples[index][field] = value;
        setSqlSamples(newSamples);
    };

    const handleSave = async () => {
        if (!selectedDs) return;
        
        try {
            setIsSaving(true);
            const token = await getValidToken();
            
            await connectionApi.updateConnection(selectedDs.id, {
                name: selectedDs.name,
                engine: selectedDs.engine,
                host: selectedDs.host ?? '',
                port: selectedDs.port ?? 0,
                database: selectedDs.database ?? '',
                schema_name: selectedDs.schema ?? 'public',
                username: selectedDs.username ?? '',
                plain_password: '', 
                extra_params: selectedDs.extra_params ?? null,
                ssl: selectedDs.ssl ?? false,
                instructions,
                sql_samples: sqlSamples
            } as any, token);

            toast.success('Cài đặt nâng cao đã được lưu thành công!');
        } catch (e) {
            toast.error(`Lỗi khi lưu cài đặt: ${e}`);
        } finally {
            setIsSaving(false);
        }
    };

    if (!selectedDs) return <div className={styles.page}>Vui lòng chọn một nguồn dữ liệu.</div>;

    return (
        <div className={styles.page}>
            <aside className={styles.sidebar}>
                <div className={styles.sidebarTitle}>Cấu hình Agent</div>
                <button 
                    className={`${styles.menuItem} ${activeTab === 'instructions' ? styles.menuItemActive : ''}`}
                    onClick={() => setActiveTab('instructions')}
                >
                    <BookOpen size={18} />
                    Hướng dẫn AI
                </button>
                <button 
                    className={`${styles.menuItem} ${activeTab === 'samples' ? styles.menuItemActive : ''}`}
                    onClick={() => setActiveTab('samples')}
                >
                    <Terminal size={18} />
                    Mẫu SQL
                </button>
                
                <div style={{ marginTop: '2rem' }} className={styles.sidebarTitle}>Dữ liệu nguồn</div>
                <div className={styles.menuItem} style={{ cursor: 'default', opacity: 0.8 }}>
                    <Database size={18} />
                    {selectedDs.engine.toUpperCase()}
                </div>
            </aside>

            <main className={styles.content}>
                <header className={styles.header}>
                    <h1 className={styles.title}>
                        {activeTab === 'instructions' ? '📝 Hướng dẫn AI' : '🚀 Mẫu Câu hỏi SQL'}
                    </h1>
                    <p className={styles.subtitle}>
                        {activeTab === 'instructions' 
                            ? 'Thiết lập các quy tắc và ngữ cảnh nghiệp vụ để AI hiểu dữ liệu của bạn hơn.'
                            : 'Cung cấp các ví dụ thực tế giúp AI học cách truy vấn các bài toán khó.'}
                    </p>
                </header>

                {activeTab === 'instructions' ? (
                    <div className={styles.sectionCard}>
                        <div className={styles.instructionBox}>
                            <p className={styles.labelInfo}>
                                Những quy tắc này sẽ được AI ưu tiên hàng đầu mỗi khi tạo câu lệnh SQL cho nguồn dữ liệu <strong>{selectedDs.name}</strong>.
                            </p>
                            <textarea 
                                className={styles.textarea}
                                placeholder="Ví dụ:
- Luôn sử dụng JOIN với bảng 'customers' để lấy thông tin khách hàng.
- Doanh thu thực tế là cột 'net_amount', không phải 'gross_amount'.
- Nếu người dùng hỏi về 'Active Users', hãy filter những user có 'status' = 1."
                                value={instructions}
                                onChange={(e) => setInstructions(e.target.value)}
                            />
                        </div>
                    </div>
                ) : (
                    <div className={styles.samplesGrid}>
                        {sqlSamples.map((sample, index) => (
                            <div key={index} className={styles.sampleCard}>
                                <div className={styles.sampleTop}>
                                    <span className={styles.badge}>Mẫu số {index + 1}</span>
                                    <button className={styles.removeBtn} onClick={() => handleRemoveSample(index)} title="Xóa mẫu này">
                                        <Trash2 size={18} />
                                    </button>
                                </div>
                                <div className={styles.sampleBody}>
                                    <div className={styles.field}>
                                        <div className={styles.fieldLabel}>
                                            <HelpCircle size={14} /> Câu hỏi của người dùng
                                        </div>
                                        <input 
                                            className={styles.questionInput}
                                            placeholder="Nhập câu hỏi ví dụ..."
                                            value={sample.question}
                                            onChange={(e) => handleSampleChange(index, 'question', e.target.value)}
                                        />
                                    </div>
                                    <div className={styles.field}>
                                        <div className={styles.fieldLabel}>
                                            <Terminal size={14} /> Câu lệnh SQL tương ứng
                                        </div>
                                        <textarea 
                                            className={styles.sqlEditor}
                                            placeholder="SELECT * FROM table..."
                                            value={sample.sql}
                                            onChange={(e) => handleSampleChange(index, 'sql', e.target.value)}
                                        />
                                    </div>
                                </div>
                            </div>
                        ))}
                        
                        <button className={styles.addBtn} onClick={handleAddSample}>
                            <Plus size={20} />
                            Thêm mẫu câu hỏi mới
                        </button>
                    </div>
                )}

                <footer className={styles.footer}>
                    <button className={styles.saveBtn} onClick={handleSave} disabled={isSaving}>
                        {isSaving ? <Loader2 size={20} className={styles.spin} /> : <Save size={20} />}
                        Lưu Thay Đổi
                    </button>
                </footer>
            </main>
        </div>
    );
}
