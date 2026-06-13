from typing import Any

from pydantic import BaseModel, Field


class DocumentInput(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    content: str = Field(min_length=1)
    source: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class IngestRequest(BaseModel):
    documents: list[DocumentInput]


class IngestResponse(BaseModel):
    ingested_documents: int
    ingested_chunks: int


class SearchRequest(BaseModel):
    query: str = Field(min_length=1)
    top_k: int = Field(default=5, ge=1, le=20)


class SearchResultItem(BaseModel):
    document_id: int | None = None
    title: str
    source: str | None = None
    chunk: str
    score: float | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class SearchResponse(BaseModel):
    query: str
    results: list[SearchResultItem]


class ChatRequest(BaseModel):
    session_id: str = Field(default="default-session")
    query: str = Field(min_length=1)
    top_k: int = Field(default=5, ge=1, le=10)


class ChatResponse(BaseModel):
    session_id: str
    answer: str
    sources: list[SearchResultItem]


class HealthResponse(BaseModel):
    status: str
    vector_index_ready: bool
