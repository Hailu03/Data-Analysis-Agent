import { useState, useMemo } from 'react';
import { 
    Search, 
    Table, 
    Database, 
    ChevronRight, 
    Type, 
    Hash, 
    Clock, 
    Link as LinkIcon, 
    ArrowRight,
    Target,
    BarChart3,
    Sigma,
    Layers,
    Edit2,
    Trash2
} from 'lucide-react';
import styles from './SemanticSidebar.module.css';
import type { SchemaResponse, ViewRead } from '../../types/semantic';

interface SemanticSidebarProps {
    schema: SchemaResponse | null;
    onLocateTable: (tableId: string) => void;
    isOpen: boolean;
    onAddMetric: () => void;
    onEditMetric: (metric: any) => void;
    onDeleteMetric: (id: string) => void;
    onAddCalcGroup: () => void;
    onAddCalcItem: (groupId: string) => void;
    onAddView: () => void;
    onEditView: (view: ViewRead) => void;
    onDeleteView: (id: string) => void;
    connectionEngine?: string;
}

const ColumnIcon = ({ type }: { type: string }) => {
    const t = type.toLowerCase();
    if (t.includes('int') || t.includes('decimal') || t.includes('float') || t.includes('double') || t.includes('numeric')) {
        return <Hash size={12} className={styles.colTypeIcon} />;
    }
    if (t.includes('date') || t.includes('time') || t.includes('timestamp')) {
        return <Clock size={12} className={styles.colTypeIcon} />;
    }
    return <Type size={12} className={styles.colTypeIcon} />;
};

