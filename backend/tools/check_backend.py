import sys

from app.core.config import get_settings
from app.db.models import Base
from app.db.session import engine

print('Loading settings...')
settings = get_settings()
print('Database URL:', settings.database_url)

try:
    print('Creating tables (if database is reachable) ...')
    Base.metadata.create_all(bind=engine)
    print('Tables created or verified successfully.')
except Exception as exc:
    print('Error creating tables:', exc, file=sys.stderr)

try:
    print('Checking vector index...')
    from app.services.vector_store import DocumentIndex

    idx = DocumentIndex(settings)
    idx.load()
    print('Vector store ready:', idx.vector_store is not None)
    print('Simple store length:', len(getattr(idx, '_simple_store', [])))
except Exception as exc:
    print('Vector index check failed:', exc, file=sys.stderr)

print('Backend health check complete.')
