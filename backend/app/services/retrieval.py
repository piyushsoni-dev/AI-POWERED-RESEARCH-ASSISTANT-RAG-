from __future__ import annotations

from sqlalchemy.orm import Session

try:
    from langchain_core.documents import Document
except Exception:  # pragma: no cover - fallback when langchain_core missing
    Document = None  # type: ignore

try:
    from langchain_text_splitters import RecursiveCharacterTextSplitter
except Exception:  # pragma: no cover - fallback splitter
    RecursiveCharacterTextSplitter = None  # type: ignore

from app.db.models import DocumentRecord
from app.schemas.api import DocumentInput, SearchResultItem
from app.services.vector_store import DocumentIndex


class RetrievalService:
    def __init__(self, vector_index: DocumentIndex) -> None:
        self.vector_index = vector_index
        if RecursiveCharacterTextSplitter is not None:
            self.splitter = RecursiveCharacterTextSplitter(chunk_size=900, chunk_overlap=150)
        else:
            # Simple fallback splitter that chops text into fixed-size overlapping chunks
            class _SimpleSplitter:
                def __init__(self, chunk_size=900, chunk_overlap=150):
                    self.chunk_size = chunk_size
                    self.chunk_overlap = chunk_overlap

                def split_text(self, text: str) -> list[str]:
                    if not text:
                        return []
                    chunks: list[str] = []
                    i = 0
                    n = len(text)
                    step = max(1, self.chunk_size - self.chunk_overlap)
                    while i < n:
                        chunks.append(text[i : i + self.chunk_size])
                        i += step
                    return chunks

            self.splitter = _SimpleSplitter(chunk_size=900, chunk_overlap=150)

    def ingest_documents(self, db: Session, documents: list[DocumentInput]) -> tuple[int, int]:
        ingested_chunks = 0
        for document in documents:
            record = DocumentRecord(
                title=document.title,
                source=document.source,
                content=document.content,
                metadata_json=document.metadata,
            )
            db.add(record)
            db.flush()

            chunks = self.splitter.split_text(document.content)
            langchain_documents = []
            for chunk_index, chunk in enumerate(chunks):
                meta = {
                    "document_id": record.id,
                    "title": record.title,
                    "source": record.source,
                    "chunk_index": chunk_index,
                    **document.metadata,
                }
                if Document is not None:
                    langchain_documents.append(Document(page_content=chunk, metadata=meta))
                else:
                    langchain_documents.append({"page_content": chunk, "metadata": meta})
            ingested_chunks += self.vector_index.add_documents(langchain_documents)

        db.commit()
        return len(documents), ingested_chunks

    def search(self, query: str, top_k: int) -> list[SearchResultItem]:
        matches = self.vector_index.similarity_search(query, top_k)
        results: list[SearchResultItem] = []
        for document, score in matches:
            # support both langchain Document and simple dict fallback
            metadata = dict(getattr(document, "metadata", None) or (document.get("metadata") if isinstance(document, dict) else {}))
            chunk_text = getattr(document, "page_content", None) or (document.get("page_content") if isinstance(document, dict) else "")
            results.append(
                SearchResultItem(
                    document_id=metadata.get("document_id"),
                    title=metadata.get("title", "Untitled document"),
                    source=metadata.get("source"),
                    chunk=chunk_text,
                    score=float(score),
                    metadata=metadata,
                )
            )
        return results
