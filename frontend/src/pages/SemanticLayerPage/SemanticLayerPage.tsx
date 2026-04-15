import { useState, useCallback, useEffect, useRef } from 'react';
import { toast } from 'react-hot-toast';
import {
    ReactFlow,
    Background,
    Controls,
    MiniMap,
    addEdge,
    useNodesState,
    useEdgesState,
    BackgroundVariant,
    ReactFlowProvider,
    useReactFlow,
    type Node,
    type Edge,
    type Connection,
    type OnNodeDrag,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import styles from './SemanticLayerPage.module.css';
import TableNode from '../../components/SemanticLayer/TableNode';
import RelationshipModal from '../../components/SemanticLayer/RelationshipModal';
import DataPreviewModal from '../../components/SemanticLayer/DataPreviewModal';
import SemanticSidebar from '../../components/SemanticLayer/SemanticSidebar';
import MetricModal from '../../components/SemanticLayer/MetricModal';
import CalculationGroupModal from '../../components/SemanticLayer/CalculationGroupModal';
import ViewModal from '../../components/SemanticLayer/ViewModal';
import type { TableNodeData } from '../../components/SemanticLayer/TableNode';
import { semanticApi } from '../../services/connectionApi';
import type { SchemaResponse, RelationshipRead, MetricRead, CalculationGroupRead, ViewRead, ViewCreate, ViewUpdate } from '../../types/semantic';
import { useAuth } from '../../hooks/useAuth';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { Loader2, RefreshCw, PanelLeftClose, PanelLeftOpen, Database } from 'lucide-react';

const NODE_TYPES = { tableNode: TableNode };

function schemaToFlow(schema: SchemaResponse, callbacks: {
    onUpdateDescription: (id: string, desc: string) => void;
    onUpdateColumnDescription: (id: string, desc: string, isPk?: boolean) => void;
    onPreview: (tableId: string, tableName: string) => void;
}): { nodes: Node[]; edges: Edge[] } {
    const nodes: Node[] = schema.tables.map(t => ({
        id: t.id,
        type: 'tableNode',
        position: { x: t.pos_x, y: t.pos_y },
        data: {
            table: t,
            onUpdateDescription: callbacks.onUpdateDescription,
            onUpdateColumnDescription: callbacks.onUpdateColumnDescription,
            onPreview: callbacks.onPreview,
        } satisfies TableNodeData,
    }));

    const edges: Edge[] = schema.relationships.map(r => ({
        id: r.id,
        source: r.from_table_id,
        target: r.to_table_id,
        sourceHandle: `${r.from_table_id}-${r.from_column}-src`,
        targetHandle: `${r.to_table_id}-${r.to_column}-tgt`,
        label: `${r.from_column} → ${r.to_column} (${r.relation_type})`,
        type: 'smoothstep',
        animated: false,
        style: { stroke: '#7C3AED', strokeWidth: 2 },
        labelStyle: { fill: '#F1F5F9', fontSize: 10, fontWeight: 500 },
        labelBgStyle: { fill: '#7C3AED', fillOpacity: 0.1, stroke: '#7C3AED', strokeWidth: 1 },
        labelBgPadding: [8, 4],
        labelBgBorderRadius: 4,
    }));

    return { nodes, edges };
}

function SemanticLayerContent() {
    const { getValidToken } = useAuth();
    const { selectedDs: workspaceDs } = useWorkspace();
    const { fitView } = useReactFlow();
    const selectedId = workspaceDs?.id ?? '';
    const [loading, setLoading] = useState(false);
    const [schema, setSchema] = useState<SchemaResponse | null>(null);
    const [editingRel, setEditingRel] = useState<RelationshipRead | null>(null);
    const [previewTable, setPreviewTable] = useState<{ id: string; name: string } | null>(null);
    const [isSidebarOpen, setIsSidebarOpen] = useState(true);

    const [editingMetric, setEditingMetric] = useState<MetricRead | null | 'new'>(null);
    const [editingCalcGroup, setEditingCalcGroup] = useState<CalculationGroupRead | null | 'new'>(null);
    const [editingView, setEditingView] = useState<ViewRead | null | 'new'>(null);

    const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
    const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
    const dragTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    // selectedId lấy từ workspace context, không cần load list

    // Callbacks must be stable for React Flow memoisation
    const handleUpdateTableDesc = useCallback(async (tableId: string, description: string) => {
        const token = await getValidToken();
        await semanticApi.updateTable(tableId, { description }, token);
        setSchema(prev => prev ? {
            ...prev,
            tables: prev.tables.map(t => t.id === tableId ? { ...t, description } : t),
        } : prev);
    }, [getValidToken]);

    const handleUpdateColumnDesc = useCallback(async (columnId: string, description: string, isPk?: boolean) => {
        const token = await getValidToken();
        await semanticApi.updateColumn(columnId, description, isPk, token);
        
        // Update local schema state if primary key changed
        if (isPk !== undefined) {
            setSchema(prev => {
                if (!prev) return null;
                return {
                    ...prev,
                    tables: prev.tables.map(t => ({
                        ...t,
                        columns: t.columns.map(c => c.id === columnId ? { ...c, is_primary_key: isPk } : c)
                    }))
                };
            });
        }
    }, [getValidToken]);

    const handleOpenPreview = useCallback((id: string, name: string) => {
        setPreviewTable({ id, name });
    }, []);

    // Load schema when datasource changes
    const loadSchema = useCallback(async (dsId: string) => {
        if (!dsId) return;
        setLoading(true);
        try {
            const token = await getValidToken();
            const data = await semanticApi.getSchema(dsId, token);
            setSchema(data);
            const { nodes: n, edges: e } = schemaToFlow(data, {
                onUpdateDescription: handleUpdateTableDesc,
                onUpdateColumnDescription: handleUpdateColumnDesc,
                onPreview: handleOpenPreview,
            });
            setNodes(n);
            setEdges(e);
        } catch (err) {
            console.error('Failed to load schema', err);
        } finally {
            setLoading(false);
        }
    }, [getValidToken, handleUpdateTableDesc, handleUpdateColumnDesc, setNodes, setEdges]);

    useEffect(() => { if (selectedId) loadSchema(selectedId); }, [selectedId, loadSchema]);

    // Save node position after drag ends (debounced)
    const onNodeDragStop: OnNodeDrag = useCallback(async (_event, node) => {
        if (dragTimer.current) clearTimeout(dragTimer.current);
        dragTimer.current = setTimeout(async () => {
            try {
                const token = await getValidToken();
                await semanticApi.updateTable(node.id, { pos_x: node.position.x, pos_y: node.position.y }, token);
            } catch (e) { console.error('Failed to save position', e); }
        }, 500);
    }, [getValidToken]);

    const onEdgeClick = useCallback((_event: React.MouseEvent, edge: Edge) => {
        const rel = schema?.relationships.find(r => r.id === edge.id);
        if (rel) setEditingRel(rel);
    }, [schema]);

    const handleSaveRelationship = async (id: string, updates: { relation_type: string; description: string }) => {
        const token = await getValidToken();
        const updated = await semanticApi.updateRelationship(id, updates, token);
        setSchema(prev => prev ? {
            ...prev,
            relationships: prev.relationships.map(r => r.id === id ? updated : r)
        } : prev);
        setEdges(eds => eds.map(e => e.id === id ? { 
            ...e, 
            label: `${updated.from_column} → ${updated.to_column} (${updated.relation_type})` 
        } : e));
    };

    const handleDeleteRelationship = async (id: string) => {
        const token = await getValidToken();
        await semanticApi.deleteRelationship(id, token);
        setSchema(prev => prev ? {
            ...prev,
            relationships: prev.relationships.filter(r => r.id !== id)
        } : prev);
        setEdges(eds => eds.filter(e => e.id !== id));
    };

    // Metrics Handlers
    const handleSaveMetric = async (data: any) => {
        if (!schema) return;
        const token = await getValidToken();
        
        if (editingMetric && editingMetric !== 'new') {
            // Update
            const updated = await semanticApi.updateMetric(editingMetric.id, data, token);
            setSchema(prev => prev ? {
                ...prev,
                metrics: prev.metrics.map(m => m.id === updated.id ? updated : m)
            } : prev);
        } else {
            // Create
            const metric = await semanticApi.createMetric({
                ...data,
                datasource_id: schema.datasource_id,
            }, token);
            setSchema(prev => prev ? { ...prev, metrics: [...prev.metrics, metric] } : prev);
        }
    };

    const handleDeleteMetric = async (id: string) => {
        if (!confirm("Xóa metric này?")) return;
        try {
            const token = await getValidToken();
            await semanticApi.deleteMetric(id, token);
            setSchema(prev => prev ? { ...prev, metrics: prev.metrics.filter(m => m.id !== id) } : prev);
            setEditingMetric(null);
        } catch (e) { console.error('Failed to delete metric', e); }
    };

    // Calc Group Handlers
    const handleSaveCalcGroup = async (data: any) => {
        if (!schema) return;
        try {
            const token = await getValidToken();
            
            if (editingCalcGroup && editingCalcGroup !== 'new') {
                // Update
                const updated = await semanticApi.updateCalculationGroup(editingCalcGroup.id, data, token);
                setSchema(prev => prev ? {
                    ...prev,
                    calculation_groups: prev.calculation_groups.map(g => g.id === updated.id ? updated : g)
                } : prev);
                setEditingCalcGroup(updated);
                toast.success('Đã cập nhật thông tin nhóm!');
            } else {
                // Create
                const group = await semanticApi.createCalculationGroup({
                    ...data,
                    datasource_id: schema.datasource_id,
                }, token);
                setSchema(prev => prev ? { ...prev, calculation_groups: [...prev.calculation_groups, group] } : prev);
                setEditingCalcGroup(group); // Switch to editing mode to add items
                toast.success('Đã tạo nhóm tính toán mới!');
            }
        } catch (e) {
            toast.error(`Lỗi: ${e}`);
            console.error(e);
        }
    };

    const handleAddCalcItem = async (groupId: string, data: any) => {
        try {
            const token = await getValidToken();
            const item = await semanticApi.addCalculationItem(groupId, data, token);
            setSchema(prev => {
                if (!prev) return null;
                const newGroups = prev.calculation_groups.map(g => 
                    g.id === groupId ? { ...g, items: [...g.items, item] } : g
                );
                // Also update editingCalcGroup if it's the one we're editing
                if (editingCalcGroup && editingCalcGroup !== 'new' && editingCalcGroup.id === groupId) {
                    setEditingCalcGroup(newGroups.find(g => g.id === groupId) || null);
                }
                return { ...prev, calculation_groups: newGroups };
            });
            toast.success('Đã thêm biến thể mới!');
        } catch (e) { 
            toast.error(`Lỗi thêm biến thể: ${e}`);
            console.error('Failed to add calc item', e); 
        }
    };

    const handleDeleteCalcItem = async (id: string) => {
        try {
            const token = await getValidToken();
            await semanticApi.deleteCalculationItem(id, token);
            setSchema(prev => {
                if (!prev) return null;
                const newGroups = prev.calculation_groups.map(g => ({
                    ...g,
                    items: g.items.filter(i => i.id !== id)
                }));
                // Sync editing state
                if (editingCalcGroup && editingCalcGroup !== 'new') {
                    setEditingCalcGroup(newGroups.find(g => g.id === editingCalcGroup.id) || null);
                }
                return { ...prev, calculation_groups: newGroups };
            });
            toast.success('Đã xóa biến thể.');
        } catch (e) { 
            toast.error(`Lỗi xóa biến thể: ${e}`);
            console.error('Failed to delete calc item', e); 
        }
    };

    const handleDeleteCalcGroup = async (id: string) => {
        if (!confirm("Xóa nhóm tính toán này?")) return;
        try {
            const token = await getValidToken();
            await semanticApi.deleteCalculationGroup(id, token);
            setSchema(prev => prev ? {
                ...prev,
                calculation_groups: prev.calculation_groups.filter(g => g.id !== id)
            } : prev);
            setEditingCalcGroup(null);
            toast.success('Đã xóa nhóm tính toán.');
        } catch (e) { 
            toast.error(`Lỗi xóa nhóm: ${e}`);
            console.error('Failed to delete group', e); 
        }
    };

    const handleAddView = useCallback(() => setEditingView('new'), []);
    
    const handleEditView = useCallback((view: ViewRead) => setEditingView(view), []);
    
    const handleDeleteView = useCallback(async (id: string) => {
        if (!confirm('Bạn có chắc chắn muốn xóa views này?')) return;
        try {
            const token = await getValidToken();
            await semanticApi.deleteView(id, token);
            setSchema(prev => {
                if (!prev) return null;
                return { ...prev, views: prev.views.filter(m => m.id !== id) };
            });
            toast.success('Xóa View thành công');
        } catch (error) {
            console.error('Delete View Error', error);
            toast.error('Lỗi khi xóa View');
        }
    }, [getValidToken]);

    const handleSaveView = useCallback(async (data: ViewCreate | ViewUpdate) => {
        if (!schema) return;
        
        try {
            const token = await getValidToken();
            let saved;
            if (editingView === 'new') {
                saved = await semanticApi.createView(data as ViewCreate, token);
                setSchema(prev => {
                    if (!prev) return null;
                    return { ...prev, views: [...prev.views, saved] };
                });
                toast.success('Tạo View thành công');
            } else if (editingView) {
                saved = await semanticApi.updateView(editingView.id, data as ViewUpdate, token);
                setSchema(prev => {
                    if (!prev) return null;
                    return { ...prev, views: prev.views.map(m => m.id === editingView.id ? saved : m) };
                });
                toast.success('Cập nhật View thành công');
            }
            setEditingView(null);
            // Reload the schema right away so the table node is refreshed from the engine
            loadSchema(schema.datasource_id);
        } catch (error) {
            console.error('Save View Error', error);
            toast.error('Lỗi khi lưu View');
        }
    }, [editingView, schema, getValidToken, loadSchema]);

    // Create relationship when user connects two handles
    const onConnect = useCallback(async (connection: Connection) => {
        if (!connection.source || !connection.target || !schema) return;

        // Parse column names from handle IDs: "{tableId}-{colName}-src"
        const fromCol = connection.sourceHandle?.replace(`${connection.source}-`, '').replace('-src', '') ?? '';
        const toCol = connection.targetHandle?.replace(`${connection.target}-`, '').replace('-tgt', '') ?? '';

        try {
            const token = await getValidToken();
            const rel = await semanticApi.createRelationship({
                datasource_id: schema.datasource_id,
                from_table_id: connection.source,
                from_column: fromCol,
                to_table_id: connection.target,
                to_column: toCol,
            }, token);
            const newEdge: Edge = {
                id: rel.id,
                source: connection.source,
                target: connection.target,
                sourceHandle: connection.sourceHandle ?? undefined,
                targetHandle: connection.targetHandle ?? undefined,
                label: `${fromCol} → ${toCol} (${rel.relation_type})`,
                type: 'smoothstep',
                style: { stroke: '#7C3AED', strokeWidth: 2 },
                labelStyle: { fill: '#F1F5F9', fontSize: 10, fontWeight: 500 },
                labelBgStyle: { fill: '#7C3AED', fillOpacity: 0.1, stroke: '#7C3AED', strokeWidth: 1 },
                labelBgPadding: [8, 4],
                labelBgBorderRadius: 4,
            };
            setEdges(eds => addEdge(newEdge, eds));
            setSchema(prev => prev ? { ...prev, relationships: [...prev.relationships, rel] } : prev);
        } catch (e) { console.error('Failed to create relationship', e); }
    }, [schema, getValidToken, setEdges]);

    const handleLocateTable = useCallback((tableId: string) => {
        fitView({ nodes: [{ id: tableId }], duration: 800, padding: 0.5 });
    }, [fitView]);

    const isEmpty = !loading && schema && schema.tables.length === 0;

    return (
        <div className={styles.page}>
            <SemanticSidebar 
                schema={schema} 
                isOpen={isSidebarOpen} 
                onLocateTable={handleLocateTable}
                onAddMetric={() => setEditingMetric('new')}
                onEditMetric={setEditingMetric}
                onDeleteMetric={handleDeleteMetric}
                onAddCalcGroup={() => setEditingCalcGroup('new')}
                onAddCalcItem={(id) => {
                    const group = schema?.calculation_groups.find(g => g.id === id);
                    if (group) setEditingCalcGroup(group);
                }}
                onAddView={handleAddView}
                onEditView={handleEditView}
                onDeleteView={handleDeleteView}
                connectionEngine={schema?.datasource?.engine?.toLowerCase() || ''}
            />

            <div className={styles.rightCol}>
                {/* Toolbar */}
                <div className={styles.toolbar}>
                    <div>
                        <h1 className={styles.title}>
                            <button 
                                className={styles.btnToggle} 
                                onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                                title={isSidebarOpen ? "Đóng sidebar" : "Mở sidebar"}
                            >
                                {isSidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
                            </button>
                            🧩 Semantic Layer
                        </h1>
                        <p className={styles.sub}>Kéo bảng · Click cột để sửa mô tả · Kéo handle để tạo quan hệ</p>
                    </div>
                    <div className={styles.toolbarRight}>
                        <div className={styles.dsSelector}>
                            <Database size={16} className={styles.dsIcon} />
                            <span className={styles.dsName}>{workspaceDs?.name ?? 'Chưa chọn'}</span>
                        </div>
                        <button className={styles.btnRefresh} onClick={() => loadSchema(selectedId)} disabled={!selectedId || loading}>
                            {loading ? <Loader2 size={14} className={styles.spin} /> : <RefreshCw size={14} />}
                            Làm mới
                        </button>
                    </div>
                </div>

                <div className={styles.main}>
                    {/* Canvas */}
                    <div className={styles.canvas}>
                        {loading && (
                            <div className={styles.loadingOverlay}>
                                <Loader2 size={28} className={styles.spin} />
                                <span>Đang tải schema…</span>
                            </div>
                        )}
                        {isEmpty && (
                            <div className={styles.emptyState}>
                                <p>Chưa có bảng nào. Hãy vào <strong>Kết nối Dữ liệu</strong> → Sync để introspect schema.</p>
                            </div>
                        )}
                        <ReactFlow
                            nodes={nodes}
                            edges={edges}
                            onNodesChange={onNodesChange}
                            onEdgesChange={onEdgesChange}
                            onConnect={onConnect}
                            onNodeDragStop={onNodeDragStop}
                            onEdgeClick={onEdgeClick}
                            nodeTypes={NODE_TYPES}
                            fitView
                            minZoom={0.2}
                            maxZoom={2}
                            deleteKeyCode="Delete"
                            proOptions={{ hideAttribution: true }}
                        >
                            <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#1E293B" />
                            <Controls style={{ background: '#1E293B', border: '1px solid #334155', borderRadius: 8 }} />
                            <MiniMap
                                style={{ background: '#0F172A', border: '1px solid #334155' }}
                                nodeColor="#7C3AED"
                                maskColor="rgba(0,0,0,0.4)"
                            />
                        </ReactFlow>
                    </div>
                </div>
            </div>

            {editingRel && schema && (
                <RelationshipModal
                    relationship={editingRel}
                    fromTableName={schema.tables.find(t => t.id === editingRel.from_table_id)?.name ?? ''}
                    toTableName={schema.tables.find(t => t.id === editingRel.to_table_id)?.name ?? ''}
                    onClose={() => setEditingRel(null)}
                    onSave={handleSaveRelationship}
                    onDelete={handleDeleteRelationship}
                />
            )}

            {previewTable && (
                <DataPreviewModal
                    tableId={previewTable.id}
                    tableName={previewTable.name}
                    onClose={() => setPreviewTable(null)}
                />
            )}

            {editingMetric && (
                <MetricModal
                    metric={editingMetric === 'new' ? null : editingMetric}
                    tables={schema?.tables || []}
                    onClose={() => setEditingMetric(null)}
                    onSave={handleSaveMetric}
                    onDelete={handleDeleteMetric}
                />
            )}

            {editingCalcGroup && (
                <CalculationGroupModal
                    group={editingCalcGroup === 'new' ? null : editingCalcGroup}
                    tables={schema?.tables || []}
                    onClose={() => setEditingCalcGroup(null)}
                    onSaveGroup={handleSaveCalcGroup}
                    onAddItem={handleAddCalcItem}
                    onDeleteItem={handleDeleteCalcItem}
                    onDeleteGroup={handleDeleteCalcGroup}
                />
            )}

            {editingView && schema && (
                <ViewModal
                    isOpen={true}
                    datasourceId={schema.datasource_id}
                    initialData={editingView === 'new' ? null : editingView}
                    onClose={() => setEditingView(null)}
                    onSave={handleSaveView}
                />
            )}
        </div>
    );
}

export default function SemanticLayerPage() {
    return (
        <ReactFlowProvider>
            <SemanticLayerContent />
        </ReactFlowProvider>
    );
}