export default function SemanticSidebar({ 
    schema, 
    onLocateTable, 
    isOpen,
    onAddMetric,
    onEditMetric,
    onDeleteMetric,
    onAddCalcGroup,
    onAddCalcItem,
    onAddView,
    onEditView,
    onDeleteView,
    connectionEngine
}: SemanticSidebarProps) {
    const [search, setSearch] = useState('');
    const [expandedTables, setExpandedTables] = useState<Set<string>>(new Set());

    const toggleTable = (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        const newSet = new Set(expandedTables);
        if (newSet.has(id)) newSet.delete(id);
        else newSet.add(id);
        setExpandedTables(newSet);
    };

    const filteredTables = useMemo(() => {
        if (!schema) return [];
        if (!search) return schema.tables;
        const s = search.toLowerCase();
        return schema.tables.filter(t => 
            t.name.toLowerCase().includes(s) || 
            t.columns.some(c => c.name.toLowerCase().includes(s))
        );
    }, [schema, search]);

    if (!isOpen) return <div className={`${styles.sidebar} ${styles.sidebarClosed}`} />;

    return (
        <div className={styles.sidebar}>
            <div className={styles.header}>
                <div className={styles.headerTop}>
                    <h3 className={styles.headerTitle}>
                        <Database size={16} />
                        Metadata Explorer
                    </h3>
                </div>
                <div className={styles.searchWrapper}>
                    <Search size={14} className={styles.searchIcon} />
                    <input 
                        className={styles.searchInput}
                        placeholder="Search tables or columns..."
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                    />
                </div>
            </div>

            <div className={styles.content}>
                {/* Models Section */}
                <div className={styles.section}>
                    <div className={styles.sectionTitle}>
                        <span>Models</span>
                        <span className={styles.count}>{filteredTables.length}</span>
                    </div>

                    {filteredTables.length === 0 && (
                        <div className={styles.noResults}>No tables found</div>
                    )}

                    {filteredTables.map(table => {
                        const isExpanded = expandedTables.has(table.id);
                        const tableRels = schema?.relationships.filter(
                            r => r.from_table_id === table.id || r.to_table_id === table.id
                        ) || [];

                        return (
                            <div key={table.id} className={styles.tableItem}>
                                <div 
                                    className={`${styles.tableHeader} ${isExpanded ? styles.tableHeaderActive : ''}`}
                                    onClick={() => onLocateTable(table.id)}
                                >
                                    <ChevronRight 
                                        size={14} 
                                        className={`${styles.chevron} ${isExpanded ? styles.chevronOpen : ''}`}
                                        onClick={(e) => toggleTable(table.id, e)}
                                    />
                                    <Table size={14} className={styles.tableIcon} />
                                    <span className={styles.tableName}>{table.name}</span>
                                    <button 
                                        className={styles.locateBtn}
                                        title="Locate on canvas"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onLocateTable(table.id);
                                        }}
                                    >
                                        <Target size={12} />
                                    </button>
                                </div>

                                {isExpanded && (
                                    <div className={styles.tableDetails}>
                                        {/* Columns */}
                                        <div className={styles.detailGroup}>
                                            <span className={styles.groupLabel}>COLUMNS</span>
                                            {table.columns.map(col => (
                                                <div key={col.id} className={styles.columnItem}>
                                                    <ColumnIcon type={col.data_type} />
                                                    <span className={`${styles.colName} ${col.is_primary_key ? styles.colNamePK : ''}`}>
                                                        {col.name}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>

                                        {/* Relationships */}
                                        {tableRels.length > 0 && (
                                            <div className={styles.detailGroup}>
                                                <span className={styles.groupLabel}>RELATIONSHIPS</span>
                                                {tableRels.map(rel => {
                                                    const isOut = rel.from_table_id === table.id;
                                                    const targetId = isOut ? rel.to_table_id : rel.from_table_id;
                                                    const targetName = schema?.tables.find(t => t.id === targetId)?.name || 'Unknown';
                                                    return (
                                                        <div key={rel.id} className={styles.relItem}>
                                                            <LinkIcon size={10} />
                                                            <span>{isOut ? rel.from_column : rel.to_column}</span>
                                                            <ArrowRight size={10} className={styles.relArrow} />
                                                            <span 
                                                                className={styles.relTarget}
                                                                onClick={() => onLocateTable(targetId)}
                                                            >
                                                                {targetName}
                                                            </span>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>

                {/* Views Section */}
                <div className={styles.section}>
                    <div className={styles.sectionTitle}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Layers size={14} />
                            <span>Views</span>
                        </div>
                        <span className={styles.count}>{schema?.views?.length || 0}</span>
                    </div>

                    {!schema?.views?.length ? (
                        <div className={styles.noResults}>No views defined</div>
                    ) : (
                        <div className={styles.metricsList}>
                            {schema.views.map((view) => (
                                <div key={view.id} className={styles.metricItem}>
                                    <div className={styles.metricContent}>
                                        <div className={styles.metricHeader}>
                                            <span className={styles.metricName}>{view.name}</span>
                                            <div className={styles.metricActions}>
                                                <button 
                                                    className={styles.actionBtn} 
                                                    title="Edit"
                                                    onClick={() => onEditView(view)}
                                                >
                                                    <Edit2 size={12} />
                                                </button>
                                                <button 
                                                    className={styles.actionBtn} 
                                                    title="Delete"
                                                    onClick={() => onDeleteView(view.id)}
                                                >
                                                    <Trash2 size={12} className={styles.deleteIcon} />
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                    <button className={styles.addSectionBtn} onClick={onAddView}>
                        + Add View
                    </button>
                </div>

                {/* Metrics Section */}
                <div className={styles.section}>
                    <div className={styles.sectionTitle}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <BarChart3 size={14} />
                            <span>Metrics</span>
                        </div>
                        <span className={styles.count}>{schema?.metrics.length || 0}</span>
                    </div>

                    {(!schema?.metrics || schema.metrics.length === 0) && (
                        <div className={styles.noResults}>No metrics defined</div>
                    )}

                    {schema?.metrics.map(metric => (
                        <div 
                            key={metric.id} 
                            className={styles.metricItem} 
                            title={metric.expression}
                            onClick={() => onEditMetric(metric)}
                        >
                            <Sigma size={12} className={styles.metricIcon} />
                            <div className={styles.metricInfo}>
                                <span className={styles.metricName}>{metric.name}</span>
                                <span className={styles.metricDesc}>{metric.description || 'No description'}</span>
                            </div>
                        </div>
                    ))}
                    
                    <button className={styles.addSectionBtn} onClick={onAddMetric}>
                        + Add Metric
                    </button>
                </div>

                {/* Calculation Groups Section - ONLY FOR POWER BI */}
                {connectionEngine === 'powerbi' && (
                    <div className={styles.section}>
                        <div className={styles.sectionTitle}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <Layers size={14} />
                                <span>Calc Groups</span>
                            </div>
                            <span className={styles.count}>{schema?.calculation_groups.length || 0}</span>
                        </div>

                        {(!schema?.calculation_groups || schema.calculation_groups.length === 0) && (
                            <div className={styles.noResults}>No groups defined</div>
                        )}

                        {schema?.calculation_groups.map(group => (
                            <div key={group.id} className={styles.groupItem}>
                                <div className={styles.groupHeader} onClick={() => onAddCalcItem(group.id)} style={{ cursor: 'pointer' }}>
                                    <span className={styles.groupName}>{group.name}</span>
                                </div>
                                <div className={styles.calcItems}>
                                    {group.items.map(item => (
                                        <div key={item.id} className={styles.calcItem} title={item.expression}>
                                            <ArrowRight size={10} />
                                            <span>{item.name}</span>
                                        </div>
                                    ))}
                                    <button className={styles.addItemBtn} onClick={() => onAddCalcItem(group.id)}>
                                        + Add Item
                                    </button>
                                </div>
                            </div>
                        ))}

                        <button className={styles.addSectionBtn} onClick={onAddCalcGroup}>
                            + New Group
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
