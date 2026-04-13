import { useState, useRef, useEffect } from 'react';
import styles from './ConnectionPanel.module.css';
import type { ConnectionConfig, DbEngine } from '../../types/datasource';
import { DB_ENGINE_MAP } from '../../constants/dbEngines';
import { X, Zap, Save, Loader2, CheckCircle2, XCircle } from 'lucide-react';
import { connectionApi } from '../../services/connectionApi';
import type { ConnectionTestResult } from '../../services/connectionApi';
import { useAuth } from '../../hooks/useAuth';

interface ConnectionPanelProps {
    open: boolean;
    selectedEngine: DbEngine | null;
    initialData?: Omit<ConnectionConfig, 'engine'> | null;
    onClose: () => void;
    onSave: (config: ConnectionConfig) => void;
}

const DEFAULT_FORM: Omit<ConnectionConfig, 'engine'> = {
    name: '',
    host: '',
    port: 5432,
    database: '',
    schema: 'public',
    username: '',
    password: '',
    extra_params: {},
    ssl: false,
};

// Re-export local alias to keep rest of component unchanged
type TestConnectionResult = ConnectionTestResult;


export default function ConnectionPanel({ open, selectedEngine, initialData, onClose, onSave }: ConnectionPanelProps) {
    const { getValidToken } = useAuth();
    const [form, setForm] = useState<Omit<ConnectionConfig, 'engine'>>(DEFAULT_FORM);
    const [testing, setTesting] = useState(false);
    const [testResult, setTestResult] = useState<TestConnectionResult | null>(null);
    const firstInputRef = useRef<HTMLInputElement>(null);

    // Reset when engine changes or initialData changes
    useEffect(() => {
        if (initialData) {
            setForm(initialData);
        } else if (selectedEngine) {
            setForm({ ...DEFAULT_FORM, port: DB_ENGINE_MAP[selectedEngine].defaultPort });
        } else {
            setForm(DEFAULT_FORM);
        }
        setTestResult(null);
    }, [selectedEngine, initialData, open]);

    // Focus first input when panel opens
    useEffect(() => {
        if (open) setTimeout(() => firstInputRef.current?.focus(), 350);
    }, [open]);

    const engineInfo = selectedEngine ? DB_ENGINE_MAP[selectedEngine] : null;

    const handleField = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
        setForm((f) => ({ ...f, [key]: value }));
        setTestResult(null); // invalidate previous test when form changes
    };

    const handleTest = async () => {
        if (!selectedEngine) return;
        setTesting(true);
        setTestResult(null);
        try {
            const token = await getValidToken();
            const result = await connectionApi.testConnection(
                { 
                    ...form, 
                    engine: selectedEngine, 
                    plain_password: form.password, 
                    schema_name: form.schema,
                    extra_params: form.extra_params
                },
                token,
            );
            // Map API response shape to local shape
            setTestResult(result.success
                ? { success: true, latency_ms: result.latency_ms }
                : { success: false, error: result.error });
        } catch (e) {
            setTestResult({ success: false, error: String(e) });
        }
        setTesting(false);
    };

    const isWorkspace = selectedEngine === 'workspace';
    const isPowerBI = selectedEngine === 'powerbi';
    const isBigQuery = selectedEngine === 'bigquery';
    const isSnowflake = selectedEngine === 'snowflake';
    
    const canTest = !isWorkspace && (isBigQuery ? form.password : (form.host && form.database && form.username && form.password)) && selectedEngine;
    const canSave = (isWorkspace || isPowerBI) ? (form.name.length > 2) : testResult?.success;

    const handleSave = () => {
        if (!selectedEngine || (!isWorkspace && !testResult?.success) || (isWorkspace && form.name.length <= 2)) return;

        // Specific overrides for specialized engines
        let finalConfig: ConnectionConfig;
        
        if (isWorkspace) {
            finalConfig = {
                ...DEFAULT_FORM,
                name: form.name,
                engine: selectedEngine,
                host: 'local',
                database: 'workspace.duckdb',
                username: 'admin',
            } as ConnectionConfig;
        } else if (isBigQuery) {
            finalConfig = { 
                ...form, 
                engine: selectedEngine,
                host: 'bigquery.googleapis.com',
                username: 'service_account',
                port: 443 
            };
        } else {
            finalConfig = { ...form, engine: selectedEngine };
        }

        onSave(finalConfig);
        onClose();
        setForm(DEFAULT_FORM);
        setTestResult(null);
    };

    return (
        <>
            {/* Overlay */}
            <div
                className={`${styles.overlay} ${open ? styles.overlayOpen : ''}`}
                onClick={onClose}
                aria-hidden="true"
            />

            {/* Panel */}
            <aside className={`${styles.panel} ${open ? styles.panelOpen : ''}`} role="dialog" aria-modal="true">
                {/* Header */}
                <div className={styles.header}>
                    <div>
                        <h2 className={styles.title}>Cấu hình kết nối</h2>
                        {engineInfo ? (
                            <div className={styles.badge}>
                                <span>{engineInfo.emoji}</span>
                                <span>{engineInfo.name}</span>
                            </div>
                        ) : (
                            <div className={styles.badge}>Chọn loại database ở dưới</div>
                        )}
                    </div>
                    <button className={styles.closeBtn} onClick={onClose} aria-label="Close">
                        <X size={16} />
                    </button>
                </div>

                {/* Body */}
                <div className={styles.body}>
                    <div className={styles.formGroup}>
                        <label>Tên kết nối <span className={styles.req}>*</span></label>
                        <input
                            ref={firstInputRef}
                            type="text"
                            placeholder={isWorkspace ? "Ví dụ: Dự án Phân tích Sales" : "Ví dụ: DW_Financial_Production"}
                            value={form.name}
                            onChange={(e) => handleField('name', e.target.value)}
                        />
                    </div>

                    {isWorkspace ? (
                        <div className={styles.infoBox}>
                            <Zap size={20} style={{ color: 'var(--brand-primary)' }} />
                            <div>
                                <h4 style={{ margin: '0 0 4px 0', fontSize: 14 }}>Chế độ Workspace (Local)</h4>
                                Bạn có thể tải lên nhiều file CSV, Excel hoặc dán link Google Sheet.
                            </div>
                        </div>
                    ) : isPowerBI ? (
                        <>
                            <div className={styles.infoBox} style={{ background: 'rgba(242,200,17,0.05)', borderColor: 'rgba(242,200,17,0.2)' }}>
                                <Zap size={20} style={{ color: '#F2C811' }} />
                                <div>
                                    <h4 style={{ margin: '0 0 4px 0', fontSize: 14 }}>Power BI (Service Principal)</h4>
                                    Cung cấp thông tin Application ID và Secret từ Azure Portal.
                                </div>
                            </div>

                            <div className={styles.formGroup}>
                                <label>Tenant ID <span className={styles.req}>*</span></label>
                                <input
                                    type="text"
                                    placeholder="Ví dụ: 72f988bf-..."
                                    value={form.host}
                                    onChange={(e) => handleField('host', e.target.value)}
                                />
                            </div>

                            <div className={styles.row}>
                                <div className={styles.formGroup}>
                                    <label>Client ID <span className={styles.req}>*</span></label>
                                    <input
                                        type="text"
                                        placeholder="Application ID"
                                        value={form.username}
                                        onChange={(e) => handleField('username', e.target.value)}
                                    />
                                </div>
                                <div className={styles.formGroup}>
                                    <label>Client Secret <span className={styles.req}>*</span></label>
                                    <input
                                        type="password"
                                        placeholder="••••••••"
                                        value={form.password}
                                        onChange={(e) => handleField('password', e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className={styles.formGroup}>
                                <label>Workspace ID <span className={styles.req}>*</span></label>
                                <input
                                    type="text"
                                    placeholder="UUID của Group Workspace"
                                    value={form.extra_params?.workspace_id || ''}
                                    onChange={(e) => handleField('extra_params', { ...form.extra_params, workspace_id: e.target.value })}
                                />
                            </div>

                            <div className={styles.formGroup}>
                                <label>Dataset ID <span className={styles.req}>*</span></label>
                                <input
                                    type="text"
                                    placeholder="UUID của Semantic Model"
                                    value={form.database}
                                    onChange={(e) => handleField('database', e.target.value)}
                                />
                            </div>
                        </>
                    ) : isBigQuery ? (
                        <>
                            <div className={styles.infoBox} style={{ background: 'rgba(251,188,5,0.05)', borderColor: 'rgba(251,188,5,0.2)' }}>
                                <Zap size={20} style={{ color: '#FBBC05' }} />
                                <div>
                                    <h4 style={{ margin: '0 0 4px 0', fontSize: 14 }}>Google BigQuery</h4>
                                    Dán toàn bộ nội dung file JSON của Service Account vào ô bên dưới.
                                </div>
                            </div>

                            <div className={styles.formGroup}>
                                <label>Dataset ID <span className={styles.req}>*</span></label>
                                <input
                                    type="text"
                                    placeholder="Ví dụ: my_dataset_name"
                                    value={form.database}
                                    onChange={(e) => handleField('database', e.target.value)}
                                />
                            </div>

                            <div className={styles.formGroup}>
                                <label>Service Account JSON Key <span className={styles.req}>*</span></label>
                                <textarea
                                    className={styles.jsonArea}
                                    placeholder='{ "type": "service_account", ... }'
                                    value={form.password}
                                    onChange={(e) => handleField('password', e.target.value)}
                                    rows={8}
                                />
                            </div>
                        </>
                    ) : isSnowflake ? (
                        <>
                            <div className={styles.infoBox} style={{ background: 'rgba(41,197,254,0.05)', borderColor: 'rgba(41,197,254,0.2)' }}>
                                <Zap size={20} style={{ color: '#29C5FE' }} />
                                <div>
                                    <h4 style={{ margin: '0 0 4px 0', fontSize: 14 }}>Snowflake Computing</h4>
                                    Nhập Account ID (ví dụ: xy12345.southeast-asia.azure).
                                </div>
                            </div>

                            <div className={styles.formGroup}>
                                <label>Account ID <span className={styles.req}>*</span></label>
                                <input
                                    type="text"
                                    placeholder="xy12345.region.cloud"
                                    value={form.host}
                                    onChange={(e) => handleField('host', e.target.value)}
                                />
                            </div>

                            <div className={styles.row}>
                                <div className={styles.formGroup}>
                                    <label>Warehouse <span className={styles.req}>*</span></label>
                                    <input
                                        type="text"
                                        placeholder="COMPUTE_WH"
                                        value={form.extra_params?.warehouse || ''}
                                        onChange={(e) => handleField('extra_params', { ...form.extra_params, warehouse: e.target.value })}
                                    />
                                </div>
                                <div className={styles.formGroup}>
                                    <label>Role <span className={styles.optional}>(tùy chọn)</span></label>
                                    <input
                                        type="text"
                                        placeholder="ACCOUNTADMIN"
                                        value={form.extra_params?.role || ''}
                                        onChange={(e) => handleField('extra_params', { ...form.extra_params, role: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className={styles.row}>
                                <div className={styles.formGroup}>
                                    <label>Database <span className={styles.req}>*</span></label>
                                    <input
                                        type="text"
                                        placeholder="DB_NAME"
                                        value={form.database}
                                        onChange={(e) => handleField('database', e.target.value)}
                                    />
                                </div>
                                <div className={styles.formGroup}>
                                    <label>Schema <span className={styles.req}>*</span></label>
                                    <input
                                        type="text"
                                        placeholder="PUBLIC"
                                        value={form.schema}
                                        onChange={(e) => handleField('schema', e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className={styles.row}>
                                <div className={styles.formGroup}>
                                    <label>Username <span className={styles.req}>*</span></label>
                                    <input
                                        type="text"
                                        placeholder="Username"
                                        value={form.username}
                                        onChange={(e) => handleField('username', e.target.value)}
                                    />
                                </div>
                                <div className={styles.formGroup}>
                                    <label>Password <span className={styles.req}>*</span></label>
                                    <input
                                        type="password"
                                        placeholder="••••••••"
                                        value={form.password}
                                        onChange={(e) => handleField('password', e.target.value)}
                                    />
                                </div>
                            </div>
                        </>
                    ) : (
                        <>
                            {/* Host + Port */}
                            <div className={styles.row}>
                                <div className={`${styles.formGroup} ${styles.flex2}`}>
                                    <label>Host / IP <span className={styles.req}>*</span></label>
                                    <input
                                        type="text"
                                        placeholder="localhost hoặc 192.168.1.10"
                                        value={form.host}
                                        onChange={(e) => handleField('host', e.target.value)}
                                    />
                                </div>
                                <div className={`${styles.formGroup} ${styles.flex1}`}>
                                    <label>Port <span className={styles.req}>*</span></label>
                                    <input
                                        type="number"
                                        placeholder="5432"
                                        value={form.port}
                                        onChange={(e) => handleField('port', Number(e.target.value))}
                                    />
                                </div>
                            </div>

                            {/* Database */}
                            <div className={styles.formGroup}>
                                <label>Tên database <span className={styles.req}>*</span></label>
                                <input
                                    type="text"
                                    placeholder="Ví dụ: db_financial"
                                    value={form.database}
                                    onChange={(e) => handleField('database', e.target.value)}
                                />
                            </div>

                            {/* Schema */}
                            <div className={styles.formGroup}>
                                <label>Schema <span className={styles.optional}>(tuỳ chọn)</span></label>
                                <input
                                    type="text"
                                    placeholder="public"
                                    value={form.schema}
                                    onChange={(e) => handleField('schema', e.target.value)}
                                />
                            </div>

                            {/* Username + Password */}
                            <div className={styles.row}>
                                <div className={styles.formGroup}>
                                    <label>Username <span className={styles.req}>*</span></label>
                                    <input
                                        type="text"
                                        placeholder="dataagent_readonly"
                                        value={form.username}
                                        onChange={(e) => handleField('username', e.target.value)}
                                    />
                                </div>
                                <div className={styles.formGroup}>
                                    <label>Password <span className={styles.req}>*</span></label>
                                    <input
                                        type="password"
                                        placeholder="••••••••"
                                        value={form.password}
                                        onChange={(e) => handleField('password', e.target.value)}
                                    />
                                </div>
                            </div>

                            {/* SSL */}
                            <button
                                type="button"
                                className={styles.sslToggle}
                                onClick={() => handleField('ssl', !form.ssl)}
                            >
                                <span>🔒 Kết nối SSL/TLS</span>
                                <div className={`${styles.toggle} ${form.ssl ? styles.toggleOn : ''}`} />
                            </button>
                        </>
                    )}

                    {/* Test result */}
                    {testResult && (
                        <div className={`${styles.testResult} ${testResult.success ? styles.success : styles.error}`}>
                            {testResult.success ? (
                                <>
                                    <CheckCircle2 size={16} />
                                    Kết nối thành công! Latency: {testResult.latency_ms ?? '–'}ms · Read-Only mode
                                </>
                            ) : (
                                <>
                                    <XCircle size={16} />
                                    {testResult.error}
                                </>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className={styles.footer}>
                    {!isWorkspace && (
                        <button
                            type="button"
                            className={styles.btnTest}
                            onClick={handleTest}
                            disabled={!canTest || testing}
                        >
                            {testing ? <Loader2 size={14} className={styles.spin} /> : <Zap size={14} />}
                            {testing ? 'Đang kiểm tra…' : 'Test Connection'}
                        </button>
                    )}
                    <button
                        type="button"
                        className={styles.btnSave}
                        onClick={handleSave}
                        disabled={!canSave}
                    >
                        <Save size={14} />
                        Lưu kết nối
                    </button>
                </div>
            </aside>
        </>
    );
}
