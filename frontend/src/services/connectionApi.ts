import type { 
    SchemaResponse, TableUpdate, ColumnUpdate, RelationshipCreate, RelationshipRead, RelationshipUpdate,
    MetricRead, MetricCreate, MetricUpdate,
    CalculationGroupRead, CalculationGroupCreate, CalculationItemRead, CalculationItemCreate,
    ViewRead, ViewCreate, ViewUpdate
} from '../types/semantic';

const BASE_URL = import.meta.env.VITE_API_URL ?? '';

async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
    const isFormData = options.body instanceof FormData;
    const res = await fetch(`${BASE_URL}${path}`, {
        credentials: 'include',
        headers: {
            ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...options.headers,
        },
        ...options,
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: res.statusText }));
        throw new Error(err.detail ?? 'Request failed');
    }
    if (res.status === 204) return undefined as T;
    return res.json() as Promise<T>;
}

export interface ConnectionTestRequest {
    name?: string;
    engine: string;
    host: string;
    port: number;
    database: string;
    schema_name?: string;
    username: string;
    plain_password: string;
    extra_params?: Record<string, any> | null;
    ssl: boolean;
    instructions?: string;
    sql_samples?: { question: string; sql: string }[];
}
export interface ConnectionTestResult { success: boolean; latency_ms?: number; error?: string; }
export interface DataSourceRead {
    id: string; name: string; engine: string; host: string | null; port: number | null;
    database: string | null; schema_name: string | null; username: string | null; 
    extra_params?: Record<string, any> | null;
    ssl: boolean;
    status: string; 
    instructions?: string;
    sql_samples?: { question: string; sql: string }[];
    created_at: string;
}

export const connectionApi = {
    testConnection(body: ConnectionTestRequest, token: string): Promise<ConnectionTestResult> {
        return request<ConnectionTestResult>('/api/connections/test', { method: 'POST', body: JSON.stringify(body) }, token);
    },
    listConnections(token: string): Promise<DataSourceRead[]> {
        return request<DataSourceRead[]>('/api/connections', {}, token);
    },
    saveConnection(body: ConnectionTestRequest & { name: string }, token: string): Promise<DataSourceRead> {
        return request<DataSourceRead>('/api/connections', { method: 'POST', body: JSON.stringify(body) }, token);
    },
    updateConnection(id: string, body: ConnectionTestRequest & { name: string }, token: string): Promise<DataSourceRead> {
        return request<DataSourceRead>(`/api/connections/${id}`, { method: 'PUT', body: JSON.stringify(body) }, token);
    },
    deleteConnection(id: string, token: string): Promise<void> {
        return request<void>(`/api/connections/${id}`, { method: 'DELETE' }, token);
    },
    introspectSchema(id: string, token: string): Promise<SchemaResponse> {
        return request<SchemaResponse>(`/api/connections/${id}/introspect`, { method: 'POST' }, token);
    },
    addSqlSample(dsId: string, question: string, sql: string, token: string): Promise<DataSourceRead> {
        return request<DataSourceRead>(`/api/connections/${dsId}/sql-samples`, { 
            method: 'POST', 
            body: JSON.stringify({ question, sql }) 
        }, token);
    },
};

