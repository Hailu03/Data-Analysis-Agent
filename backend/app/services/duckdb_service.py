import duckdb
import logging
import pandas as pd
from typing import Any, List, Dict, Optional
from sshtunnel import SSHTunnelForwarder
from contextlib import contextmanager

logger = logging.getLogger(__name__)

class DuckDBService:
    @staticmethod
    def get_connection():
        """Returns a memory-resident DuckDB connection."""
        return duckdb.connect(database=':memory:')

    @staticmethod
    def load_extensions(conn: duckdb.DuckDBPyConnection, engines: List[str]):
        """Load necessary extensions for the given engines."""
        for engine in set(engines):
            # DuckDB natively supports these via extensions
            if engine in ["postgres", "postgresql"]:
                try:
                    conn.execute("INSTALL postgres; LOAD postgres;")
                except Exception as e:
                    logger.error(f"Failed to load postgres extension: {e}")
            elif engine == "mysql":
                try:
                    conn.execute("INSTALL mysql; LOAD mysql;")
                except Exception as e:
                    logger.error(f"Failed to load mysql extension: {e}")
            elif engine == "sqlite":
                try:
                    conn.execute("INSTALL sqlite; LOAD sqlite;")
                except Exception as e:
                    logger.error(f"Failed to load sqlite extension: {e}")
            elif engine == "clickhouse":
                try:
                    conn.execute("INSTALL clickhouse; LOAD clickhouse;")
                except Exception as e:
                    logger.error(f"Failed to load clickhouse extension: {e}")
            elif engine == "sqlserver":
                try:
                    conn.execute("INSTALL odbc; LOAD odbc;")
                except Exception as e:
                    logger.error(f"Failed to load odbc extension: {e}")

    @staticmethod
    @contextmanager
    def execution_context(datasources: List[Dict[str, Any]], workspace_files: List[Any] = None):
        """
        A context manager that:
        1. Creates a memory DuckDB connection.
        2. Starts SSH tunnels if needed (future implementation).
        3. Attaches all datasources and local files.
        4. Yields the connection.
        5. Clean up tunnels on exit.
        """
        conn = duckdb.connect(database=':memory:')
        tunnels = []
        
        try:
            # 1. Load extensions based on datasource engines
            engines = [ds.get("engine") for ds in datasources]
            DuckDBService.load_extensions(conn, engines)
            
            # 2. Attach remote datasources
            for ds in datasources:
                engine = ds.get("engine")
                alias = ds.get("name", "db").replace(" ", "_").lower()
                host = ds.get("host")
                port = ds.get("port")
                user = ds.get("username")
                password = ds.get("plain_password", "")
                database = ds.get("database")
                ssl = ds.get("ssl", False)
                
                # TODO: Implement SSH Tunneling if SSH config is provided in ds
                # if ds.get("ssh_host"):
                #     tunnel = SSHTunnelForwarder(...)
                #     tunnel.start()
                #     tunnels.append(tunnel)
                #     host, port = '127.0.0.1', tunnel.local_bind_port

                if engine in ["postgres", "postgresql"]:
                    # ATTACH 'dbname=... user=... password=... host=... port=...' AS alias (TYPE POSTGRES);
                    conn_str = f"dbname={database} user={user} password={password} host={host} port={port}"
                    if ssl:
                         conn_str += " sslmode=require"
                    # Note: DuckDB might need double quotes for alias if it has special chars or is a keyword
                    conn.execute(f"ATTACH '{conn_str}' AS \"{alias}\" (TYPE POSTGRES);")
                    
                elif engine == "mysql":
                    # ATTACH 'host=... user=... password=... database=... port=...' AS alias (TYPE MYSQL);
                    conn_str = f"host={host} user={user} password={password} database={database} port={port}"
                    conn.execute(f"ATTACH '{conn_str}' AS \"{alias}\" (TYPE MYSQL);")
                
                elif engine == "sqlite":
                    # ATTACH 'path/to/db' AS alias (TYPE SQLITE);
                    conn.execute(f"ATTACH '{database}' AS \"{alias}\" (TYPE SQLITE);")
                
                elif engine == "clickhouse":
                    # ATTACH 'host=... user=... password=... database=... port=...' AS alias (TYPE CLICKHOUSE);
                    conn_str = f"host={host} user={user} password={password} database={database} port={port}"
                    conn.execute(f"ATTACH '{conn_str}' AS \"{alias}\" (TYPE CLICKHOUSE);")

                elif engine == "sqlserver":
                    # ATTACH 'driver=...;server=...;database=...;uid=...;pwd=...' AS alias (TYPE ODBC);
                    # Note: Requires ODBC driver installed in system.
                    conn_str = f"Driver={{ODBC Driver 18 for SQL Server}};Server={host},{port};Database={database};Uid={user};Pwd={password};Encrypt=yes;TrustServerCertificate=yes;"
                    conn.execute(f"ATTACH '{conn_str}' AS \"{alias}\" (TYPE ODBC);")

            # 3. Attach local files (Workspace Files)
            if workspace_files:
                # Create a 'public' schema to match PostgreSQL conventions if it doesn't exist
                conn.execute("CREATE SCHEMA IF NOT EXISTS public;")
                
                for f in workspace_files:
                    table_name = f.table_name
                    file_path = f.file_path
                    file_type = f.file_type
                    
                    # Create views inside 'public' schema
                    if file_type in ["csv", "gsheet"]:
                        conn.execute(f"CREATE OR REPLACE VIEW public.\"{table_name}\" AS SELECT * FROM read_csv_auto('{file_path}')")
                    elif file_type == "excel":
                        try:
                             df = pd.read_excel(file_path)
                             # In DuckDB, register creates a temporary table in 'main'. 
                             # We'll create a view in 'public' pointing to it.
                             temp_table = f"_temp_{table_name}"
                             conn.register(temp_table, df)
                             conn.execute(f"CREATE OR REPLACE VIEW public.\"{table_name}\" AS SELECT * FROM {temp_table}")
                        except Exception as ex:
                             logger.error(f"Failed to load excel {table_name}: {ex}")
                    elif file_type == "parquet":
                        conn.execute(f"CREATE OR REPLACE VIEW public.\"{table_name}\" AS SELECT * FROM read_parquet('{file_path}')")

                # Ensure public is searched first so we can refer to tables by name only
                conn.execute("SET search_path = 'public,main,pg_catalog';")

            yield conn
            
        except Exception as e:
            logger.error(f"DuckDB context error: {e}")
            raise
        finally:
            try:
                conn.close()
            except:
                pass
            for t in tunnels:
                try:
                    t.stop()
                except:
                    pass

    @staticmethod
    def execute_query(conn: duckdb.DuckDBPyConnection, query: str) -> List[Dict[str, Any]]:
        """Execute a query and return results as a list of dicts."""
        try:
            df = conn.execute(query).fetch_df()
            return df.to_dict(orient='records')
        except Exception as e:
            logger.error(f"Execution error: {e}")
            raise
