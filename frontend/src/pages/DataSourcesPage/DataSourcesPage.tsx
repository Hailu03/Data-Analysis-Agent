import { useState, useEffect, useCallback, useRef } from 'react';
import { toast } from 'react-hot-toast';
import styles from './DataSourcesPage.module.css';
import DbCard from '../../components/DbCard/DbCard';
import ConnectedList from '../../components/ConnectedList/ConnectedList';
import ConnectionPanel from '../../components/ConnectionPanel/ConnectionPanel';
import { DB_ENGINES } from '../../constants/dbEngines';
import type { ConnectionConfig, DbEngine, SavedConnection } from '../../types/datasource';
import { connectionApi } from '../../services/connectionApi';
import type { DataSourceRead } from '../../services/connectionApi';
import { useAuth } from '../../hooks/useAuth';
import { Plus, Loader2 } from 'lucide-react';
import WorkspaceFileModal from '../../components/WorkspaceFileModal/WorkspaceFileModal';

function mapToSaved(ds: DataSourceRead): SavedConnection {
    return {
        id: ds.id,
        name: ds.name,
        engine: ds.engine as SavedConnection['engine'],
        host: ds.host,
        port: ds.port,
        database: ds.database,
        schema: ds.schema_name,
        username: ds.username,
        status: ds.status as SavedConnection['status'],
        extra_params: ds.extra_params,
        ssl: ds.ssl,
        instructions: ds.instructions,
        sql_samples: ds.sql_samples,
        createdAt: ds.created_at.slice(0, 10),
    };
}

interface DataSourcesPageProps {
    onSelectDs: (conn: SavedConnection) => void;
}

