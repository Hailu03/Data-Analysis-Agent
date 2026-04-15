from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
    )

    secret_key: str = "CHANGE_ME"
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 7
    allowed_origins: str = "http://localhost:5173"
    log_level: str = "INFO"

    # PostgreSQL
    database_url: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/dataagent"
    redis_url: str = "redis://localhost:6379/0"

    google_api_key: str = ""
    openai_api_key: str = ""
    llm_model_name: str = "gemini/gemini-3.1-flash-lite-preview"
    
    # Wren Engine
    wren_engine_url: str = "http://ibis-server:8000"

    @property
    def origins_list(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",")]


settings = Settings()
