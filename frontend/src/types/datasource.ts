export type DbEngine =
    | 'postgres'
    | 'mysql'
    | 'bigquery'
    | 'sqlserver'
    | 'snowflake'
    | 'clickhouse'
    | 'workspace'
    | 'powerbi';

export interface DbEngineInfo {
    id: DbEngine;
    name: string;
    emoji: string;
    tag: string;
    defaultPort: number;
    color: string;
}

export interface ConnectionConfig {
    name: string;
    engine: DbEngine;
    host: string;
    port: number;
    database: string;
    schema: string;
    username: string;
    password: string;
    extra_params?: Record<string, any> | null;
    ssl: boolean;
}

export type ConnectionStatus = 'connected' | 'disconnected' | 'error';

export interface SavedConnection {
    id: string;
    name: string;
    engine: DbEngine;
    host: string | null;
    port: number | null;
    database: string | null;
    schema: string | null;
    username: string | null;
    status: ConnectionStatus;
    extra_params?: Record<string, any> | null;
    ssl: boolean;
    instructions?: string;
    sql_samples?: { question: string; sql: string }[];
    createdAt: string;
}

export type TestConnectionResult =
    | { success: true; latency_ms?: number }
    | { success: false; error?: string };

