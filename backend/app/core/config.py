from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = Field(default="AI-Powered Research Assistant")
    api_prefix: str = Field(default="/api")
    database_url: str = Field(default="postgresql+psycopg2://postgres:postgres@localhost:5432/research_assistant")
    faiss_index_path: str = Field(default="data/faiss_index")
    embedding_model_name: str = Field(default="sentence-transformers/all-MiniLM-L6-v2")
    openai_api_key: str | None = Field(default=None)
    openai_model: str = Field(default="gpt-4o-mini")
    cors_origins: str = Field(default="http://localhost:5173")

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
