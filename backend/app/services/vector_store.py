from __future__ import annotations

from pathlib import Path
from threading import RLock
from difflib import SequenceMatcher
from typing import Any

try:
    from langchain_community.vectorstores import FAISS
    from langchain_huggingface import HuggingFaceEmbeddings
    from langchain_core.documents import Document
except Exception:  # pragma: no cover - optional native deps not available
    FAISS = None
    HuggingFaceEmbeddings = None
    Document = None  # type: ignore

from app.core.config import Settings


class DocumentIndex:
    """A vector index wrapper with a lightweight in-memory fallback.

    If FAISS and HuggingFace embeddings are available, use them for fast
    semantic search. Otherwise fall back to a simple SequenceMatcher-based
    scorer that works without native binaries. This keeps the project runnable
    on developer machines where compiling NumPy/FAISS isn't feasible.
    """

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.lock = RLock()
        self.vector_store: Any | None = None
        self.index_path = Path(settings.faiss_index_path)

        # Embeddings backend (may be None in fallback mode)
        self.embeddings = None
        if HuggingFaceEmbeddings is not None:
            try:
                self.embeddings = HuggingFaceEmbeddings(model_name=settings.embedding_model_name)
            except Exception:
                self.embeddings = None

        # Simple in-memory store for when FAISS isn't available
        self._simple_store: list[Any] = []

    def load(self) -> None:
        with self.lock:
            # Prefer FAISS when available and index files are present
            if FAISS is not None and self.embeddings is not None:
                index_file = self.index_path / "index.faiss"
                metadata_file = self.index_path / "index.pkl"
                if index_file.exists() and metadata_file.exists():
                    self.vector_store = FAISS.load_local(
                        str(self.index_path),
                        self.embeddings,
                        allow_dangerous_deserialization=True,
                    )

    def is_ready(self) -> bool:
        return self.vector_store is not None or bool(self._simple_store)

    def save(self) -> None:
        with self.lock:
            if FAISS is not None and getattr(self.vector_store, "save_local", None):
                self.index_path.parent.mkdir(parents=True, exist_ok=True)
                self.vector_store.save_local(str(self.index_path))

    def add_documents(self, documents: list[Any]) -> int:
        """Add documents to the index. Works with both FAISS and the simple store."""
        if not documents:
            return 0

        with self.lock:
            if FAISS is not None and self.embeddings is not None:
                if self.vector_store is None:
                    self.vector_store = FAISS.from_documents(documents, self.embeddings)
                else:
                    self.vector_store.add_documents(documents)
                self.save()
            else:
                # Keep documents in memory for a cheap fallback search
                for doc in documents:
                    # accept both langchain Document or simple dict-like objects
                    self._simple_store.append(doc)
        return len(documents)

    def similarity_search(self, query: str, top_k: int) -> list[tuple[Any, float]]:
        """Return top_k (document, score) tuples. Score is higher for better matches."""
        with self.lock:
            if FAISS is not None and self.vector_store is not None:
                return self.vector_store.similarity_search_with_score(query, k=top_k)

            # Simple fallback scoring using SequenceMatcher on text
            scored: list[tuple[Any, float]] = []
            for doc in self._simple_store:
                content = getattr(doc, "page_content", None) or doc.get("page_content") if isinstance(doc, dict) else None
                if content is None:
                    # try common alternatives
                    content = getattr(doc, "content", None) or doc.get("content") if isinstance(doc, dict) else ""
                ratio = SequenceMatcher(None, query.lower(), str(content).lower()).ratio()
                scored.append((doc, float(ratio)))

            scored.sort(key=lambda x: x[1], reverse=True)
            return scored[:top_k]