export default function DataSourcesPage({ onSelectDs }: DataSourcesPageProps) {
    const { getValidToken } = useAuth();
    const [connections, setConnections] = useState<SavedConnection[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedEngine, setSelectedEngine] = useState<DbEngine | null>(null);
    const [panelOpen, setPanelOpen] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [initialPanelData, setInitialPanelData] = useState<Omit<ConnectionConfig, 'engine'> | null>(null);
    
    // Workspace File Modal State
    const [workspaceModalOpen, setWorkspaceModalOpen] = useState(false);
    const [targetWorkspace, setTargetWorkspace] = useState<{ id: string, name: string } | null>(null);

    const catalogRef = useRef<HTMLDivElement>(null);

    // ── Load connections on mount ───────────────────────────────────────────
    const loadConnections = useCallback(async () => {
        try {
            setLoading(true);
            const token = await getValidToken();
            const items = await connectionApi.listConnections(token);
            setConnections(items.map(mapToSaved));
        } catch (e) {
            console.error('Failed to load connections:', e);
        } finally {
            setLoading(false);
        }
    }, [getValidToken]);

    useEffect(() => { loadConnections(); }, [loadConnections]);

    const openPanel = (engine?: DbEngine) => {
        setSelectedEngine(engine ?? null);
        setEditingId(null);
        setInitialPanelData(null);
        setPanelOpen(true);
    };

    const handleQuickAdd = () => {
        catalogRef.current?.scrollIntoView({ behavior: 'smooth' });
        // Subtle blink effect or focus could be added here
    };

    const closePanel = () => {
        setPanelOpen(false);
        setSelectedEngine(null);
        setEditingId(null);
        setInitialPanelData(null);
    };

    const handleSave = async (config: ConnectionConfig) => {
        try {
            const token = await getValidToken();
            const payload = { ...config, plain_password: config.password, schema_name: config.schema };
            
            if (editingId) {
                const updated = await connectionApi.updateConnection(editingId, payload, token);
                setConnections((prev) => prev.map(c => c.id === editingId ? mapToSaved(updated) : c));
            } else {
                const saved = await connectionApi.saveConnection(payload, token);
                setConnections((prev) => [mapToSaved(saved), ...prev]);
            }
            closePanel();
        } catch (e) {
            console.error('Failed to save connection:', e);
            toast.error(`Lỗi khi lưu kết nối: ${e}`);
        }
    };

    const handleDelete = async (id: string) => {
        try {
            const token = await getValidToken();
            await connectionApi.deleteConnection(id, token);
            setConnections((prev) => prev.filter((c) => c.id !== id));
        } catch (e) {
            console.error('Failed to delete connection:', e);
        }
    };

    const handleSync = async (id: string) => {
        try {
            const token = await getValidToken();
            await connectionApi.introspectSchema(id, token);
            toast.success('Schema đã được đồng bộ! Mở Semantic Layer để xem.');
        } catch (e) {
            toast.error(`Lỗi introspect: ${e}`);
        }
    };

    const handleEdit = (id: string) => {
        const conn = connections.find(c => c.id === id);
        if (conn) {
            setSelectedEngine(conn.engine);
            setEditingId(id);
            setInitialPanelData({
                name: conn.name,
                host: conn.host ?? '',
                port: conn.port ?? 0,
                database: conn.database ?? '',
                schema: conn.schema ?? '',
                username: conn.username ?? '',
                password: '', // Force user to re-enter password for security
                ssl: false, // Default SSL if missing
            });
            setPanelOpen(true);
        }
    };

    const handleManageFiles = (id: string, name: string) => {
        setTargetWorkspace({ id, name });
        setWorkspaceModalOpen(true);
    };

    return (
        <div className={styles.page}>
            {/* Page header */}
            <div className={styles.pageHeader}>
                <div>
                    <h1 className={styles.title}>🔌 Kết nối Nguồn Dữ liệu</h1>
                    <p className={styles.subtitle}>Quản lý và cấu hình kết nối tới các cơ sở dữ liệu của bạn</p>
                </div>
                <button className={styles.btnAdd} onClick={handleQuickAdd}>
                    <Plus size={16} />
                    Kết nối nguồn mới
                </button>
            </div>

            <div className={styles.contentLayout}>
                {/* Left: Active connections */}
                <div className={styles.mainSection}>
                    <div className={styles.sectionTitle}>
                        <h3>Kết nối của bạn</h3>
                        <span className={styles.countBadge}>{connections.length}</span>
                    </div>
                    
                    {loading ? (
                        <div className={styles.loaderArea}>
                            <Loader2 size={18} className={styles.spin} /> Đang tải kết nối…
                        </div>
                    ) : (
                        <ConnectedList 
                            connections={connections} 
                            onDelete={handleDelete} 
                            onSync={handleSync} 
                            onEdit={handleEdit} 
                            onManageFiles={handleManageFiles}
                            onSelect={onSelectDs}
                        />
                    )}
                </div>

                {/* Right/Bottom: Engine Catalog */}
                <div className={styles.catalogSection} ref={catalogRef}>
                    <div className={styles.sectionTitle}>
                        <h3>Thư viện nguồn dữ liệu</h3>
                        <p>Chọn một loại database để bắt đầu tích hợp</p>
                    </div>
                    
                    <div className={styles.grid}>
                        {DB_ENGINES.map((engine) => (
                            <DbCard
                                key={engine.id}
                                engine={engine}
                                selected={selectedEngine === engine.id && panelOpen}
                                onClick={() => openPanel(engine.id)}
                            />
                        ))}
                    </div>
                </div>
            </div>

            <ConnectionPanel 
                open={panelOpen} 
                selectedEngine={selectedEngine} 
                initialData={initialPanelData}
                onClose={closePanel} 
                onSave={handleSave} 
            />

            <WorkspaceFileModal
                open={workspaceModalOpen}
                datasourceId={targetWorkspace?.id ?? null}
                datasourceName={targetWorkspace?.name ?? null}
                onClose={() => setWorkspaceModalOpen(false)}
                onRefresh={() => {
                    // Logic to remind user to sync schema
                }}
            />
        </div>
    );
}
