from __future__ import annotations

from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.models import ConversationTurn
from app.schemas.api import ChatResponse, SearchResultItem
from app.services.retrieval import RetrievalService

try:
    from langchain_openai import ChatOpenAI
    from langchain_core.messages import SystemMessage, HumanMessage
except Exception:  # pragma: no cover - optional dependency path
    ChatOpenAI = None
    SystemMessage = HumanMessage = None


SYSTEM_PROMPT = (
    "You are an AI research assistant. Use only the provided context to answer. "
    "If the answer is not in the context, say what is missing and suggest what to search next."
)


class ChatService:
    def __init__(self, settings: Settings, retrieval_service: RetrievalService) -> None:
        self.settings = settings
        self.retrieval_service = retrieval_service

    def answer(self, db: Session, session_id: str, query: str, top_k: int) -> ChatResponse:
        sources = self.retrieval_service.search(query, top_k)
        answer = self._generate_answer(query, sources)
        self._persist_turn(db, session_id, "user", query)
        self._persist_turn(db, session_id, "assistant", answer, {"sources": [source.model_dump() for source in sources]})
        return ChatResponse(session_id=session_id, answer=answer, sources=sources)

    def _generate_answer(self, query: str, sources: list[SearchResultItem]) -> str:
        if ChatOpenAI is not None and self.settings.openai_api_key:
            context_blocks = []
            for index, source in enumerate(sources, start=1):
                context_blocks.append(f"[{index}] {source.title}: {source.chunk}")
            prompt = [
                SystemMessage(content=SYSTEM_PROMPT),
                HumanMessage(content=f"Question: {query}\n\nContext:\n" + "\n\n".join(context_blocks)),
            ]
            llm = ChatOpenAI(
                model=self.settings.openai_model,
                openai_api_key=self.settings.openai_api_key,
                temperature=0.2,
            )
            response = llm.invoke(prompt)
            return response.content

        if not sources:
            return "I could not find relevant context in the indexed documents. Add documents or refine the query."

        snippets = []
        for source in sources[:3]:
            snippets.append(f"- {source.title}: {source.chunk[:220].strip()}")
        return (
            "Answer based on the indexed research corpus:\n"
            + "\n".join(snippets)
            + "\n\nFor a more precise answer, index additional source material or provide a narrower question."
        )

    def _persist_turn(self, db: Session, session_id: str, role: str, content: str, metadata: dict | None = None) -> None:
        db.add(
            ConversationTurn(
                session_id=session_id,
                role=role,
                content=content,
                metadata_json=metadata or {},
            )
        )
        db.commit()
