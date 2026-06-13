import { FormEvent, useEffect, useMemo, useState } from 'react'

type TabKey = 'health' | 'ingest' | 'search' | 'chat'

type HealthResponse = {
  status: string
  vector_index_ready: boolean
}

type DocumentInput = {
  title: string
  content: string
  source: string | null
  metadata: Record<string, string>
}

type IngestResponse = {
  ingested_documents: number
  ingested_chunks: number
}

type SearchResult = {
  document_id: number | null
  title: string
  source: string | null
  chunk: string
  score: number | null
  metadata: Record<string, unknown>
}

type SearchResponse = {
  query: string
  results: SearchResult[]
}

type ChatResponse = {
  session_id: string
  answer: string
  sources: SearchResult[]
}

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api'

const defaultIngest = {
  title: 'RAG starter document',
  content:
    'Retrieval-augmented generation combines a search layer with a language model so answers stay grounded in source material. This app stores documents in PostgreSQL, chunks text for FAISS, and generates responses from retrieved context.',
  source: 'project-notes.md',
  metadata: '{"topic":"architecture","audience":"engineering"}',
}

const defaultSearch = {
  query: 'How does this research assistant generate grounded answers?',
  topK: 5,
}

const defaultChat = {
  sessionId: 'demo-session',
  query: 'Summarize the architecture in one paragraph.',
  topK: 5,
}

const demoDocument = {
  title: 'RAG quickstart briefing',
  content:
    'This assistant stores research notes in PostgreSQL, chunks them for retrieval, and answers questions from the most relevant passages. The default demo flow uses a lightweight fallback retriever when FAISS is not installed, but the API contract remains the same for semantic search and chat.',
  source: 'demo-briefing.md',
  metadata: '{"topic":"demo","difficulty":"introductory"}',
}

