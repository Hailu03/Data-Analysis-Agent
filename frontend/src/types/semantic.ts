// Semantic Layer TypeScript types

export interface ColumnRead {
    id: string;
    name: string;
    data_type: string;
    description: string;
    is_primary_key: boolean;
    is_nullable: boolean;
}

export interface RelationshipRead {
    id: string;
    from_table_id: string;
    from_column: string;
    to_table_id: string;
    to_column: string;
    relation_type: string;
    description: string;
}

export interface TableRead {
    id: string;
    name: string;
    description: string;
    pos_x: number;
    pos_y: number;
    columns: ColumnRead[];
}

export interface SchemaResponse {
    datasource_id: string;
    tables: TableRead[];
    relationships: RelationshipRead[];
    metrics: MetricRead[];
    calculation_groups: CalculationGroupRead[];
    views: ViewRead[];
}

export interface TableUpdate {
    description?: string;
    pos_x?: number;
    pos_y?: number;
}

export interface ColumnUpdate {
    description?: string;
    is_primary_key?: boolean;
}

export interface RelationshipCreate {
    datasource_id: string;
    from_table_id: string;
    from_column: string;
    to_table_id: string;
    to_column: string;
    relation_type?: string;
    description?: string;
}

export interface RelationshipUpdate {
    relation_type?: string;
    description?: string;
}

// ── Metrics & Calculation Groups ──────────────────────────────────────────────

export interface MetricRead {
    id: string;
    datasource_id: string;
    table_id: string | null;
    name: string;
    description: string;
    expression: string;
    format_type: string;
    created_at: string;
}

export interface MetricCreate {
    datasource_id: string;
    table_id?: string | null;
    name: string;
    description?: string;
    expression: string;
    format_type?: string;
}

export interface MetricUpdate {
    name?: string;
    description?: string;
    expression?: string;
    format_type?: string;
}

export interface CalculationItemRead {
    id: string;
    group_id: string;
    name: string;
    description: string;
    expression: string;
    created_at: string;
}

export interface CalculationItemCreate {
    name: string;
    description?: string;
    expression: string;
}

export interface CalculationGroupRead {
    id: string;
    datasource_id: string;
    name: string;
    description: string;
    items: CalculationItemRead[];
    created_at: string;
}

export interface CalculationGroupCreate {
    datasource_id: string;
    name: string;
    description?: string;
}

export interface ViewRead {
    id: string;
    datasource_id: string;
    name: string;
    query: string;
    description: string;
    created_at: string;
}

export interface ViewCreate {
    datasource_id: string;
    name: string;
    query: string;
    description?: string;
}

export interface ViewUpdate {
    name?: string;
    query?: string;
    description?: string;
}
