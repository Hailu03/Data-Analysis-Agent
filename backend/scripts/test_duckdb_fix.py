import duckdb
import pandas as pd
import os

def test_duckdb_schema():
    print("Testing DuckDB 'public' schema standardization...")
    
    # 1. Setup mock data
    df = pd.DataFrame({'a': [1, 2, 3], 'b': ['x', 'y', 'z']})
    csv_path = 'test_data.csv'
    df.to_csv(csv_path, index=False)
    
    # 2. Simulate DuckDBService logic
    conn = duckdb.connect(database=':memory:')
    try:
        # Create schema
        conn.execute("CREATE SCHEMA IF NOT EXISTS public;")
        
        # Create view in public schema
        table_name = "test_table"
        conn.execute(f"CREATE OR REPLACE VIEW public.\"{table_name}\" AS SELECT * FROM read_csv_auto('{csv_path}')")
        
        # 3. Test Prefix query (What the AI usually generates)
        print("Test 1: Querying with 'public.' prefix...")
        res = conn.execute("SELECT * FROM public.test_table").fetchall()
        print(f"Result: {res}")
        assert len(res) == 3
        
        # 4. Test Unprefixed query with search_path (What happens in execute_sql)
        print("Test 2: Querying without prefix but with search_path...")
        conn.execute("SET search_path = 'public,main'")
        res2 = conn.execute("SELECT * FROM test_table").fetchall()
        print(f"Result: {res2}")
        assert len(res2) == 3
        
        print("\nAll tests passed! The 'public' schema strategy is solid.")
        
    finally:
        conn.close()
        if os.path.exists(csv_path):
            os.remove(csv_path)

if __name__ == "__main__":
    test_duckdb_schema()