function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('health')
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [healthError, setHealthError] = useState('')
  const [ingestForm, setIngestForm] = useState(defaultIngest)
  const [ingestStatus, setIngestStatus] = useState('')
  const [ingestError, setIngestError] = useState('')
  const [demoStatus, setDemoStatus] = useState('')
  const [searchForm, setSearchForm] = useState(defaultSearch)
  const [searchResult, setSearchResult] = useState<SearchResponse | null>(null)
  const [searchError, setSearchError] = useState('')
  const [chatForm, setChatForm] = useState(defaultChat)
  const [chatResult, setChatResult] = useState<ChatResponse | null>(null)
  const [chatError, setChatError] = useState('')

  useEffect(() => {
    void loadHealth()
  }, [])

  const metrics = useMemo(() => {
    return [
      { label: 'API Base', value: apiBaseUrl.replace(/^https?:\/\//, '') },
      { label: 'Index status', value: health?.vector_index_ready ? 'Ready' : 'Waiting' },
      { label: 'Mode', value: 'RAG + FastAPI' },
    ]
  }, [health])

  async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${apiBaseUrl}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      ...init,
    })

    if (!response.ok) {
      throw new Error(await response.text())
    }

    return response.json() as Promise<T>
  }

  async function loadHealth() {
    setHealthError('')
    try {
      const data = await fetchJson<HealthResponse>('/health')
      setHealth(data)
    } catch (error) {
      setHealthError(error instanceof Error ? error.message : 'Unable to reach the API.')
      setHealth(null)
    }
  }

  async function handleIngest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIngestError('')
    setIngestStatus('Sending document to the backend...')

    try {
      const metadata = ingestForm.metadata.trim() ? JSON.parse(ingestForm.metadata) : {}
      const payload: { documents: DocumentInput[] } = {
        documents: [
          {
            title: ingestForm.title.trim(),
            content: ingestForm.content.trim(),
            source: ingestForm.source.trim() || null,
            metadata,
          },
        ],
      }

      const data = await fetchJson<IngestResponse>('/ingest', {
        method: 'POST',
        body: JSON.stringify(payload),
      })

      setIngestStatus(`Indexed ${data.ingested_documents} document(s) and ${data.ingested_chunks} chunk(s).`)
      await loadHealth()
    } catch (error) {
      setIngestError(error instanceof Error ? error.message : 'Ingestion failed.')
      setIngestStatus('')
    }
  }

  async function seedDemoDocument() {
    setDemoStatus('Seeding demo document...')
    setIngestError('')
    setSearchError('')
    setChatError('')

    try {
      const payload = {
        documents: [
          {
            title: demoDocument.title,
            content: demoDocument.content,
            source: demoDocument.source,
            metadata: JSON.parse(demoDocument.metadata) as Record<string, string>,
          },
        ],
      }

      const ingestResponse = await fetchJson<IngestResponse>('/ingest', {
        method: 'POST',
        body: JSON.stringify(payload),
      })

      const searchResponse = await fetchJson<SearchResponse>('/search', {
        method: 'POST',
        body: JSON.stringify({
          query: 'How does the assistant answer questions from documents?',
          top_k: 3,
        }),
      })

      const chatResponse = await fetchJson<ChatResponse>('/chat', {
        method: 'POST',
        body: JSON.stringify({
          session_id: 'demo-session',
          query: 'What does this assistant do and how does it retrieve answers?',
          top_k: 3,
        }),
      })

      setIngestStatus(`Seeded ${ingestResponse.ingested_documents} demo document(s).`)
      setSearchResult(searchResponse)
      setChatResult(chatResponse)
      setActiveTab('chat')
      await loadHealth()
      setDemoStatus('Demo flow complete. Check search and chat results below.')
    } catch (error) {
      setDemoStatus('')
      setIngestError(error instanceof Error ? error.message : 'Demo flow failed.')
    }
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSearchError('')
    setSearchResult(null)

    try {
      const data = await fetchJson<SearchResponse>('/search', {
        method: 'POST',
        body: JSON.stringify({ query: searchForm.query.trim(), top_k: searchForm.topK }),
      })
      setSearchResult(data)
    } catch (error) {
      setSearchError(error instanceof Error ? error.message : 'Search failed.')
    }
  }

  async function handleChat(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setChatError('')
    setChatResult(null)

    try {
      const data = await fetchJson<ChatResponse>('/chat', {
        method: 'POST',
        body: JSON.stringify({
          session_id: chatForm.sessionId.trim(),
          query: chatForm.query.trim(),
          top_k: chatForm.topK,
        }),
      })
      setChatResult(data)
    } catch (error) {
      setChatError(error instanceof Error ? error.message : 'Chat request failed.')
    }
  }

  return (
    <div className="app-shell">
      <div className="ambient ambient-left" />
      <div className="ambient ambient-right" />

      <main className="layout">
        <section className="hero card">
          <div className="hero-copy">
            <p className="eyebrow">AI-Powered Research Assistant</p>
            <h1>Search documents, ground answers, and keep the conversation in context.</h1>
            <p className="lede">
              A FastAPI research stack with PostgreSQL persistence and a React interface for ingest, search, and
              conversational Q&A. The default build stays lightweight, while the app still exposes the same
              retrieval/chat contract for richer ML backends.
            </p>
            <div className="metric-row">
              {metrics.map((metric) => (
                <article className="metric" key={metric.label}>
                  <span>{metric.label}</span>
                  <strong>{metric.value}</strong>
                </article>
              ))}
            </div>
          </div>

          <aside className="status-panel">
            <div className="status-header">
              <span className={health?.vector_index_ready ? 'status-dot ready' : 'status-dot'} />
              <div>
                <p>Backend health</p>
                <strong>{health?.status ?? 'unknown'}</strong>
              </div>
            </div>
            <p>
              {healthError ||
                (health?.vector_index_ready
                  ? 'FAISS is ready and the assistant can answer from indexed context.'
                  : 'Run the backend and add documents to activate retrieval.')}
            </p>
            <button className="ghost-button" type="button" onClick={loadHealth}>
              Refresh status
            </button>
            <button className="primary-button" type="button" onClick={seedDemoDocument}>
              Load demo document
            </button>
            {demoStatus ? <p className="status-text">{demoStatus}</p> : null}
          </aside>
        </section>

        <nav className="tabs card" aria-label="Research assistant sections">
          {([
            ['health', 'Health'],
            ['ingest', 'Ingest'],
            ['search', 'Search'],
            ['chat', 'Chat'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={activeTab === key ? 'tab active' : 'tab'}
              onClick={() => setActiveTab(key)}
            >
              {label}
            </button>
          ))}
        </nav>

        <section className="grid">
          {activeTab === 'health' && (
            <article className="card panel">
              <div className="panel-heading">
                <h2>System overview</h2>
                <p>Use this screen to verify the API, vector index, and query flow.</p>
              </div>
              <div className="info-grid">
                <div>
                  <span>Base URL</span>
                  <strong>{apiBaseUrl}</strong>
                </div>
                <div>
                  <span>Vector store</span>
                  <strong>{health?.vector_index_ready ? 'Loaded' : 'Not loaded'}</strong>
                </div>
                <div>
                  <span>Backend status</span>
                  <strong>{health?.status ?? 'Waiting for response'}</strong>
                </div>
              </div>
              <div className="callout">
                <p>
                  If the backend is not running, start it with Uvicorn and point the React app at the same API prefix.
                </p>
              </div>
            </article>
          )}

          {activeTab === 'ingest' && (
            <article className="card panel wide-panel">
              <div className="panel-heading">
                <h2>Ingest research material</h2>
                <p>Index a document into PostgreSQL so it becomes searchable in the demo flow.</p>
              </div>
              <form className="form-grid" onSubmit={handleIngest}>
                <label>
                  Title
                  <input
                    value={ingestForm.title}
                    onChange={(event) => setIngestForm({ ...ingestForm, title: event.target.value })}
                    required
                  />
                </label>
                <label>
                  Source
                  <input
                    value={ingestForm.source}
                    onChange={(event) => setIngestForm({ ...ingestForm, source: event.target.value })}
                    placeholder="whitepaper.pdf"
                  />
                </label>
                <label className="full-span">
                  Content
                  <textarea
                    value={ingestForm.content}
                    onChange={(event) => setIngestForm({ ...ingestForm, content: event.target.value })}
                    rows={8}
                    required
                  />
                </label>
                <label className="full-span">
                  Metadata JSON
                  <textarea
                    value={ingestForm.metadata}
                    onChange={(event) => setIngestForm({ ...ingestForm, metadata: event.target.value })}
                    rows={4}
                    spellCheck={false}
                  />
                </label>
                <div className="actions full-span">
                  <button className="primary-button" type="submit">
                    Index document
                  </button>
                  <span className="status-text">{ingestStatus || 'Supports title, content, source, and arbitrary metadata.'}</span>
                </div>
                {ingestError ? <p className="error-banner full-span">{ingestError}</p> : null}
              </form>
            </article>
          )}

          {activeTab === 'search' && (
            <article className="card panel wide-panel">
              <div className="panel-heading">
                <h2>Semantic search</h2>
                <p>Run a retrieval query against the current FAISS index.</p>
              </div>
              <form className="form-grid" onSubmit={handleSearch}>
                <label className="full-span">
                  Query
                  <input
                    value={searchForm.query}
                    onChange={(event) => setSearchForm({ ...searchForm, query: event.target.value })}
                    required
                  />
                </label>
                <label>
                  Top K
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={searchForm.topK}
                    onChange={(event) => setSearchForm({ ...searchForm, topK: Number(event.target.value) })}
                  />
                </label>
                <div className="actions full-span">
                  <button className="primary-button" type="submit">
                    Search corpus
                  </button>
                  <span className="status-text">The response includes chunk text, scores, and source metadata.</span>
                </div>
                {searchError ? <p className="error-banner full-span">{searchError}</p> : null}
              </form>

              {searchResult ? (
                <div className="results-list">
                  {searchResult.results.length ? (
                    searchResult.results.map((result, index) => (
                      <article className="result-card" key={`${result.document_id ?? 'doc'}-${index}`}>
                        <div className="result-head">
                          <h3>{result.title}</h3>
                          <span>{result.score?.toFixed(4) ?? 'n/a'}</span>
                        </div>
                        <p>{result.chunk}</p>
                        <div className="result-meta">
                          <span>{result.source ?? 'No source'}</span>
                          <span>Document {result.document_id ?? 'unknown'}</span>
                        </div>
                      </article>
                    ))
                  ) : (
                    <p className="empty-state">No matches returned for that query.</p>
                  )}
                </div>
              ) : null}
            </article>
          )}

          {activeTab === 'chat' && (
            <article className="card panel wide-panel">
              <div className="panel-heading">
                <h2>Conversational answer generation</h2>
                <p>Combine retrieval context and LLM synthesis for grounded responses.</p>
              </div>
              <form className="form-grid" onSubmit={handleChat}>
                <label>
                  Session ID
                  <input
                    value={chatForm.sessionId}
                    onChange={(event) => setChatForm({ ...chatForm, sessionId: event.target.value })}
                    required
                  />
                </label>
                <label>
                  Top K
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={chatForm.topK}
                    onChange={(event) => setChatForm({ ...chatForm, topK: Number(event.target.value) })}
                  />
                </label>
                <label className="full-span">
                  Query
                  <textarea
                    value={chatForm.query}
                    onChange={(event) => setChatForm({ ...chatForm, query: event.target.value })}
                    rows={4}
                    required
                  />
                </label>
                <div className="actions full-span">
                  <button className="primary-button" type="submit">
                    Ask assistant
                  </button>
                  <span className="status-text">Replies are stored with the conversation turn history in PostgreSQL.</span>
                </div>
                {chatError ? <p className="error-banner full-span">{chatError}</p> : null}
              </form>

              {chatResult ? (
                <section className="answer-block">
                  <div className="answer-card">
                    <p className="answer-label">Assistant answer</p>
                    <p>{chatResult.answer}</p>
                  </div>
                  <div className="sources-column">
                    <h3>Sources</h3>
                    {chatResult.sources.length ? (
                      chatResult.sources.map((source, index) => (
                        <article className="source-item" key={`${source.document_id ?? 'source'}-${index}`}>
                          <strong>{source.title}</strong>
                          <p>{source.chunk}</p>
                        </article>
                      ))
                    ) : (
                      <p className="empty-state">No retrieval sources were returned.</p>
                    )}
                  </div>
                </section>
              ) : null}
            </article>
          )}
        </section>
      </main>
    </div>
  )
}

export default App