export const semanticApi = {
    getSchema(datasourceId: string, token: string): Promise<SchemaResponse> {
        return request<SchemaResponse>(`/api/semantic/${datasourceId}`, {}, token);
    },
    updateTable(tableId: string, body: TableUpdate, token: string): Promise<void> {
        return request<void>(`/api/semantic/tables/${tableId}`, { method: 'PUT', body: JSON.stringify(body) }, token);
    },
    updateColumn(columnId: string, description: string | undefined, isPk: boolean | undefined, token: string): Promise<void> {
        return request<void>(`/api/semantic/columns/${columnId}`, { 
            method: 'PUT', 
            body: JSON.stringify({ 
                description, 
                is_primary_key: isPk 
            } satisfies ColumnUpdate) 
        }, token);
    },
    createRelationship(body: RelationshipCreate, token: string): Promise<RelationshipRead> {
        return request<RelationshipRead>('/api/semantic/relationships', { method: 'POST', body: JSON.stringify(body) }, token);
    },
    deleteRelationship(id: string, token: string): Promise<void> {
        return request<void>(`/api/semantic/relationships/${id}`, { method: 'DELETE' }, token);
    },
    updateRelationship(id: string, body: RelationshipUpdate, token: string): Promise<RelationshipRead> {
        return request<RelationshipRead>(`/api/semantic/relationships/${id}`, { method: 'PUT', body: JSON.stringify(body) }, token);
    },
    getTablePreview(tableId: string, token: string, limit: number = 10): Promise<{ columns: string[], rows: any[] }> {
        return request<{ columns: string[], rows: any[] }>(`/api/semantic/tables/${tableId}/preview?limit=${limit}`, {}, token);
    },

    // Metrics
    createMetric(body: MetricCreate, token: string): Promise<MetricRead> {
        return request<MetricRead>('/api/semantic/metrics', { method: 'POST', body: JSON.stringify(body) }, token);
    },
    updateMetric(id: string, body: MetricUpdate, token: string): Promise<MetricRead> {
        return request<MetricRead>(`/api/semantic/metrics/${id}`, { method: 'PUT', body: JSON.stringify(body) }, token);
    },
    deleteMetric(id: string, token: string): Promise<void> {
        return request<void>(`/api/semantic/metrics/${id}`, { method: 'DELETE' }, token);
    },

    // Calculation Groups
    createCalculationGroup(body: CalculationGroupCreate, token: string): Promise<CalculationGroupRead> {
        return request<CalculationGroupRead>('/api/semantic/calculation-groups', { method: 'POST', body: JSON.stringify(body) }, token);
    },
    deleteCalculationGroup(id: string, token: string): Promise<void> {
        return request<void>(`/api/semantic/calculation-groups/${id}`, { method: 'DELETE' }, token);
    },
    updateCalculationGroup(id: string, body: { name?: string; description?: string }, token: string): Promise<CalculationGroupRead> {
        return request<CalculationGroupRead>(`/api/semantic/calculation-groups/${id}`, { method: 'PUT', body: JSON.stringify(body) }, token);
    },
    addCalculationItem(groupId: string, body: CalculationItemCreate, token: string): Promise<CalculationItemRead> {
        return request<CalculationItemRead>(`/api/semantic/calculation-groups/${groupId}/items`, { method: 'POST', body: JSON.stringify(body) }, token);
    },
    deleteCalculationItem(id: string, token: string): Promise<void> {
        return request<void>(`/api/semantic/calculation-items/${id}`, { method: 'DELETE' }, token);    },

    // Views
    createView(data: ViewCreate, token: string): Promise<ViewRead> {
        return request<ViewRead>('/api/semantic/views', { method: 'POST', body: JSON.stringify(data) }, token);
    },
    updateView(id: string, data: ViewUpdate, token: string): Promise<ViewRead> {
        return request<ViewRead>(`/api/semantic/views/${id}`, { method: 'PUT', body: JSON.stringify(data) }, token);
    },
    deleteView(id: string, token: string): Promise<void> {
        return request<void>(`/api/semantic/views/${id}`, { method: 'DELETE' }, token);    },
};

export const workspaceApi = {
    listFiles(dsId: string, token: string): Promise<any[]> {
        return request<any[]>(`/api/workspace/${dsId}/files`, {}, token);
    },
    uploadFile(dsId: string, file: File, token: string): Promise<{ status: string; table_name: string }> {
        const formData = new FormData();
        formData.append('file', file);
        return request<{ status: string; table_name: string }>(`/api/workspace/${dsId}/upload`, { 
            method: 'POST', 
            body: formData 
        }, token);
    },
    addGSheet(dsId: string, url: string, name: string, token: string): Promise<{ status: string; table_name: string }> {
        const formData = new FormData();
        formData.append('url', url);
        formData.append('name', name);
        return request<{ status: string; table_name: string }>(`/api/workspace/${dsId}/gsheet`, { 
            method: 'POST', 
            body: formData 
        }, token);
    },
    deleteFile(fileId: string, token: string): Promise<void> {
        return request<void>(`/api/workspace/files/${fileId}`, { method: 'DELETE' }, token);
    }
};
