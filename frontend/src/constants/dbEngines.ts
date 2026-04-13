import type { DbEngineInfo } from '../types/datasource';

export const DB_ENGINES: DbEngineInfo[] = [
    {
        id: 'postgres',
        name: 'PostgreSQL',
        emoji: '🐘',
        tag: 'Phổ biến',
        defaultPort: 5432,
        color: 'rgba(51,124,193,0.15)',
    },
    {
        id: 'mysql',
        name: 'MySQL',
        emoji: '🐬',
        tag: 'Phổ biến',
        defaultPort: 3306,
        color: 'rgba(255,128,0,0.15)',
    },
    {
        id: 'bigquery',
        name: 'BigQuery',
        emoji: '☁️',
        tag: 'Google',
        defaultPort: 443,
        color: 'rgba(251,188,5,0.15)',
    },
    {
        id: 'sqlserver',
        name: 'SQL Server',
        emoji: '🪟',
        tag: 'Microsoft',
        defaultPort: 1433,
        color: 'rgba(0,122,204,0.15)',
    },
    {
        id: 'snowflake',
        name: 'Snowflake',
        emoji: '❄️',
        tag: 'Cloud DW',
        defaultPort: 443,
        color: 'rgba(41,197,254,0.15)',
    },
    {
        id: 'clickhouse',
        name: 'ClickHouse',
        emoji: '⚡',
        tag: 'Analytics',
        defaultPort: 8123,
        color: 'rgba(255,205,51,0.15)',
    },
    {
        id: 'workspace',
        name: 'Workspace',
        emoji: '📁',
        tag: 'CSV/Excel/GSheet',
        defaultPort: 0,
        color: 'rgba(124,58,237,0.15)',
    },
    {
        id: 'powerbi',
        name: 'Power BI',
        emoji: '📊',
        tag: 'Microsoft',
        defaultPort: 0,
        color: 'rgba(242,200,17,0.15)',
    },
];

export const DB_ENGINE_MAP: Record<string, DbEngineInfo> = {
    ...Object.fromEntries(DB_ENGINES.map((e) => [e.id, e])),
    duckdb: DB_ENGINES.find(e => e.id === 'workspace')!
};
