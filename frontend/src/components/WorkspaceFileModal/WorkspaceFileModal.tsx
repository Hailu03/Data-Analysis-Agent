import { useState, useEffect } from 'react';
import styles from './WorkspaceFileModal.module.css';
import { X, Upload, Link, Trash2, FileText, Loader2 } from 'lucide-react';
import { workspaceApi } from '../../services/connectionApi';
import { useAuth } from '../../hooks/useAuth';
import { toast } from 'react-hot-toast';

interface WorkspaceFileModalProps {
    open: boolean;
    datasourceId: string | null;
    datasourceName: string | null;
    onClose: () => void;
    onRefresh: () => void;
}

export default function WorkspaceFileModal({ open, datasourceId, datasourceName, onClose, onRefresh }: WorkspaceFileModalProps) {
    const { getValidToken } = useAuth();
    const [files, setFiles] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [gsheetName, setGsheetName] = useState('');
    const [gsheetUrl, setGsheetUrl] = useState('');
    const [tab, setTab] = useState<'files' | 'upload' | 'gsheet'>('files');

    const loadFiles = async () => {
        if (!datasourceId) return;
        setLoading(true);
        try {
            const token = await getValidToken();
            const data = await workspaceApi.listFiles(datasourceId, token);
            setFiles(data);
        } catch (e) {
            toast.error('Không thể tải danh sách tệp');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (open && datasourceId) {
            loadFiles();
            setTab('files');
        }
    }, [open, datasourceId]);

    const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !datasourceId) return;

        setUploading(true);
        try {
            const token = await getValidToken();
            await workspaceApi.uploadFile(datasourceId, file, token);
            toast.success(`Đã tải lên: ${file.name}`);
            loadFiles();
            setTab('files');
            onRefresh(); // Trigger schema sync recommendation
        } catch (e: any) {
            toast.error(`Lỗi tải lên: ${e.message}`);
        } finally {
            setUploading(false);
        }
    };

    const handleAddGSheet = async () => {
        if (!datasourceId || !gsheetUrl || !gsheetName) return;

        setUploading(true);
        try {
            const token = await getValidToken();
            await workspaceApi.addGSheet(datasourceId, gsheetUrl, gsheetName, token);
            toast.success(`Đã thêm link GSheet: ${gsheetName}`);
            setGsheetName('');
            setGsheetUrl('');
            loadFiles();
            setTab('files');
            onRefresh();
        } catch (e: any) {
            toast.error(`Lỗi thêm GSheet: ${e.message}`);
        } finally {
            setUploading(false);
        }
    };

    const handleDelete = async (fileId: string) => {
        if (!confirm('Bạn có chắc chắn muốn xóa tệp này?')) return;
        try {
            const token = await getValidToken();
            await workspaceApi.deleteFile(fileId, token);
            toast.success('Đã xóa tệp');
            loadFiles();
            onRefresh();
        } catch (e) {
            toast.error('Lỗi khi xóa tệp');
        }
    };

    if (!open) return null;

    return (
        <div className={styles.overlay}>
            <div className={styles.modal}>
                <div className={styles.header}>
                    <div>
                        <h2 className={styles.title}>Quản lý Tệp Workspace</h2>
                        <p className={styles.subtitle}>{datasourceName}</p>
                    </div>
                    <button className={styles.closeBtn} onClick={onClose}>
                        <X size={20} />
                    </button>
                </div>

                <div className={styles.tabs}>
                    <button className={tab === 'files' ? styles.tabActive : ''} onClick={() => setTab('files')}>Danh sách tệp</button>
                    <button className={tab === 'upload' ? styles.tabActive : ''} onClick={() => setTab('upload')}>Tải lên file</button>
                    <button className={tab === 'gsheet' ? styles.tabActive : ''} onClick={() => setTab('gsheet')}>Link Google Sheet</button>
                </div>

                <div className={styles.content}>
                    {tab === 'files' && (
                        <div className={styles.fileList}>
                            {loading ? (
                                <div className={styles.loading}><Loader2 className={styles.spin} /> Đang tải...</div>
                            ) : files.length === 0 ? (
                                <div className={styles.empty}>Chưa có tệp nào. Hãy tải lên CSV hoặc Excel!</div>
                            ) : (
                                files.map(file => (
                                    <div key={file.id} className={styles.fileItem}>
                                        <div className={styles.fileInfo}>
                                            <FileText size={18} className={styles.fileIcon} />
                                            <div>
                                                <div className={styles.fileName}>{file.original_name}</div>
                                                <div className={styles.fileMeta}>Bảng: <code>{file.table_name}</code> · {file.file_type}</div>
                                            </div>
                                        </div>
                                        <button className={styles.deleteBtn} onClick={() => handleDelete(file.id)}>
                                            <Trash2 size={16} />
                                        </button>
                                    </div>
                                ))
                            )}
                        </div>
                    )}

                    {tab === 'upload' && (
                        <div className={styles.uploadArea}>
                            <input type="file" id="fileInput" accept=".csv,.xlsx,.xls" onChange={handleUpload} style={{ display: 'none' }} />
                            <label htmlFor="fileInput" className={styles.dropZone}>
                                {uploading ? (
                                    <Loader2 size={32} className={styles.spin} />
                                ) : (
                                    <Upload size={32} />
                                )}
                                <p>{uploading ? 'Đang tải lên...' : 'Bấm để chọn file CSV hoặc Excel'}</p>
                            </label>
                        </div>
                    )}

                    {tab === 'gsheet' && (
                        <div className={styles.form}>
                            <div className={styles.formGroup}>
                                <label>Tên bảng</label>
                                <input type="text" placeholder="Ví dụ: sales_2023" value={gsheetName} onChange={e => setGsheetName(e.target.value)} />
                            </div>
                            <div className={styles.formGroup}>
                                <label>URL Google Sheet</label>
                                <input type="text" placeholder="https://docs.google.com/spreadsheets/d/..." value={gsheetUrl} onChange={e => setGsheetUrl(e.target.value)} />
                                <p className={styles.hint}>Lưu ý: Sheet phải ở chế độ "Bất kỳ ai có liên kết đều có thể xem".</p>
                            </div>
                            <button className={styles.submitBtn} disabled={uploading || !gsheetUrl || !gsheetName} onClick={handleAddGSheet}>
                                {uploading ? <Loader2 size={16} className={styles.spin} /> : <Link size={16} />}
                                Thêm Google Sheet
                            </button>
                        </div>
                    )}
                </div>

                <div className={styles.footer}>
                    <p className={styles.footerHint}>Mẹo: Sau khi thêm tệp, hãy bấm nút "Đồng bộ" để cập nhật Schema.</p>
                    <button className={styles.btnFinish} onClick={onClose}>Hoàn tất</button>
                </div>
            </div>
        </div>
    );
}
