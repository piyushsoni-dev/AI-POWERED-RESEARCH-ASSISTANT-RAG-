from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router
from app.core.config import get_settings
from app.db.models import Base
from app.db.session import engine
from app.services.chat import ChatService
from app.services.retrieval import RetrievalService
from app.services.vector_store import DocumentIndex

settings = get_settings()
vector_index = DocumentIndex(settings)
retrieval_service = RetrievalService(vector_index)
chat_service = ChatService(settings, retrieval_service)


class ResearchServices:
    def __init__(self, retrieval: RetrievalService, chat: ChatService) -> None:
        self.retrieval = retrieval
        self.chat = chat


app = FastAPI(title=settings.app_name, version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router, prefix=settings.api_prefix)
app.state.research_services = ResearchServices(retrieval_service, chat_service)


@app.on_event("startup")
def startup_event() -> None:
    Base.metadata.create_all(bind=engine)
    vector_index.load()
