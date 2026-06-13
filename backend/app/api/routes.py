from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.api import ChatRequest, ChatResponse, HealthResponse, IngestRequest, IngestResponse, SearchRequest, SearchResponse

router = APIRouter()


def get_services(request: Request):
    return request.app.state.research_services


@router.get("/health", response_model=HealthResponse)
def health(request: Request) -> HealthResponse:
    services = get_services(request)
    return HealthResponse(status="ok", vector_index_ready=services.retrieval.vector_index.is_ready())


@router.post("/ingest", response_model=IngestResponse)
def ingest_documents(payload: IngestRequest, request: Request, db: Session = Depends(get_db)) -> IngestResponse:
    services = get_services(request)
    ingested_documents, ingested_chunks = services.retrieval.ingest_documents(db, payload.documents)
    return IngestResponse(ingested_documents=ingested_documents, ingested_chunks=ingested_chunks)


@router.post("/search", response_model=SearchResponse)
def search_documents(payload: SearchRequest, request: Request) -> SearchResponse:
    services = get_services(request)
    results = services.retrieval.search(payload.query, payload.top_k)
    return SearchResponse(query=payload.query, results=results)


@router.post("/chat", response_model=ChatResponse)
def chat(payload: ChatRequest, request: Request, db: Session = Depends(get_db)) -> ChatResponse:
    services = get_services(request)
    return services.chat.answer(db, payload.session_id, payload.query, payload.top_k)
